import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, MapPin, Package, User } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { SITE_URL } from "@/lib/constants";
import { formatBRL, formatBusinessDays } from "@/lib/format";
import {
  formatPaymentMethod,
  getOrderStatusBadgeClass,
  getPaymentStatusBadgeClass,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/orders/status-labels";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatCPF, formatPhoneBR, isValidUUID, onlyDigits } from "@/lib/validation/checkout";
import type { OrderItemRow, OrderRow, ShippingAddress } from "@/types/database";
import { OrderActionPanels, OrderHeaderQuickActions } from "./OrderDetailClient";

export const metadata: Metadata = {
  title: "Detalhes do Pedido",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

function parseShippingAddress(raw: OrderRow["shipping_address"]): ShippingAddress | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  return {
    cep: typeof obj.cep === "string" ? obj.cep : "",
    street: typeof obj.street === "string" ? obj.street : "",
    number: typeof obj.number === "string" ? obj.number : "",
    complement: typeof obj.complement === "string" ? obj.complement : null,
    neighborhood: typeof obj.neighborhood === "string" ? obj.neighborhood : "",
    city: typeof obj.city === "string" ? obj.city : "",
    state: typeof obj.state === "string" ? obj.state : "",
    reference: typeof obj.reference === "string" ? obj.reference : null,
  };
}

function formatFullDateTimeBR(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function detectOrderAlertMessage(order: OrderRow): string | null {
  const notes = order.notes ?? "";
  const notesLower = notes.toLowerCase();

  if (
    notesLower.includes("[alerta") ||
    notesLower.includes("[aviso") ||
    notesLower.includes("ruptura") ||
    notesLower.includes("estoque suficiente") ||
    notesLower.includes("divergência") ||
    notesLower.includes("divergencia")
  ) {
    return notes;
  }

  if (
    order.payment_status === "approved" &&
    !order.stock_deducted &&
    order.status !== "cancelled" &&
    order.status !== "refunded"
  ) {
    return "Este pedido consta com pagamento aprovado, mas os itens ainda não foram baixados do estoque automaticamente. Confira a disponibilidade antes do preparo.";
  }

  return null;
}

export default async function AdminOrderDetailPage({ params }: PageProps) {
  await requireAdmin("page");
  const { id } = await params;

  if (!isValidUUID(id)) {
    notFound();
  }

  const db = requireSupabaseAdminClient();

  const [orderRes, itemsRes] = await Promise.all([
    db.from("orders").select("*").eq("id", id).maybeSingle(),
    db
      .from("order_items")
      .select("*")
      .eq("order_id", id)
      .order("product_name_snapshot", { ascending: true }),
  ]);

  if (orderRes.error || !orderRes.data) {
    notFound();
  }

  const order = orderRes.data as OrderRow;
  const items = (itemsRes.data ?? []) as OrderItemRow[];
  const address = parseShippingAddress(order.shipping_address);
  const isPickup = !address?.street || order.shipping_carrier?.toLowerCase() === "retirada";

  const alertMessage = detectOrderAlertMessage(order);
  const firstName = order.customer_name.trim().split(/\s+/)[0] || order.customer_name;
  const whatsappDigits = onlyDigits(order.customer_phone);

  const publicTrackingPath = `/pedido/${encodeURIComponent(
    order.order_number,
  )}?token=${encodeURIComponent(order.access_token)}`;
  const publicTrackingFullUrl = `${SITE_URL.replace(/\/+$/, "")}${publicTrackingPath}`;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/pedidos"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cafe-suave transition-colors hover:text-oliva-profundo"
        >
          <ArrowLeft size={14} />
          Voltar para pedidos
        </Link>
      </div>

      {/* Cabeçalho do pedido */}
      <div className="flex flex-col gap-4 border border-areia bg-marfim-claro p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-2xl text-cafe sm:text-3xl">{order.order_number}</h1>
            <span
              className={`border px-2.5 py-0.5 text-xs font-medium ${getOrderStatusBadgeClass(
                order.status,
              )}`}
            >
              {ORDER_STATUS_LABELS[order.status]}
            </span>
            <span
              className={`border px-2.5 py-0.5 text-xs font-medium ${getPaymentStatusBadgeClass(
                order.payment_status,
              )}`}
            >
              Pagamento: {PAYMENT_STATUS_LABELS[order.payment_status]}
            </span>
          </div>
          <p className="text-xs text-cafe-suave sm:text-sm">
            Realizado em {formatFullDateTimeBR(order.created_at)}
          </p>
        </div>

        <OrderHeaderQuickActions
          orderNumber={order.order_number}
          customerFirstName={firstName}
          whatsappDigits={whatsappDigits}
          publicTrackingPath={publicTrackingPath}
          publicTrackingFullUrl={publicTrackingFullUrl}
        />
      </div>

      {/* Banner de alerta em terracota quando houver conflito de estoque ou divergência */}
      {alertMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 border-2 border-terracota bg-terracota/10 p-4 text-cafe"
        >
          <AlertTriangle size={20} className="mt-0.5 shrink-0 text-terracota" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-terracota">
              Atenção operacional neste pedido
            </p>
            <p className="whitespace-pre-line leading-relaxed text-cafe">{alertMessage}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        {/* Coluna esquerda: Itens + Resumo Financeiro + Cliente e Entrega */}
        <div className="space-y-6">
          {/* Itens do pedido */}
          <section className="border border-areia bg-marfim-claro p-5">
            <div className="flex items-center justify-between border-b border-areia pb-3">
              <div className="flex items-center gap-2">
                <Package size={18} className="text-oliva-profundo" />
                <h2 className="font-serif text-lg text-cafe">
                  Itens do Pedido ({items.reduce((acc, i) => acc + i.quantity, 0)})
                </h2>
              </div>
              <span
                className={`border px-2 py-0.5 text-[11px] font-medium ${
                  order.stock_deducted
                    ? "border-oliva-profundo/35 bg-oliva-claro/20 text-oliva-profundo"
                    : "border-areia bg-marfim text-cafe-suave"
                }`}
              >
                {order.stock_deducted ? "Estoque baixado" : "Estoque não baixado"}
              </span>
            </div>

            {items.length === 0 ? (
              <p className="mt-4 text-sm text-cafe-suave">Nenhum item encontrado neste pedido.</p>
            ) : (
              <ul className="divide-y divide-areia">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-4 py-3.5 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-cafe">{item.product_name_snapshot}</p>
                      <p className="mt-0.5 text-xs text-cafe-suave">
                        {item.fragrance_name_snapshot ? `${item.fragrance_name_snapshot} · ` : ""}
                        {item.volume_label_snapshot}
                      </p>
                      <p className="mt-1 text-xs text-cafe-suave">
                        {item.quantity} un. × {formatBRL(item.unit_price_cents)}
                      </p>
                    </div>
                    <span className="shrink-0 font-medium text-cafe">
                      {formatBRL(item.line_total_cents)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {/* Resumo financeiro */}
            <div className="mt-5 space-y-2 border-t border-areia pt-4 text-sm">
              <div className="flex items-center justify-between text-cafe-suave">
                <span>Subtotal dos itens</span>
                <span className="text-cafe">{formatBRL(order.subtotal_cents)}</span>
              </div>

              {(order.discount_cents > 0 || order.coupon_code) && (
                <div className="flex items-center justify-between text-oliva-profundo">
                  <span>
                    Desconto{order.coupon_code ? ` (cupom ${order.coupon_code})` : ""}
                  </span>
                  <span>− {formatBRL(order.discount_cents)}</span>
                </div>
              )}

              <div className="flex items-start justify-between gap-4 text-cafe-suave">
                <div>
                  <span>Frete · {order.shipping_method_name}</span>
                  {(order.shipping_carrier || order.estimated_delivery_days) && (
                    <p className="text-xs text-cafe-suave">
                      {order.shipping_carrier ? `${order.shipping_carrier}` : ""}
                      {order.shipping_carrier && order.estimated_delivery_days ? " · " : ""}
                      {order.estimated_delivery_days && order.estimated_delivery_days > 0
                        ? `Prazo estimado: até ${formatBusinessDays(order.estimated_delivery_days)}`
                        : ""}
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-cafe">
                  {order.shipping_cents === 0 ? "Grátis" : formatBRL(order.shipping_cents)}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-areia pt-3 text-base font-semibold text-cafe">
                <span>Total do pedido</span>
                <span className="font-serif text-xl">{formatBRL(order.total_cents)}</span>
              </div>

              <div className="mt-3 grid gap-2 border-t border-areia pt-3 text-xs text-cafe-suave sm:grid-cols-2">
                <div>
                  <span className="block uppercase tracking-wider text-[10px]">
                    Meio / Provedor
                  </span>
                  <span className="font-medium text-cafe">
                    {formatPaymentMethod(order.payment_method)} ({order.payment_provider})
                  </span>
                </div>
                <div>
                  <span className="block uppercase tracking-wider text-[10px]">
                    ID Mercado Pago (Order / Pagamento)
                  </span>
                  <span className="font-mono text-cafe">
                    {order.mp_order_id &&
                    order.payment_external_id &&
                    order.mp_order_id !== order.payment_external_id
                      ? `${order.mp_order_id} (${order.payment_external_id})`
                      : (order.mp_order_id ??
                        order.payment_external_id ??
                        "Aguardando retorno do gateway")}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Dados do Cliente e Entrega */}
          <div className="grid gap-6 sm:grid-cols-2">
            <section className="space-y-3 border border-areia bg-marfim-claro p-5">
              <div className="flex items-center gap-2 border-b border-areia pb-2.5">
                <User size={17} className="text-oliva-profundo" />
                <h2 className="font-serif text-lg text-cafe">Dados do Cliente</h2>
              </div>

              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-xs text-cafe-suave">Nome completo</dt>
                  <dd className="font-medium text-cafe">{order.customer_name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-cafe-suave">E-mail</dt>
                  <dd className="break-all text-cafe">
                    <a
                      href={`mailto:${order.customer_email}`}
                      className="underline decoration-areia underline-offset-2 hover:text-oliva-profundo"
                    >
                      {order.customer_email}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-cafe-suave">WhatsApp / Telefone</dt>
                  <dd className="text-cafe">{formatPhoneBR(order.customer_phone)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-cafe-suave">CPF</dt>
                  <dd className="font-mono text-xs text-cafe">{formatCPF(order.customer_cpf)}</dd>
                </div>
              </dl>
            </section>

            <section className="space-y-3 border border-areia bg-marfim-claro p-5">
              <div className="flex items-center gap-2 border-b border-areia pb-2.5">
                <MapPin size={17} className="text-oliva-profundo" />
                <h2 className="font-serif text-lg text-cafe">Entrega / Destino</h2>
              </div>

              <div className="space-y-2 text-sm text-cafe">
                <p className="font-medium text-oliva-profundo">{order.shipping_method_name}</p>

                {isPickup ? (
                  <div className="border border-areia bg-marfim p-3 text-xs leading-relaxed text-cafe">
                    <strong className="block font-medium text-cafe">
                      Modalidade de retirada local
                    </strong>
                    Combine data, horário e endereço de retirada com o cliente pelo WhatsApp.
                    {address?.cep && (
                      <span className="mt-1 block text-cafe-suave">
                        CEP informado pelo cliente: {address.cep}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1 text-sm leading-relaxed text-cafe">
                    <p>
                      {address.street}, {address.number}
                      {address.complement ? ` — ${address.complement}` : ""}
                    </p>
                    <p className="text-cafe-suave">
                      {address.neighborhood} · {address.city}/{address.state}
                    </p>
                    <p className="font-mono text-xs text-cafe-suave">CEP {address.cep}</p>
                    {address.reference && (
                      <p className="pt-1 text-xs text-cafe-suave">
                        <strong className="text-cafe">Referência:</strong> {address.reference}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Coluna direita: Painéis operacionais (Rastreio e Status) */}
        <OrderActionPanels
          orderId={order.id}
          orderNumber={order.order_number}
          customerFirstName={firstName}
          whatsappDigits={whatsappDigits}
          currentStatus={order.status}
          currentNotes={order.notes}
          currentTrackingCode={order.tracking_code}
          stockDeducted={order.stock_deducted}
          publicTrackingPath={publicTrackingPath}
          publicTrackingFullUrl={publicTrackingFullUrl}
        />
      </div>
    </div>
  );
}
