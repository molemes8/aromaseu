import { NextResponse } from "next/server";
import {
  sendAdminNewOrderEmail,
  sendOrderConfirmationEmail,
} from "@/lib/notifications/email";
import {
  getMercadoPagoPayment,
  getMercadoPagoWebhookSecret,
  isMercadoPagoConfigured,
  verifyMercadoPagoWebhookSignature,
} from "@/lib/payments/mercadopago";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";
import type { Json, OrderStatus, PaymentMethod, PaymentStatus } from "@/types/database";

const PROGRESSED_FULFILLMENT_STATUSES = new Set<OrderStatus>([
  "preparing",
  "shipped",
  "delivered",
]);

function mapPaymentMethod(
  paymentTypeId: string | null,
  paymentMethodId: string | null,
): PaymentMethod | null {
  if (paymentMethodId === "pix" || paymentTypeId === "bank_transfer") {
    return "pix";
  }
  if (paymentTypeId === "credit_card") {
    return "credit_card";
  }
  return null;
}

function appendNote(existing: string | null, addition: string): string {
  return existing ? `${existing}\n${addition}` : addition;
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
    // Alguns pings IPN/webhook do Mercado Pago vêm apenas com query params
  }

  const queryType = url.searchParams.get("type") ?? url.searchParams.get("topic");
  const bodyType = typeof body.type === "string" ? body.type : typeof body.topic === "string" ? body.topic : null;
  const eventType = (bodyType ?? queryType ?? "").toLowerCase();

  const bodyData =
    body.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : null;

  const queryDataId = url.searchParams.get("data.id") ?? url.searchParams.get("id");
  const bodyDataId =
    bodyData?.id !== undefined && bodyData?.id !== null ? String(bodyData.id) : null;
  const dataId = queryDataId ?? bodyDataId;

  const action = typeof body.action === "string" ? body.action : null;

  // 1. Validação de assinatura HMAC-SHA256 (quando MERCADO_PAGO_WEBHOOK_SECRET estiver configurado)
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

  // 2. Ignora graciosamente eventos que não sejam de pagamento
  if (eventType !== "payment") {
    return NextResponse.json({ received: true, ignored: true });
  }

  if (!dataId || !/^\d+$/.test(dataId)) {
    return NextResponse.json({ received: true, ignored: true });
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

  // 3. Consulta o pagamento diretamente na API do Mercado Pago (fonte da verdade)
  let payment;
  try {
    payment = await getMercadoPagoPayment(dataId);
  } catch (err) {
    console.error("[webhook/mp] Erro ao consultar pagamento:", err);
    return NextResponse.json(
      { message: "Erro temporário ao consultar pagamento." },
      { status: 502 },
    );
  }

  if (!payment) {
    return NextResponse.json({ received: true, ignored: true });
  }

  // 4. Registro idempotente do evento em `payment_webhook_events`
  const externalEventId = `mercadopago:${payment.id}:${action || payment.status}`;

  const { data: existingEvent } = await supabase
    .from("payment_webhook_events")
    .select("id, processing_status")
    .eq("external_event_id", externalEventId)
    .maybeSingle();

  if (existingEvent?.processing_status === "processed") {
    return NextResponse.json({ received: true, duplicate: true });
  }

  let webhookEventId = existingEvent?.id ?? null;
  if (!webhookEventId) {
    const { data: insertedEvent, error: insertEventError } = await supabase
      .from("payment_webhook_events")
      .insert({
        provider: "mercadopago",
        external_event_id: externalEventId,
        event_type: action || `payment.${payment.status}`,
        payload: {
          body,
          payment: {
            id: payment.id,
            status: payment.status,
            status_detail: payment.statusDetail,
            external_reference: payment.externalReference,
            transaction_amount: payment.transactionAmount,
            payment_type_id: payment.paymentTypeId,
            payment_method_id: payment.paymentMethodId,
          },
        } as unknown as Json,
        processing_status: "received",
      })
      .select("id")
      .single();

    if (insertEventError) {
      if (insertEventError.code === "23505") {
        // Outro worker registrou o mesmo evento concorrentemente
        const { data: concurrentEvent } = await supabase
          .from("payment_webhook_events")
          .select("id, processing_status")
          .eq("external_event_id", externalEventId)
          .maybeSingle();
        if (concurrentEvent?.processing_status === "processed") {
          return NextResponse.json({ received: true, duplicate: true });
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

  // 5. Localiza o pedido por external_reference (order.id)
  if (!isValidUUID(payment.externalReference)) {
    await markEvent("ignored", "external_reference ausente ou não é um UUID válido.");
    return NextResponse.json({ received: true, ignored: true });
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("*")
    .eq("id", payment.externalReference!)
    .maybeSingle();

  if (orderError || !order) {
    await markEvent("ignored", `Pedido ${payment.externalReference} não encontrado.`);
    return NextResponse.json({ received: true, ignored: true });
  }

  // 6. Valida valor pago ao centavo
  const paidCents = Math.round(payment.transactionAmount * 100);
  if (paidCents !== order.total_cents) {
    const mismatchMsg = `Divergência de valor no pagamento ${payment.id}: pago ${paidCents} centavos, esperado ${order.total_cents} centavos.`;
    console.error("[webhook/mp]", mismatchMsg);
    await markEvent("failed", mismatchMsg);
    return NextResponse.json({ received: true, error: "amount_mismatch" });
  }

  const mappedMethod = mapPaymentMethod(payment.paymentTypeId, payment.paymentMethodId);

  // 7. Processa transições de status
  if (payment.status === "approved") {
    const wasAlreadyApproved = order.payment_status === "approved";
    let stockConflictMessage: string | undefined;
    let updatedNotes = order.notes;
    let couponCounted = order.coupon_counted;

    if (!order.stock_deducted) {
      const { error: deductError } = await supabase.rpc("deduct_order_stock", {
        p_order_id: order.id,
      });

      if (deductError) {
        stockConflictMessage = `O pagamento (${payment.id}) foi aprovado, mas não houve estoque suficiente para baixa automática: ${deductError.message}. Verifique manualmente e entre em contato com o cliente.`;
        console.error("[webhook/mp] Ruptura de estoque em pedido pago:", order.order_number, deductError);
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

    const nextStatus: OrderStatus = PROGRESSED_FULFILLMENT_STATUSES.has(order.status)
      ? order.status
      : "paid";

    const { data: updatedOrder, error: updateError } = await supabase
      .from("orders")
      .update({
        status: nextStatus,
        payment_status: "approved",
        payment_method: mappedMethod ?? order.payment_method,
        payment_external_id: payment.id,
        coupon_counted: couponCounted,
        notes: updatedNotes,
      })
      .eq("id", order.id)
      .select("*")
      .single();

    if (updateError || !updatedOrder) {
      console.error("[webhook/mp] Erro ao atualizar pedido aprovado:", updateError);
      await markEvent("failed", `Erro ao atualizar pedido: ${updateError?.message ?? "desconhecido"}`);
      return NextResponse.json({ message: "Erro ao atualizar pedido." }, { status: 500 });
    }

    // Dispara e-mails apenas na transição para pago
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
    return NextResponse.json({ received: true, processed: true });
  }

  if (
    payment.status === "pending" ||
    payment.status === "in_process" ||
    payment.status === "authorized"
  ) {
    if (order.payment_status !== "approved") {
      await supabase
        .from("orders")
        .update({
          payment_external_id: payment.id,
          payment_method: mappedMethod ?? order.payment_method,
        })
        .eq("id", order.id);
    }

    await markEvent("processed");
    return NextResponse.json({ received: true, processed: true });
  }

  if (payment.status === "rejected") {
    if (order.payment_status !== "approved") {
      await supabase
        .from("orders")
        .update({
          payment_status: "rejected",
          payment_external_id: payment.id,
          payment_method: mappedMethod ?? order.payment_method,
        })
        .eq("id", order.id);
    }

    await markEvent("processed");
    return NextResponse.json({ received: true, processed: true });
  }

  if (
    payment.status === "cancelled" ||
    payment.status === "refunded" ||
    payment.status === "charged_back"
  ) {
    const isRefund = payment.status === "refunded" || payment.status === "charged_back";
    const nextOrderStatus: OrderStatus = isRefund ? "refunded" : "cancelled";
    const nextPaymentStatus: PaymentStatus = isRefund ? "refunded" : "cancelled";

    if (order.stock_deducted) {
      const { error: restoreError } = await supabase.rpc("restore_order_stock", {
        p_order_id: order.id,
      });

      if (restoreError) {
        console.error("[webhook/mp] Erro ao estornar estoque:", order.order_number, restoreError);
        await markEvent("failed", `Erro ao restaurar estoque: ${restoreError.message}`);
        return NextResponse.json({ message: "Erro ao restaurar estoque." }, { status: 500 });
      }
    }

    const { error: updateCancelError } = await supabase
      .from("orders")
      .update({
        status: nextOrderStatus,
        payment_status: nextPaymentStatus,
        payment_external_id: payment.id,
        payment_method: mappedMethod ?? order.payment_method,
      })
      .eq("id", order.id);

    if (updateCancelError) {
      await markEvent("failed", `Erro ao atualizar cancelamento/estorno: ${updateCancelError.message}`);
      return NextResponse.json({ message: "Erro ao atualizar pedido." }, { status: 500 });
    }

    await markEvent("processed");
    return NextResponse.json({ received: true, processed: true });
  }

  await markEvent("ignored", `Status de pagamento não mapeado: ${payment.status}`);
  return NextResponse.json({ received: true, ignored: true });
}
