import { NextResponse } from "next/server";
import {
  sendAdminNewOrderEmail,
  sendOrderConfirmationEmail,
} from "@/lib/notifications/email";
import {
  extractOrderPaymentMetadata,
  getMercadoPagoOrder,
  getMercadoPagoWebhookSecret,
  isMercadoPagoConfigured,
  mapMercadoPagoOrderStatus,
  parseDecimalToCents,
  verifyMercadoPagoWebhookSignature,
} from "@/lib/payments/mercadopago";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";
import type { Json, OrderRow, TablesUpdate } from "@/types/database";

const SAFE_MP_ORDER_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;

function appendNote(existing: string | null, addition: string): string {
  return existing ? `${existing}\n${addition}` : addition;
}

function isMissingColumnError(error: { code?: string } | null | undefined): boolean {
  return error?.code === "PGRST204" || error?.code === "42703";
}

async function updateOrderResilient(
  supabase: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  orderId: string,
  values: TablesUpdate<"orders">,
): Promise<{ data: OrderRow | null; error: { message: string; code?: string } | null }> {
  const firstAttempt = await supabase
    .from("orders")
    .update(values)
    .eq("id", orderId)
    .select("*")
    .single();

  if (!firstAttempt.error || !isMissingColumnError(firstAttempt.error) || !("mp_order_id" in values)) {
    return {
      data: (firstAttempt.data as OrderRow | null) ?? null,
      error: firstAttempt.error,
    };
  }

  const fallbackValues = { ...values };
  delete fallbackValues.mp_order_id;

  const fallbackAttempt = await supabase
    .from("orders")
    .update(fallbackValues)
    .eq("id", orderId)
    .select("*")
    .single();

  return {
    data: (fallbackAttempt.data as OrderRow | null) ?? null,
    error: fallbackAttempt.error,
  };
}

async function findInternalOrder(
  supabase: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  externalReference: string | null,
  mpOrderId: string,
): Promise<OrderRow | null> {
  const cleanRef = externalReference?.trim() ?? "";

  if (cleanRef && isValidUUID(cleanRef)) {
    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("id", cleanRef)
      .maybeSingle();
    if (data) return data as OrderRow;
  }

  if (cleanRef && !isValidUUID(cleanRef)) {
    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("order_number", cleanRef)
      .maybeSingle();
    if (data) return data as OrderRow;
  }

  const byMpOrderId = await supabase
    .from("orders")
    .select("*")
    .eq("mp_order_id", mpOrderId)
    .maybeSingle();

  if (byMpOrderId.data) {
    return byMpOrderId.data as OrderRow;
  }

  const { data: byExternalId } = await supabase
    .from("orders")
    .select("*")
    .eq("payment_external_id", mpOrderId)
    .maybeSingle();

  return (byExternalId as OrderRow | null) ?? null;
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // Alguns pings de webhook do Mercado Pago podem chegar apenas com query params
  }

  const queryType = url.searchParams.get("type") ?? url.searchParams.get("topic");
  const bodyType =
    typeof body.type === "string"
      ? body.type
      : typeof body.topic === "string"
        ? body.topic
        : null;
  const eventType = (queryType ?? bodyType ?? "").trim().toLowerCase();

  const bodyData =
    body.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : null;

  const queryDataId = url.searchParams.get("data.id") ?? url.searchParams.get("id");
  const bodyDataId =
    bodyData?.id !== undefined && bodyData?.id !== null ? String(bodyData.id).trim() : null;
  const dataId = queryDataId?.trim() || bodyDataId || null;

  const action = typeof body.action === "string" ? body.action.trim() : null;

  // 1. Validação de assinatura HMAC-SHA256 (normaliza `data.id` alfanumérico ex.: ORD01... em minúsculas)
  const webhookSecret = getMercadoPagoWebhookSecret();
  if (webhookSecret) {
    const valid = await verifyMercadoPagoWebhookSignature({
      xSignature: request.headers.get("x-signature"),
      xRequestId: request.headers.get("x-request-id"),
      dataId,
      secret: webhookSecret,
    });

    if (!valid) {
      return NextResponse.json({ message: "Assinatura inválida." }, { status: 401 });
    }
  }

  // 2. Ignora silenciosamente com HTTP 200 eventos que não sejam da API de Orders (`type === "order"`)
  const isOrderEvent =
    eventType === "order" ||
    bodyType?.trim().toLowerCase() === "order" ||
    (action !== null && action.toLowerCase().startsWith("order."));

  if (!isOrderEvent) {
    return NextResponse.json({ received: true, ignored: true }, { status: 200 });
  }

  if (!dataId || !SAFE_MP_ORDER_ID_RE.test(dataId)) {
    return NextResponse.json({ received: true, ignored: true }, { status: 200 });
  }

  if (!isMercadoPagoConfigured()) {
    return NextResponse.json(
      { message: "Gateway de pagamento não configurado." },
      { status: 503 },
    );
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { message: "Banco de dados indisponível." },
      { status: 503 },
    );
  }

  // 3. Zero Trust: consulta `GET /v1/orders/{orderId}` diretamente no Mercado Pago (fonte autoritativa)
  let mpOrder;
  try {
    mpOrder = await getMercadoPagoOrder(dataId);
  } catch (err) {
    console.error("[webhook/mp] Erro ao consultar Order no Mercado Pago:", {
      mpOrderId: dataId,
      error: err instanceof Error ? err.message : "erro desconhecido",
    });
    return NextResponse.json(
      { message: "Erro temporário ao consultar Order." },
      { status: 502 },
    );
  }

  if (!mpOrder) {
    return NextResponse.json({ received: true, ignored: true }, { status: 200 });
  }

  // 4. Registro idempotente do evento por transição de estado autoritativo em `payment_webhook_events`
  const externalEventId = [
    "mercadopago",
    "order",
    mpOrder.id,
    mpOrder.status.toLowerCase(),
    (mpOrder.statusDetail ?? "none").toLowerCase(),
  ].join(":");

  const { data: existingEvent } = await supabase
    .from("payment_webhook_events")
    .select("id, processing_status")
    .eq("external_event_id", externalEventId)
    .maybeSingle();

  if (existingEvent?.processing_status === "processed") {
    return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
  }

  let webhookEventId = existingEvent?.id ?? null;
  if (!webhookEventId) {
    const { data: insertedEvent, error: insertEventError } = await supabase
      .from("payment_webhook_events")
      .insert({
        provider: "mercadopago",
        external_event_id: externalEventId,
        event_type: action || `order.${mpOrder.status.toLowerCase()}`,
        payload: {
          notification: {
            action,
            type: eventType,
            data_id: dataId,
          },
          order: {
            id: mpOrder.id,
            status: mpOrder.status,
            status_detail: mpOrder.statusDetail,
            external_reference: mpOrder.externalReference,
            total_amount: mpOrder.totalAmount,
            total_paid_amount: mpOrder.totalPaidAmount,
            payments: mpOrder.payments,
          },
        } as unknown as Json,
        processing_status: "received",
      })
      .select("id")
      .single();

    if (insertEventError) {
      if (insertEventError.code === "23505") {
        const { data: concurrentEvent } = await supabase
          .from("payment_webhook_events")
          .select("id, processing_status")
          .eq("external_event_id", externalEventId)
          .maybeSingle();
        if (concurrentEvent?.processing_status === "processed") {
          return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
        }
        webhookEventId = concurrentEvent?.id ?? null;
      } else {
        console.error("[webhook/mp] Erro ao registrar evento:", insertEventError);
        return NextResponse.json({ message: "Erro ao registrar evento." }, { status: 500 });
      }
    } else {
      webhookEventId = insertedEvent.id;
    }
  }

  const markEvent = async (
    status: "processed" | "ignored" | "failed",
    errorMessage?: string,
  ) => {
    if (!webhookEventId) return;
    await supabase
      .from("payment_webhook_events")
      .update({
        processing_status: status,
        error_message: errorMessage ?? null,
        processed_at: new Date().toISOString(),
      })
      .eq("id", webhookEventId);
  };

  // 5. Localiza o pedido interno e valida `external_reference` + `total_amount` (Zero Trust)
  const order = await findInternalOrder(supabase, mpOrder.externalReference, mpOrder.id);

  if (!order) {
    await markEvent(
      "ignored",
      `Pedido não encontrado para external_reference="${mpOrder.externalReference ?? ""}" / mp_order_id="${mpOrder.id}".`,
    );
    return NextResponse.json({ received: true, ignored: true }, { status: 200 });
  }

  if (
    mpOrder.externalReference &&
    mpOrder.externalReference !== order.id &&
    mpOrder.externalReference !== order.order_number
  ) {
    const refMismatch = `Divergência de external_reference na Order ${mpOrder.id}: recebido "${mpOrder.externalReference}", esperado "${order.id}".`;
    console.error("[webhook/mp]", refMismatch);
    await markEvent("failed", refMismatch);
    return NextResponse.json({ received: true, error: "reference_mismatch" }, { status: 200 });
  }

  let mpTotalCents: number;
  try {
    mpTotalCents = parseDecimalToCents(mpOrder.totalAmount);
  } catch {
    const parseErr = `total_amount inválido na Order ${mpOrder.id}: "${mpOrder.totalAmount}".`;
    console.error("[webhook/mp]", parseErr);
    await markEvent("failed", parseErr);
    return NextResponse.json({ received: true, error: "invalid_amount" }, { status: 200 });
  }

  if (mpTotalCents !== order.total_cents) {
    const mismatchMsg = `Divergência de valor na Order ${mpOrder.id}: recebido ${mpTotalCents} centavos, esperado ${order.total_cents} centavos.`;
    console.error("[webhook/mp]", mismatchMsg);
    await markEvent("failed", mismatchMsg);
    return NextResponse.json({ received: true, error: "amount_mismatch" }, { status: 200 });
  }

  const { paymentMethod, primaryPaymentId } = extractOrderPaymentMetadata(mpOrder.payments);
  const externalPaymentRef = primaryPaymentId || order.payment_external_id || mpOrder.id;

  const mapped = mapMercadoPagoOrderStatus({
    mpStatus: mpOrder.status,
    mpStatusDetail: mpOrder.statusDetail,
    currentOrderStatus: order.status,
    currentPaymentStatus: order.payment_status,
  });

  // 6. Processa transições de estado
  if (mapped.category === "paid") {
    const wasAlreadyApproved = order.payment_status === "approved";
    let stockConflictMessage: string | undefined;
    let updatedNotes = order.notes;
    let couponCounted = order.coupon_counted;

    if (!order.stock_deducted) {
      const { error: deductError } = await supabase.rpc("deduct_order_stock", {
        p_order_id: order.id,
      });

      if (deductError) {
        stockConflictMessage = `A Order (${mpOrder.id}) foi paga, mas não houve estoque suficiente para baixa automática: ${deductError.message}. Verifique manualmente e entre em contato com o cliente.`;
        console.error(
          "[webhook/mp] Ruptura de estoque em pedido pago:",
          order.order_number,
          deductError,
        );
        updatedNotes = appendNote(updatedNotes, `[ALERTA ESTOQUE] ${stockConflictMessage}`);
      }
    }

    if (order.coupon_id && !couponCounted) {
      const { error: couponRpcError } = await supabase.rpc("increment_coupon_use", {
        p_coupon_id: order.coupon_id,
      });

      if (!couponRpcError) {
        couponCounted = true;
      } else {
        console.warn(
          "[webhook/mp] Não foi possível incrementar uso do cupom:",
          order.coupon_code,
          couponRpcError.message,
        );
        updatedNotes = appendNote(
          updatedNotes,
          `[AVISO CUPOM] Cupom ${order.coupon_code ?? order.coupon_id} não pôde ser contabilizado: ${couponRpcError.message}`,
        );
      }
    }

    const { data: updatedOrder, error: updateError } = await updateOrderResilient(
      supabase,
      order.id,
      {
        status: mapped.orderStatus,
        payment_status: mapped.paymentStatus,
        payment_method: paymentMethod ?? order.payment_method,
        mp_order_id: mpOrder.id,
        payment_external_id: externalPaymentRef,
        coupon_counted: couponCounted,
        notes: updatedNotes,
      },
    );

    if (updateError || !updatedOrder) {
      console.error("[webhook/mp] Erro ao atualizar pedido aprovado:", updateError);
      await markEvent("failed", `Erro ao atualizar pedido: ${updateError?.message ?? "desconhecido"}`);
      return NextResponse.json({ message: "Erro ao atualizar pedido." }, { status: 500 });
    }

    if (!wasAlreadyApproved) {
      const [itemsResult, settingsResult] = await Promise.all([
        supabase.from("order_items").select("*").eq("order_id", order.id),
        supabase.from("store_settings").select("contact_email").eq("id", 1).maybeSingle(),
      ]);

      const orderItems = itemsResult.data ?? [];
      const fallbackAdminEmail = settingsResult.data?.contact_email ?? null;

      await Promise.allSettled([
        sendOrderConfirmationEmail(updatedOrder, orderItems),
        sendAdminNewOrderEmail(updatedOrder, orderItems, stockConflictMessage, fallbackAdminEmail),
      ]);
    }

    await markEvent("processed");
    return NextResponse.json({ received: true, processed: true }, { status: 200 });
  }

  if (mapped.category === "pending") {
    if (order.payment_status !== "approved") {
      const { error: pendingUpdateError } = await updateOrderResilient(supabase, order.id, {
        status: mapped.orderStatus,
        payment_status: mapped.paymentStatus,
        mp_order_id: mpOrder.id,
        payment_external_id: externalPaymentRef,
        payment_method: paymentMethod ?? order.payment_method,
      });

      if (pendingUpdateError) {
        await markEvent(
          "failed",
          `Erro ao atualizar pedido pendente: ${pendingUpdateError.message}`,
        );
        return NextResponse.json({ message: "Erro ao atualizar pedido." }, { status: 500 });
      }
    }

    await markEvent("processed");
    return NextResponse.json({ received: true, processed: true }, { status: 200 });
  }

  if (
    mapped.category === "cancelled" ||
    mapped.category === "failed" ||
    mapped.category === "refunded"
  ) {
    // Proteção contra regressão acidental de pedido já pago em eventos que não sejam estorno/chargeback
    if (
      (mapped.category === "cancelled" || mapped.category === "failed") &&
      order.payment_status === "approved"
    ) {
      await markEvent(
        "ignored",
        `Ignorada transição ${mpOrder.status} para pedido já aprovado (${order.order_number}).`,
      );
      return NextResponse.json({ received: true, ignored: true }, { status: 200 });
    }

    if (order.stock_deducted && mapped.shouldRestoreStock) {
      const { error: restoreError } = await supabase.rpc("restore_order_stock", {
        p_order_id: order.id,
      });

      if (restoreError) {
        console.error("[webhook/mp] Erro ao estornar estoque:", order.order_number, restoreError);
        await markEvent("failed", `Erro ao restaurar estoque: ${restoreError.message}`);
        return NextResponse.json({ message: "Erro ao restaurar estoque." }, { status: 500 });
      }
    }

    const { error: updateTerminalError } = await updateOrderResilient(supabase, order.id, {
      status: mapped.orderStatus,
      payment_status: mapped.paymentStatus,
      mp_order_id: mpOrder.id,
      payment_external_id: externalPaymentRef,
      payment_method: paymentMethod ?? order.payment_method,
    });

    if (updateTerminalError) {
      await markEvent(
        "failed",
        `Erro ao atualizar cancelamento/falha/estorno: ${updateTerminalError.message}`,
      );
      return NextResponse.json({ message: "Erro ao atualizar pedido." }, { status: 500 });
    }

    await markEvent("processed");
    return NextResponse.json({ received: true, processed: true }, { status: 200 });
  }

  await markEvent("ignored", `Status de Order não mapeado: ${mpOrder.status}`);
  return NextResponse.json({ received: true, ignored: true }, { status: 200 });
}
