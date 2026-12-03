import type { Metadata } from "next";
import Link from "next/link";
import { ClearCartOnReturn } from "@/components/order/ClearCartOnReturn";
import { OrderStatusWatcher } from "@/components/order/OrderStatusWatcher";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { PageHeading } from "@/components/ui/PageHeading";
import { formatBRL, formatBusinessDays } from "@/lib/format";
import {
  formatPaymentMethod,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/orders/status-labels";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";
import type { OrderRow, ShippingAddress } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Acompanhamento do pedido",
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function parseAddress(raw: OrderRow["shipping_address"]): ShippingAddress | null {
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

function formatDateBR(iso: string): string {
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

function UnauthorizedOrderState() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-14 md:px-8 md:py-20">
      <div className="border border-areia bg-papel px-6 py-12 text-center md:px-10">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-oliva-profundo">
          Acompanhamento de pedido
        </p>
        <h1 className="font-serif text-3xl text-cafe md:text-4xl">Pedido não encontrado</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-cafe-suave">
          Não foi possível localizar este pedido com o link informado. Verifique se você abriu o
          endereço completo enviado por e-mail.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <ButtonLink href="/loja">Voltar à loja</ButtonLink>
          <ButtonLink href="/contato" variant="outline">
            Preciso de ajuda
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

type PaymentReturnIntent = "success" | "failure" | "pending" | null;

function resolvePaymentReturnIntent(
  rawSearch: Record<string, string | string[] | undefined>,
): PaymentReturnIntent {
  const pagamento = first(rawSearch.pagamento)?.trim().toLowerCase() ?? null;
  const retorno = first(rawSearch.retorno)?.trim().toLowerCase() ?? null;
  const mpStatus =
    (first(rawSearch.status) ?? first(rawSearch.collection_status))?.trim().toLowerCase() ?? null;
  const mpOrderId = first(rawSearch.order_id)?.trim() ?? null;

  if (
    pagamento === "sucesso" ||
    retorno === "aprovado" ||
    mpStatus === "processed" ||
    mpStatus === "approved"
  ) {
    return "success";
  }

  if (
    pagamento === "falha" ||
    retorno === "falha" ||
    mpStatus === "failed" ||
    mpStatus === "canceled" ||
    mpStatus === "cancelled" ||
    mpStatus === "rejected"
  ) {
    return "failure";
  }

  if (
    pagamento === "pendente" ||
    retorno === "pendente" ||
    mpStatus === "pending" ||
    mpStatus === "in_process" ||
    mpStatus === "processing" ||
    mpStatus === "action_required" ||
    mpStatus === "created" ||
    Boolean(mpOrderId)
  ) {
    return "pending";
  }

  return null;
}

export default async function PedidoPage({ params, searchParams }: Props) {
  const [{ orderNumber }, rawSearch] = await Promise.all([params, searchParams]);
  const token = first(rawSearch.token)?.trim() ?? "";
  const returnIntent = resolvePaymentReturnIntent(rawSearch);

  const cleanOrderNumber = orderNumber.trim();
  if (!cleanOrderNumber || cleanOrderNumber.length > 40 || !isValidUUID(token)) {
    return <UnauthorizedOrderState />;
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return <UnauthorizedOrderState />;
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("*")
    .eq("order_number", cleanOrderNumber)
    .eq("access_token", token)
    .maybeSingle();

  if (orderError || !order) {
    return <UnauthorizedOrderState />;
  }

  const { data: orderItems } = await supabase
    .from("order_items")
    .select("*")
    .eq("order_id", order.id);

  const items = orderItems ?? [];
  const address = parseAddress(order.shipping_address);
  const canResumePayment =
    order.status === "pending_payment" && Boolean(order.payment_checkout_url);

  const statusTone =
    order.status === "cancelled" || order.status === "refunded"
      ? "border-terracota/50 text-terracota"
      : order.status === "pending_payment"
        ? "border-areia text-cafe-suave"
        : "border-oliva-profundo text-oliva-profundo";

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-8 md:py-14">
      <ClearCartOnReturn orderNumber={order.order_number} shouldClear={Boolean(returnIntent)} />

      <PageHeading eyebrow="Acompanhamento" title={`Pedido ${order.order_number}`}>
        <p>Realizado em {formatDateBR(order.created_at)}.</p>
      </PageHeading>

      {returnIntent === "failure" && order.payment_status !== "approved" && (
        <aside
          role="status"
          className="mb-8 border border-terracota/60 bg-papel px-5 py-4 text-sm text-cafe"
        >
          {canResumePayment
            ? "O pagamento não foi concluído. Se desejar, você pode tentar novamente usando o botão abaixo."
            : "O pagamento não foi concluído ou expirou. Para comprar novamente, monte um novo pedido na loja."}
        </aside>
      )}

      {returnIntent === "success" && order.payment_status === "pending" && (
        <aside
          role="status"
          className="mb-8 border border-areia bg-papel px-5 py-4 text-sm text-cafe"
        >
          Recebemos seu retorno do ambiente de pagamento e estamos aguardando a confirmação final.
          Esta página será atualizada automaticamente em instantes.
        </aside>
      )}

      {returnIntent === "success" && order.payment_status === "approved" && (
        <aside
          role="status"
          className="mb-8 border border-oliva-profundo/50 bg-papel px-5 py-4 text-sm text-cafe"
        >
          Pagamento confirmado com sucesso! Obrigado pela sua compra na Aroma Seu.
        </aside>
      )}

      {returnIntent === "pending" && order.payment_status === "pending" && (
        <aside
          role="status"
          className="mb-8 border border-areia bg-papel px-5 py-4 text-sm text-cafe"
        >
          Seu pagamento está aguardando confirmação. Assim que o Mercado Pago confirmar, esta página
          será atualizada automaticamente.
        </aside>
      )}

      {/* Status do pedido e pagamento */}
      <section className="border border-areia bg-papel px-5 py-6 md:px-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-cafe-suave">Status do pedido</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex border bg-marfim-claro px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] ${statusTone}`}
              >
                {ORDER_STATUS_LABELS[order.status]}
              </span>
              <span className="text-sm text-cafe-suave">
                Pagamento:{" "}
                <strong className="font-medium text-cafe">
                  {PAYMENT_STATUS_LABELS[order.payment_status]}
                </strong>
                {order.payment_method ? ` (${formatPaymentMethod(order.payment_method)})` : ""}
              </span>
            </div>

            <OrderStatusWatcher
              orderNumber={order.order_number}
              token={order.access_token}
              initialStatus={order.status}
              initialPaymentStatus={order.payment_status}
            />
          </div>

          {canResumePayment && order.payment_checkout_url && (
            <a
              href={order.payment_checkout_url}
              className="inline-flex min-h-11 shrink-0 items-center justify-center border border-oliva-profundo bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
            >
              Retomar pagamento
            </a>
          )}
        </div>

        {order.tracking_code && (
          <div className="mt-5 border-t border-areia pt-4">
            <p className="text-xs uppercase tracking-[0.16em] text-cafe-suave">Código de rastreio</p>
            <p className="mt-1 font-mono text-sm font-medium text-cafe">{order.tracking_code}</p>
          </div>
        )}
      </section>

      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_320px]">
        {/* Itens comprados */}
        <section aria-labelledby="titulo-itens">
          <h2 id="titulo-itens" className="font-serif text-2xl text-cafe">
            Itens do pedido
          </h2>
          <ul className="mt-4 divide-y divide-areia border-y border-areia">
            {items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-cafe">{item.product_name_snapshot}</p>
                  <p className="mt-1 text-xs text-cafe-suave">
                    {[item.fragrance_name_snapshot, item.volume_label_snapshot]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="mt-1 text-xs text-cafe-suave">
                    {item.quantity} × {formatBRL(item.unit_price_cents)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-medium text-cafe">
                  {formatBRL(item.line_total_cents)}
                </p>
              </li>
            ))}
          </ul>

          {/* Entrega */}
          <div className="mt-8 border border-areia bg-marfim-claro px-5 py-5">
            <h2 className="font-serif text-xl text-cafe">Entrega</h2>
            <p className="mt-2 text-sm font-medium text-cafe">{order.shipping_method_name}</p>
            {order.estimated_delivery_days !== null && order.estimated_delivery_days > 0 && (
              <p className="mt-1 text-sm text-cafe-suave">
                Prazo estimado: até {formatBusinessDays(order.estimated_delivery_days)}
              </p>
            )}
            {address && address.street ? (
              <address className="mt-3 text-sm not-italic leading-relaxed text-cafe-suave">
                {address.street}, {address.number}
                {address.complement ? ` — ${address.complement}` : ""}
                <br />
                {address.neighborhood} · {address.city}/{address.state} · CEP {address.cep}
                {address.reference ? (
                  <>
                    <br />
                    Referência: {address.reference}
                  </>
                ) : null}
              </address>
            ) : (
              <p className="mt-3 text-sm text-cafe-suave">
                Modalidade sem endereço de envio (retirada).
              </p>
            )}
          </div>
        </section>

        {/* Resumo financeiro */}
        <aside aria-labelledby="titulo-resumo" className="self-start border border-areia bg-papel p-5">
          <h2 id="titulo-resumo" className="font-serif text-xl text-cafe">
            Resumo financeiro
          </h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-cafe-suave">Subtotal</dt>
              <dd className="text-cafe">{formatBRL(order.subtotal_cents)}</dd>
            </div>
            {order.discount_cents > 0 && (
              <div className="flex justify-between gap-3 text-oliva-profundo">
                <dt>Desconto{order.coupon_code ? ` (${order.coupon_code})` : ""}</dt>
                <dd>− {formatBRL(order.discount_cents)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-cafe-suave">Entrega</dt>
              <dd className="text-cafe">
                {order.shipping_cents === 0 ? "Grátis" : formatBRL(order.shipping_cents)}
              </dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-areia pt-3 text-base font-medium text-cafe">
              <dt>Total</dt>
              <dd>{formatBRL(order.total_cents)}</dd>
            </div>
          </dl>

          <p className="mt-5 text-xs leading-relaxed text-cafe-suave">
            Guarde este link ou o e-mail de confirmação para acompanhar as atualizações do seu
            pedido sempre que quiser.
          </p>

          <div className="mt-5 border-t border-areia pt-4 text-sm">
            <Link
              href="/loja"
              className="text-oliva-profundo underline underline-offset-4 hover:text-cafe"
            >
              Voltar para a loja
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
