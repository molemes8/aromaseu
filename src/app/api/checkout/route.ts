import { NextResponse } from "next/server";
import { validateCoupon } from "@/lib/coupons/validator";
import {
  buildMercadoPagoOrderItems,
  createMercadoPagoOrder,
  isMercadoPagoConfigured,
} from "@/lib/payments/mercadopago";
import { calculateShipping } from "@/lib/shipping/calculator";
import { createSupabaseAdminClient, logSupabaseAdminError } from "@/lib/supabase/admin";
import {
  isValidUUID,
  validateCheckoutCustomerAndAddress,
  type CheckoutAddressInput,
  type CheckoutCustomerInput,
} from "@/lib/validation/checkout";
import type { Json } from "@/types/database";
import type { ShippingItemInput } from "@/types/shipping";

interface CheckoutVariantRow {
  id: string;
  product_id: string;
  fragrance_id: string | null;
  volume_label: string;
  price_cents: number;
  stock_quantity: number;
  is_active: boolean;
  product:
    | {
        id: string;
        name: string;
        is_active: boolean;
        category: { is_active: boolean } | Array<{ is_active: boolean }> | null;
      }
    | Array<{
        id: string;
        name: string;
        is_active: boolean;
        category: { is_active: boolean } | Array<{ is_active: boolean }> | null;
      }>
    | null;
  fragrance:
    | { id: string; name: string; is_active: boolean }
    | Array<{ id: string; name: string; is_active: boolean }>
    | null;
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function buildOrderUrl(orderNumber: string, accessToken: string): string {
  return `/pedido/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(accessToken)}`;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Requisição inválida." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ message: "Dados de checkout inválidos." }, { status: 400 });
  }

  const raw = body as {
    idempotencyKey?: unknown;
    items?: unknown;
    shippingOptionId?: unknown;
    couponCode?: unknown;
    customer?: Partial<CheckoutCustomerInput>;
    address?: Partial<CheckoutAddressInput>;
    notes?: unknown;
  };

  if (typeof raw.idempotencyKey !== "string" || !isValidUUID(raw.idempotencyKey)) {
    return NextResponse.json(
      { message: "Chave de segurança do checkout inválida. Recarregue a página e tente novamente." },
      { status: 400 },
    );
  }
  const idempotencyKey = raw.idempotencyKey.trim().toLowerCase();

  if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > 50) {
    return NextResponse.json(
      { message: "Sua sacola está vazia ou contém itens inválidos." },
      { status: 400 },
    );
  }

  const aggregated = new Map<string, number>();
  for (const item of raw.items as ShippingItemInput[]) {
    if (
      !item ||
      typeof item.variantId !== "string" ||
      item.variantId.trim().length === 0 ||
      typeof item.quantity !== "number" ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 999
    ) {
      return NextResponse.json({ message: "Itens da sacola inválidos." }, { status: 400 });
    }
    const id = item.variantId.trim();
    if (!isValidUUID(id)) {
      return NextResponse.json({ message: "Itens da sacola inválidos." }, { status: 400 });
    }
    aggregated.set(id, (aggregated.get(id) ?? 0) + item.quantity);
  }

  if (typeof raw.shippingOptionId !== "string" || raw.shippingOptionId.trim().length === 0) {
    return NextResponse.json(
      { message: "Selecione uma opção de entrega antes de continuar." },
      { status: 400 },
    );
  }
  const shippingOptionId = raw.shippingOptionId.trim();

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { message: "Sistema de pedidos temporariamente indisponível." },
      { status: 503 },
    );
  }

  // 1. Idempotência: se o pedido já existe para essa idempotency_key, reutiliza sem duplicar
  const { data: existingOrder, error: existingOrderError } = await supabase
    .from("orders")
    .select("order_number, access_token, status, payment_checkout_url")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (existingOrderError) {
    logSupabaseAdminError("/api/checkout", existingOrderError, "orders");
  }

  if (existingOrder) {
    const orderUrl = buildOrderUrl(existingOrder.order_number, existingOrder.access_token);
    if (existingOrder.status === "pending_payment" && existingOrder.payment_checkout_url) {
      return NextResponse.json({
        orderNumber: existingOrder.order_number,
        accessToken: existingOrder.access_token,
        checkoutUrl: existingOrder.payment_checkout_url,
        orderUrl,
      });
    }
    if (
      existingOrder.status === "paid" ||
      existingOrder.status === "preparing" ||
      existingOrder.status === "shipped" ||
      existingOrder.status === "delivered"
    ) {
      return NextResponse.json(
        {
          message: "Este pedido já foi finalizado e pago.",
          orderNumber: existingOrder.order_number,
          orderUrl,
        },
        { status: 409 },
      );
    }
  }

  // 2. Verifica configuração do gateway antes de criar qualquer registro no banco
  if (!isMercadoPagoConfigured()) {
    return NextResponse.json(
      {
        message:
          "O pagamento online ainda não está habilitado neste ambiente. Tente novamente mais tarde.",
      },
      { status: 503 },
    );
  }

  // 3. Carrega variantes e valida disponibilidade + estoque real no Supabase
  const variantIds = [...aggregated.keys()];
  const { data: variantRows, error: variantsError } = await supabase
    .from("product_variants")
    .select(
      `
        id,
        product_id,
        fragrance_id,
        volume_label,
        price_cents,
        stock_quantity,
        is_active,
        product:products!inner(
          id,
          name,
          is_active,
          category:categories!inner(is_active)
        ),
        fragrance:fragrances(id, name, is_active)
      `,
    )
    .in("id", variantIds);

  if (variantsError) {
    logSupabaseAdminError("/api/checkout", variantsError, "product_variants");
    return NextResponse.json(
      { message: "Não foi possível validar o estoque dos produtos." },
      { status: 500 },
    );
  }

  const variantMap = new Map<string, CheckoutVariantRow>();
  for (const row of (variantRows ?? []) as unknown as CheckoutVariantRow[]) {
    variantMap.set(row.id, row);
  }

  const stockIssues: string[] = [];
  const resolvedItems: Array<{
    variantId: string;
    productName: string;
    fragranceName: string | null;
    volumeLabel: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
  }> = [];

  for (const [variantId, quantity] of aggregated.entries()) {
    const row = variantMap.get(variantId);
    const product = unwrapSingle(row?.product);
    const category = unwrapSingle(product?.category);
    const fragrance = unwrapSingle(row?.fragrance);

    const fragranceOk = !row?.fragrance_id || Boolean(fragrance?.is_active);
    if (!row || !row.is_active || !product?.is_active || !category?.is_active || !fragranceOk) {
      stockIssues.push("Um dos itens da sua sacola não está mais disponível para venda.");
      continue;
    }

    const label = [product.name, fragrance?.name, row.volume_label].filter(Boolean).join(" — ");
    if (row.stock_quantity < quantity) {
      stockIssues.push(
        row.stock_quantity === 0
          ? `${label}: esgotado no momento.`
          : `${label}: apenas ${row.stock_quantity} ${row.stock_quantity === 1 ? "unidade disponível" : "unidades disponíveis"}.`,
      );
      continue;
    }

    resolvedItems.push({
      variantId: row.id,
      productName: product.name,
      fragranceName: fragrance?.name ?? null,
      volumeLabel: row.volume_label,
      unitPriceCents: row.price_cents,
      quantity,
      lineTotalCents: row.price_cents * quantity,
    });
  }

  if (stockIssues.length > 0) {
    return NextResponse.json(
      {
        message: "Alguns itens da sacola tiveram alteração de disponibilidade ou estoque.",
        stockIssues,
      },
      { status: 409 },
    );
  }

  const subtotalCents = resolvedItems.reduce((sum, item) => sum + item.lineTotalCents, 0);

  // 4. Revalida cupom no servidor
  let couponId: string | null = null;
  let couponCode: string | null = null;
  let discountCents = 0;

  if (typeof raw.couponCode === "string" && raw.couponCode.trim().length > 0) {
    const couponResult = await validateCoupon(raw.couponCode, subtotalCents, "/api/checkout");
    if (!couponResult.valid) {
      return NextResponse.json(
        { message: couponResult.message },
        { status: couponResult.status ?? 400 },
      );
    }
    couponId = couponResult.couponId;
    couponCode = couponResult.couponCode;
    discountCents = couponResult.discountCents;
  }

  // 5. Recalcula frete no servidor e valida a opção escolhida
  const rawCep = typeof raw.address?.cep === "string" ? raw.address.cep : "";
  const shippingCalc = await calculateShipping({
    cep: rawCep,
    items: resolvedItems.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
    route: "/api/checkout",
  });

  if (!shippingCalc.ok) {
    return NextResponse.json({ message: shippingCalc.message }, { status: shippingCalc.status });
  }

  const selectedShipping = shippingCalc.options.find((opt) => opt.id === shippingOptionId);
  if (!selectedShipping) {
    return NextResponse.json(
      {
        message:
          "A opção de entrega selecionada não está mais disponível para este CEP. Recalcule o frete e escolha novamente.",
      },
      { status: 409 },
    );
  }

  // 6. Valida cliente e endereço conforme exigência da modalidade de entrega
  const validation = validateCheckoutCustomerAndAddress({
    customer: raw.customer,
    address: raw.address,
    notes: raw.notes,
    requiresAddress: selectedShipping.requiresAddress,
  });

  if (!validation.ok) {
    return NextResponse.json(
      {
        message: "Verifique os campos destacados antes de ir para o pagamento.",
        fieldErrors: validation.errors,
      },
      { status: 400 },
    );
  }

  const totalCents = subtotalCents - discountCents + selectedShipping.priceCents;
  if (totalCents <= 0) {
    return NextResponse.json(
      {
        message:
          "O valor final do pedido precisa ser maior que R$ 0,00 para processamento online.",
      },
      { status: 400 },
    );
  }

  // 7. Insere pedido em `orders`
  const { data: createdOrder, error: orderInsertError } = await supabase
    .from("orders")
    .insert({
      idempotency_key: idempotencyKey,
      customer_name: validation.data.customerName,
      customer_email: validation.data.customerEmail,
      customer_phone: validation.data.customerPhone,
      customer_cpf: validation.data.customerCpf,
      shipping_address: validation.data.shippingAddress as unknown as Json,
      shipping_method_name: selectedShipping.name,
      shipping_carrier: selectedShipping.carrier,
      shipping_cents: selectedShipping.priceCents,
      estimated_delivery_days: selectedShipping.totalDays,
      subtotal_cents: subtotalCents,
      discount_cents: discountCents,
      total_cents: totalCents,
      coupon_id: couponId,
      coupon_code: couponCode,
      status: "pending_payment",
      payment_status: "pending",
      payment_provider: "mercadopago",
      notes: validation.data.notes,
    })
    .select("id, order_number, access_token")
    .single();

  if (orderInsertError || !createdOrder) {
    // Em caso de clique duplo concorrente (unique violation na idempotency_key)
    if (orderInsertError?.code === "23505") {
      const { data: retryOrder } = await supabase
        .from("orders")
        .select("order_number, access_token, payment_checkout_url")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();

      if (retryOrder?.payment_checkout_url) {
        return NextResponse.json({
          orderNumber: retryOrder.order_number,
          accessToken: retryOrder.access_token,
          checkoutUrl: retryOrder.payment_checkout_url,
          orderUrl: buildOrderUrl(retryOrder.order_number, retryOrder.access_token),
        });
      }
    }

    return NextResponse.json(
      { message: "Não foi possível registrar seu pedido. Tente novamente." },
      { status: 500 },
    );
  }

  // 8. Insere snapshots em `order_items`
  const { error: itemsInsertError } = await supabase.from("order_items").insert(
    resolvedItems.map((item) => ({
      order_id: createdOrder.id,
      variant_id: item.variantId,
      product_name_snapshot: item.productName,
      fragrance_name_snapshot: item.fragranceName,
      volume_label_snapshot: item.volumeLabel,
      unit_price_cents: item.unitPriceCents,
      quantity: item.quantity,
      line_total_cents: item.lineTotalCents,
    })),
  );

  if (itemsInsertError) {
    await supabase
      .from("orders")
      .update({
        status: "cancelled",
        payment_status: "cancelled",
        notes: "Cancelado automaticamente por falha ao gravar itens do pedido.",
      })
      .eq("id", createdOrder.id);

    return NextResponse.json(
      { message: "Não foi possível registrar os itens do pedido. Tente novamente." },
      { status: 500 },
    );
  }

  // 9. Cria Order no Mercado Pago Checkout Pro (POST /v1/orders)
  try {
    const mpItems = buildMercadoPagoOrderItems({
      orderNumber: createdOrder.order_number,
      items: resolvedItems.map((item) => ({
        id: item.variantId,
        title: [item.productName, item.fragranceName, item.volumeLabel].filter(Boolean).join(" — "),
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
      })),
      subtotalCents,
      discountCents,
      couponCode,
      shippingCents: selectedShipping.priceCents,
      shippingMethodName: selectedShipping.name,
      totalCents,
    });

    const mpOrder = await createMercadoPagoOrder({
      orderId: createdOrder.id,
      orderNumber: createdOrder.order_number,
      orderAccessToken: createdOrder.access_token,
      customerEmail: validation.data.customerEmail,
      totalCents,
      items: mpItems,
    });

    const { error: orderUpdateError } = await supabase
      .from("orders")
      .update({
        mp_order_id: mpOrder.orderId,
        payment_external_id: mpOrder.orderId,
        payment_checkout_url: mpOrder.checkoutUrl,
      })
      .eq("id", createdOrder.id);

    if (
      orderUpdateError &&
      (orderUpdateError.code === "PGRST204" || orderUpdateError.code === "42703")
    ) {
      // Fallback caso a migration 005_mp_orders_support.sql ainda não tenha sido aplicada
      await supabase
        .from("orders")
        .update({
          payment_external_id: mpOrder.orderId,
          payment_checkout_url: mpOrder.checkoutUrl,
        })
        .eq("id", createdOrder.id);
    }

    return NextResponse.json(
      {
        orderNumber: createdOrder.order_number,
        accessToken: createdOrder.access_token,
        checkoutUrl: mpOrder.checkoutUrl,
        orderUrl: buildOrderUrl(createdOrder.order_number, createdOrder.access_token),
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("[checkout] Erro ao criar Order no Mercado Pago:", {
      orderNumber: createdOrder.order_number,
      error: err instanceof Error ? err.message : "erro desconhecido",
    });

    await supabase
      .from("orders")
      .update({
        status: "cancelled",
        payment_status: "cancelled",
        notes: [
          validation.data.notes,
          "Cancelado automaticamente por erro ao iniciar pagamento no Mercado Pago.",
        ]
          .filter(Boolean)
          .join("\n"),
      })
      .eq("id", createdOrder.id);

    return NextResponse.json(
      {
        message:
          "Não foi possível conectar ao ambiente de pagamento agora. Nenhuma cobrança foi feita; tente novamente em instantes.",
      },
      { status: 502 },
    );
  }
}
