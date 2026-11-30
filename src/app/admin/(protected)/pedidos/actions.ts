"use server";

import { revalidateCatalogPaths, revalidateOrderPaths } from "@/lib/admin/revalidate";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { sendOrderShippedEmail } from "@/lib/notifications/email";
import { ORDER_STATUS_LABELS } from "@/lib/orders/status-labels";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";
import type { OrderStatus } from "@/types/database";

export interface OrderActionResult {
  ok: boolean;
  message?: string;
  warning?: string;
  error?: string;
}

const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  "pending_payment",
  "paid",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
]);

function handleActionError(err: unknown, fallback: string): OrderActionResult {
  if (err instanceof AdminAuthError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: fallback };
}

function formatDeductStockError(rawMessage: string): string {
  const match = rawMessage.match(
    /Insufficient stock for SKU\s+([^\s]+)\s+\(available:\s*(\d+),\s*requested:\s*(\d+)\)/i,
  );
  if (match) {
    return `Estoque insuficiente para o SKU ${match[1]} (disponível: ${match[2]}, solicitado no pedido: ${match[3]}). Reponha o estoque da variação ou desmarque a baixa automática.`;
  }
  if (rawMessage.toLowerCase().includes("without product variant reference")) {
    return "Um dos itens deste pedido não possui mais vínculo com uma variação ativa do catálogo para baixa automática.";
  }
  return `Não foi possível baixar o estoque automaticamente: ${rawMessage}`;
}

export interface UpdateOrderStatusInput {
  orderId: string;
  status: OrderStatus;
  notes: string;
  restoreStock: boolean;
  deductStock: boolean;
}

export async function updateOrderStatusAction(
  input: UpdateOrderStatusInput,
): Promise<OrderActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!isValidUUID(input.orderId)) {
      return { ok: false, error: "Identificador de pedido inválido." };
    }

    if (!VALID_ORDER_STATUSES.has(input.status)) {
      return { ok: false, error: "Status de pedido inválido." };
    }

    const notes = input.notes.trim() ? input.notes.trim().slice(0, 2000) : null;

    const { data: order, error: fetchError } = await db
      .from("orders")
      .select("id, order_number, status, stock_deducted")
      .eq("id", input.orderId)
      .maybeSingle();

    if (fetchError || !order) {
      return { ok: false, error: "Pedido não encontrado." };
    }

    let stockFeedbackNote = "";
    let catalogChanged = false;

    const isCancellationOrRefund = input.status === "cancelled" || input.status === "refunded";

    if (isCancellationOrRefund && order.stock_deducted && input.restoreStock) {
      const { error: restoreErr } = await db.rpc("restore_order_stock", {
        p_order_id: order.id,
      });

      if (restoreErr) {
        return {
          ok: false,
          error: `Não foi possível devolver os itens ao estoque: ${restoreErr.message}`,
        };
      }
      stockFeedbackNote = " Os itens foram devolvidos ao estoque automaticamente.";
      catalogChanged = true;
    } else if (input.status === "paid" && !order.stock_deducted && input.deductStock) {
      const { error: deductErr } = await db.rpc("deduct_order_stock", {
        p_order_id: order.id,
      });

      if (deductErr) {
        return {
          ok: false,
          error: formatDeductStockError(deductErr.message),
        };
      }
      stockFeedbackNote = " O estoque das variações foi baixado com sucesso.";
      catalogChanged = true;
    }

    const { error: updateError } = await db
      .from("orders")
      .update({
        status: input.status,
        notes,
      })
      .eq("id", order.id);

    if (updateError) {
      return { ok: false, error: "Não foi possível salvar as alterações do pedido." };
    }

    if (catalogChanged) {
      revalidateCatalogPaths();
    }
    revalidateOrderPaths(order.id, order.order_number);

    return {
      ok: true,
      message: `Pedido atualizado para "${ORDER_STATUS_LABELS[input.status]}".${stockFeedbackNote}`,
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao atualizar o pedido.");
  }
}

export interface SaveOrderTrackingInput {
  orderId: string;
  trackingCode: string;
  markAsShipped: boolean;
}

export async function saveOrderTrackingAction(
  input: SaveOrderTrackingInput,
): Promise<OrderActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!isValidUUID(input.orderId)) {
      return { ok: false, error: "Identificador de pedido inválido." };
    }

    const cleanTracking = input.trackingCode
      .trim()
      .replace(/[\r\n\t]+/g, " ")
      .slice(0, 120);

    const { data: currentOrder, error: fetchError } = await db
      .from("orders")
      .select("*")
      .eq("id", input.orderId)
      .maybeSingle();

    if (fetchError || !currentOrder) {
      return { ok: false, error: "Pedido não encontrado." };
    }

    const previousTracking = (currentOrder.tracking_code ?? "").trim();
    const shouldTransitionToShipped =
      Boolean(cleanTracking) &&
      input.markAsShipped &&
      currentOrder.status !== "shipped" &&
      currentOrder.status !== "delivered";

    const nextStatus: OrderStatus = shouldTransitionToShipped ? "shipped" : currentOrder.status;

    const { data: updatedOrder, error: updateError } = await db
      .from("orders")
      .update({
        tracking_code: cleanTracking || null,
        status: nextStatus,
      })
      .eq("id", currentOrder.id)
      .select("*")
      .single();

    if (updateError || !updatedOrder) {
      return { ok: false, error: "Não foi possível salvar o código de rastreio." };
    }

    revalidateOrderPaths(updatedOrder.id, updatedOrder.order_number);

    if (!cleanTracking) {
      return {
        ok: true,
        message: "Código de rastreio removido do pedido.",
      };
    }

    const isNewTracking = cleanTracking !== previousTracking;
    if (isNewTracking || shouldTransitionToShipped) {
      const emailRes = await sendOrderShippedEmail(updatedOrder);

      if (emailRes.sent) {
        return {
          ok: true,
          message: `Código de rastreio salvo${
            shouldTransitionToShipped ? " e pedido marcado como Enviado" : ""
          }. E-mail de aviso disparado para ${updatedOrder.customer_email}.`,
        };
      }

      if (emailRes.reason === "not_configured") {
        return {
          ok: true,
          message: `Código de rastreio salvo${
            shouldTransitionToShipped ? " e pedido marcado como Enviado" : ""
          }.`,
          warning:
            "O envio automático de e-mail está aguardando a configuração de RESEND_API_KEY. Você já pode avisar o cliente em 1 clique pelo botão de WhatsApp abaixo.",
        };
      }

      return {
        ok: true,
        message: `Código de rastreio salvo${
          shouldTransitionToShipped ? " e pedido marcado como Enviado" : ""
        }.`,
        warning:
          "Não foi possível enviar o e-mail automático neste instante. Use o botão de WhatsApp abaixo para encaminhar o rastreio ao cliente.",
      };
    }

    return {
      ok: true,
      message: "Dados de rastreio atualizados com sucesso.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao salvar o rastreio.");
  }
}
