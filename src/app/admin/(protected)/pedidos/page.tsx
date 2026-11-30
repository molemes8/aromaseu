import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Search,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { formatBRL } from "@/lib/format";
import {
  formatShortPaymentMethod,
  getOrderStatusBadgeClass,
  getPaymentStatusBadgeClass,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/orders/status-labels";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { onlyDigits } from "@/lib/validation/checkout";
import type { OrderRow, OrderStatus, PaymentStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Pedidos",
};

const VALID_ORDER_STATUSES: OrderStatus[] = [
  "pending_payment",
  "paid",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];

const VALID_PAYMENT_STATUSES: PaymentStatus[] = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

function formatDateTimeBR(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function hasWebhookWarning(order: OrderRow): boolean {
  const notesLower = (order.notes ?? "").toLowerCase();
  if (
    notesLower.includes("[alerta") ||
    notesLower.includes("[aviso") ||
    notesLower.includes("ruptura") ||
    notesLower.includes("divergência") ||
    notesLower.includes("divergencia") ||
    notesLower.includes("estoque suficiente")
  ) {
    return true;
  }
  if (
    order.payment_status === "approved" &&
    !order.stock_deducted &&
    order.status !== "cancelled" &&
    order.status !== "refunded"
  ) {
    return true;
  }
  return false;
}

export default async function AdminPedidosPage({ searchParams }: PageProps) {
  await requireAdmin("page");
  const db = requireSupabaseAdminClient();

  const rawParams = await searchParams;
  const q = firstParam(rawParams.q).trim();
  const rawStatus = firstParam(rawParams.status).trim();
  const rawPaymentStatus = firstParam(rawParams.payment_status).trim();
  const rawFrom = firstParam(rawParams.from).trim();
  const rawTo = firstParam(rawParams.to).trim();

  const statusFilter: OrderStatus | "all" = VALID_ORDER_STATUSES.includes(rawStatus as OrderStatus)
    ? (rawStatus as OrderStatus)
    : "all";

  const paymentStatusFilter: PaymentStatus | "all" = VALID_PAYMENT_STATUSES.includes(
    rawPaymentStatus as PaymentStatus,
  )
    ? (rawPaymentStatus as PaymentStatus)
    : "all";

  const fromDate = ISO_DATE_RE.test(rawFrom) ? rawFrom : "";
  const toDate = ISO_DATE_RE.test(rawTo) ? rawTo : "";

  let query = db
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(300);

  if (statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  if (paymentStatusFilter !== "all") {
    query = query.eq("payment_status", paymentStatusFilter);
  }

  if (fromDate) {
    query = query.gte("created_at", `${fromDate}T00:00:00.000-03:00`);
  }

  if (toDate) {
    query = query.lte("created_at", `${toDate}T23:59:59.999-03:00`);
  }

  const { data } = await query;
  let orders = (data ?? []) as OrderRow[];

  if (q) {
    const qLower = q.toLowerCase();
    const qDigits = onlyDigits(q);
    orders = orders.filter((order) => {
      if (order.order_number.toLowerCase().includes(qLower)) return true;
      if (order.customer_name.toLowerCase().includes(qLower)) return true;
      if (order.customer_email.toLowerCase().includes(qLower)) return true;
      if (qDigits && onlyDigits(order.customer_cpf).includes(qDigits)) return true;
      return false;
    });
  }

  const exportParams = new URLSearchParams();
  if (statusFilter !== "all") exportParams.set("status", statusFilter);
  if (paymentStatusFilter !== "all") exportParams.set("payment_status", paymentStatusFilter);
  if (fromDate) exportParams.set("from", fromDate);
  if (toDate) exportParams.set("to", toDate);
  if (q) exportParams.set("q", q);
  const exportHref = `/api/admin/export/orders${
    exportParams.toString() ? `?${exportParams.toString()}` : ""
  }`;

  const hasActiveFilters =
    Boolean(q) ||
    statusFilter !== "all" ||
    paymentStatusFilter !== "all" ||
    Boolean(fromDate) ||
    Boolean(toDate);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
            Operação
          </p>
          <h1 className="mt-1 font-serif text-2xl text-cafe sm:text-3xl">Pedidos</h1>
          <p className="mt-1 text-sm text-cafe-suave">
            Acompanhe pagamentos, preparo artesanal, códigos de rastreio e histórico de vendas.
          </p>
        </div>

        <a
          href={exportHref}
          className="inline-flex min-h-11 items-center justify-center gap-2 border border-areia bg-marfim-claro px-4 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo"
        >
          <Download size={16} />
          Exportar CSV
        </a>
      </div>

      {/* Atalhos rápidos de filtro por status */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { value: "all", label: "Todos" },
            { value: "paid", label: "Pagos" },
            { value: "preparing", label: "Em preparo" },
            { value: "shipped", label: "Enviados" },
            { value: "pending_payment", label: "Aguardando pagto." },
            { value: "delivered", label: "Entregues" },
            { value: "cancelled", label: "Cancelados" },
          ] as const
        ).map((pill) => {
          const isCurrent = statusFilter === pill.value;
          const nextParams = new URLSearchParams();
          if (pill.value !== "all") nextParams.set("status", pill.value);
          if (paymentStatusFilter !== "all") nextParams.set("payment_status", paymentStatusFilter);
          if (fromDate) nextParams.set("from", fromDate);
          if (toDate) nextParams.set("to", toDate);
          if (q) nextParams.set("q", q);
          const href = `/admin/pedidos${nextParams.toString() ? `?${nextParams.toString()}` : ""}`;

          return (
            <Link
              key={pill.value}
              href={href}
              className={`inline-flex min-h-9 items-center border px-3 text-xs font-medium transition-colors ${
                isCurrent
                  ? "border-oliva-profundo bg-oliva-profundo text-marfim-claro"
                  : "border-areia bg-marfim-claro text-cafe hover:border-oliva-profundo"
              }`}
            >
              {pill.label}
            </Link>
          );
        })}
      </div>

      {/* Formulário de filtros via searchParams */}
      <form
        action="/admin/pedidos"
        method="GET"
        className="space-y-3 border border-areia bg-marfim-claro p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-cafe-suave"
            />
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar por pedido (AS-...), cliente, e-mail ou CPF"
              aria-label="Buscar pedido"
              className="h-11 w-full border border-areia bg-marfim pl-10 pr-3.5 text-sm text-cafe placeholder:text-cafe-suave/70 focus:border-oliva-profundo focus:outline-none"
            />
          </div>

          <div>
            <select
              name="status"
              defaultValue={statusFilter}
              aria-label="Status do pedido"
              className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
            >
              <option value="all">Status do pedido: Todos</option>
              {VALID_ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ORDER_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              name="payment_status"
              defaultValue={paymentStatusFilter}
              aria-label="Status do pagamento"
              className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
            >
              <option value="all">Pagamento: Todos</option>
              {VALID_PAYMENT_STATUSES.map((ps) => (
                <option key={ps} value={ps}>
                  {PAYMENT_STATUS_LABELS[ps]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-areia pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="filter-from" className="text-xs font-medium text-cafe-suave">
                De:
              </label>
              <input
                id="filter-from"
                type="date"
                name="from"
                defaultValue={fromDate}
                className="h-10 border border-areia bg-marfim px-2.5 text-xs text-cafe focus:border-oliva-profundo focus:outline-none sm:text-sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="filter-to" className="text-xs font-medium text-cafe-suave">
                Até:
              </label>
              <input
                id="filter-to"
                type="date"
                name="to"
                defaultValue={toDate}
                className="h-10 border border-areia bg-marfim px-2.5 text-xs text-cafe focus:border-oliva-profundo focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <Link
                href="/admin/pedidos"
                className="inline-flex h-10 items-center gap-1 border border-areia bg-marfim px-3 text-xs font-medium text-cafe-suave hover:border-cafe hover:text-cafe"
              >
                <X size={14} />
                Limpar
              </Link>
            )}
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center bg-oliva-profundo px-4 text-xs font-medium text-marfim-claro transition-colors hover:bg-cafe sm:text-sm"
            >
              Filtrar
            </button>
          </div>
        </div>
      </form>

      {/* Contagem */}
      <div className="flex items-center justify-between text-xs text-cafe-suave">
        <span>
          Exibindo <strong className="text-cafe">{orders.length}</strong>{" "}
          {orders.length === 1 ? "pedido" : "pedidos"}
        </span>
      </div>

      {/* Lista vazia */}
      {orders.length === 0 ? (
        <div className="border border-areia bg-marfim-claro p-10 text-center">
          <ShoppingBag size={28} className="mx-auto text-cafe-suave" strokeWidth={1.5} />
          <p className="mt-3 font-serif text-lg text-cafe">Nenhum pedido encontrado</p>
          <p className="mt-1 text-sm text-cafe-suave">
            {hasActiveFilters
              ? "Tente ajustar os filtros ou limpar a busca para ver todos os pedidos."
              : "Os pedidos realizados na loja aparecerão aqui automaticamente."}
          </p>
        </div>
      ) : (
        <>
          {/* Cards mobile (< md) */}
          <div className="space-y-3 md:hidden">
            {orders.map((order) => {
              const warning = hasWebhookWarning(order);
              const hasTracking = Boolean(order.tracking_code?.trim());

              return (
                <Link
                  key={order.id}
                  href={`/admin/pedidos/${order.id}`}
                  className="block space-y-3 border border-areia bg-marfim-claro p-4 transition-colors hover:border-oliva-profundo"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-semibold text-cafe">
                          {order.order_number}
                        </span>
                        {warning && (
                          <span title="Requer atenção (estoque ou aviso)">
                            <AlertTriangle size={15} className="text-terracota" />
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-cafe-suave">
                        {formatDateTimeBR(order.created_at)}
                      </p>
                    </div>

                    <span className="font-serif text-lg font-medium text-cafe">
                      {formatBRL(order.total_cents)}
                    </span>
                  </div>

                  <div>
                    <p className="font-medium text-cafe">{order.customer_name}</p>
                    <p className="truncate text-xs text-cafe-suave">
                      {formatShortPaymentMethod(order.payment_method)} · {order.shipping_method_name}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`border px-2 py-0.5 text-[11px] font-medium ${getOrderStatusBadgeClass(
                        order.status,
                      )}`}
                    >
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>

                    <span
                      className={`border px-2 py-0.5 text-[11px] font-medium ${getPaymentStatusBadgeClass(
                        order.payment_status,
                      )}`}
                    >
                      Pagto: {PAYMENT_STATUS_LABELS[order.payment_status]}
                    </span>

                    {hasTracking && (
                      <span className="inline-flex items-center gap-1 border border-oliva-profundo/30 bg-marfim px-2 py-0.5 font-mono text-[11px] text-oliva-profundo">
                        <Truck size={11} />
                        {order.tracking_code}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Tabela desktop (>= md) */}
          <div className="hidden overflow-x-auto border border-areia bg-marfim-claro md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-areia bg-papel text-xs uppercase tracking-wider text-cafe-suave">
                  <th className="px-4 py-3 font-semibold">Pedido</th>
                  <th className="px-4 py-3 font-semibold">Data/Hora</th>
                  <th className="px-4 py-3 font-semibold">Cliente</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Pagamento</th>
                  <th className="px-4 py-3 font-semibold">Rastreio</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 text-right font-semibold">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-areia">
                {orders.map((order) => {
                  const warning = hasWebhookWarning(order);
                  const hasTracking = Boolean(order.tracking_code?.trim());

                  return (
                    <tr key={order.id} className="hover:bg-marfim/50">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/admin/pedidos/${order.id}`}
                            className="font-mono text-xs font-semibold text-cafe hover:text-oliva-profundo"
                          >
                            {order.order_number}
                          </Link>
                          {warning && (
                            <span title="Atenção: verifique estoque ou anotações do pedido">
                              <AlertTriangle size={14} className="text-terracota" />
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-cafe-suave">
                        {formatDateTimeBR(order.created_at)}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-cafe">{order.customer_name}</p>
                        <p className="max-w-[200px] truncate text-xs text-cafe-suave">
                          {order.customer_email}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-block border px-2.5 py-0.5 text-xs font-medium ${getOrderStatusBadgeClass(
                            order.status,
                          )}`}
                        >
                          {ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-0.5">
                          <span
                            className={`inline-block border px-2 py-0.5 text-[11px] font-medium ${getPaymentStatusBadgeClass(
                              order.payment_status,
                            )}`}
                          >
                            {PAYMENT_STATUS_LABELS[order.payment_status]}
                          </span>
                          <span className="text-[11px] text-cafe-suave">
                            {formatShortPaymentMethod(order.payment_method)}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {hasTracking ? (
                          <span className="inline-flex items-center gap-1 border border-oliva-profundo/30 bg-marfim px-2 py-0.5 font-mono text-xs text-oliva-profundo">
                            <CheckCircle2 size={12} />
                            {order.tracking_code}
                          </span>
                        ) : (
                          <span className="text-xs text-cafe-suave">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap font-medium text-cafe">
                        {formatBRL(order.total_cents)}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <Link
                          href={`/admin/pedidos/${order.id}`}
                          className="inline-flex h-8 items-center gap-1 border border-areia bg-marfim px-3 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo"
                        >
                          Gerenciar
                          <ArrowRight size={13} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
