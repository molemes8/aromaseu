import { NextResponse } from "next/server";
import { buildCsvDocument, getTodayIsoDateBR, type CsvPrimitive } from "@/lib/admin/csv";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { centsToInputValue } from "@/lib/format";
import {
  formatPaymentMethod,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/orders/status-labels";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatCPF, formatPhoneBR, onlyDigits } from "@/lib/validation/checkout";
import type { OrderItemRow, OrderRow, OrderStatus, PaymentStatus } from "@/types/database";

const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  "pending_payment",
  "paid",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
]);

const VALID_PAYMENT_STATUSES = new Set<PaymentStatus>([
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface OrderWithItemsRow extends OrderRow {
  items: OrderItemRow[] | null;
}

const ORDER_CSV_HEADERS = [
  "Número",
  "Data/Hora",
  "Status Pedido",
  "Status Pagamento",
  "Método Pagamento",
  "Cliente",
  "E-mail",
  "Telefone",
  "CPF",
  "Cidade/UF",
  "Modalidade Entrega",
  "Rastreio",
  "Itens",
  "Cupom",
  "Subtotal (R$)",
  "Desconto (R$)",
  "Frete (R$)",
  "Total (R$)",
] as const;

function formatDateTimeBR(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function extractCityState(rawAddress: OrderRow["shipping_address"]): string {
  if (!rawAddress || typeof rawAddress !== "object" || Array.isArray(rawAddress)) {
    return "";
  }
  const obj = rawAddress as Record<string, unknown>;
  const city = typeof obj.city === "string" ? obj.city.trim() : "";
  const state = typeof obj.state === "string" ? obj.state.trim().toUpperCase() : "";
  if (city && state) return `${city}/${state}`;
  if (city) return city;
  return "";
}

function summarizeOrderItems(items: OrderItemRow[] | null): string {
  if (!items || items.length === 0) return "";
  return items
    .map((item) => {
      const details = [item.fragrance_name_snapshot, item.volume_label_snapshot]
        .filter(Boolean)
        .join(" ");
      return `${item.quantity}x ${item.product_name_snapshot}${details ? ` (${details})` : ""}`;
    })
    .join(" | ");
}

export async function GET(request: Request) {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status")?.trim() ?? "";
    const paymentStatusParam = searchParams.get("payment_status")?.trim() ?? "";
    const fromParam = searchParams.get("from")?.trim() ?? "";
    const toParam = searchParams.get("to")?.trim() ?? "";
    const qParam = searchParams.get("q")?.trim() ?? "";

    let query = db
      .from("orders")
      .select("*, items:order_items(*)")
      .order("created_at", { ascending: false });

    if (statusParam && statusParam !== "all" && VALID_ORDER_STATUSES.has(statusParam as OrderStatus)) {
      query = query.eq("status", statusParam as OrderStatus);
    }

    if (
      paymentStatusParam &&
      paymentStatusParam !== "all" &&
      VALID_PAYMENT_STATUSES.has(paymentStatusParam as PaymentStatus)
    ) {
      query = query.eq("payment_status", paymentStatusParam as PaymentStatus);
    }

    if (fromParam && ISO_DATE_RE.test(fromParam)) {
      query = query.gte("created_at", `${fromParam}T00:00:00.000-03:00`);
    }

    if (toParam && ISO_DATE_RE.test(toParam)) {
      query = query.lte("created_at", `${toParam}T23:59:59.999-03:00`);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: "Não foi possível consultar os pedidos para exportação." },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }

    let orders = (data ?? []) as unknown as OrderWithItemsRow[];

    if (qParam) {
      const qLower = qParam.toLowerCase();
      const qDigits = onlyDigits(qParam);
      orders = orders.filter((o) => {
        if (o.order_number.toLowerCase().includes(qLower)) return true;
        if (o.customer_name.toLowerCase().includes(qLower)) return true;
        if (o.customer_email.toLowerCase().includes(qLower)) return true;
        if (qDigits && onlyDigits(o.customer_cpf).includes(qDigits)) return true;
        return false;
      });
    }

    const rows: CsvPrimitive[][] = orders.map((order) => {
      const shippingLabel = order.shipping_carrier
        ? `${order.shipping_method_name} (${order.shipping_carrier})`
        : order.shipping_method_name;

      return [
        order.order_number,
        formatDateTimeBR(order.created_at),
        ORDER_STATUS_LABELS[order.status] ?? order.status,
        PAYMENT_STATUS_LABELS[order.payment_status] ?? order.payment_status,
        formatPaymentMethod(order.payment_method),
        order.customer_name,
        order.customer_email,
        formatPhoneBR(order.customer_phone),
        formatCPF(order.customer_cpf),
        extractCityState(order.shipping_address),
        shippingLabel,
        order.tracking_code ?? "",
        summarizeOrderItems(order.items),
        order.coupon_code ?? "",
        centsToInputValue(order.subtotal_cents),
        centsToInputValue(order.discount_cents),
        centsToInputValue(order.shipping_cents),
        centsToInputValue(order.total_cents),
      ];
    });

    const csv = buildCsvDocument(ORDER_CSV_HEADERS, rows);
    const filename = `aroma-seu-vendas-${getTodayIsoDateBR()}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Erro inesperado ao exportar pedidos." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
