import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  DollarSign,
  Download,
  FolderTree,
  Package,
  Plus,
  ShoppingBag,
  Sparkles,
  TicketPercent,
  Truck,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { formatBRL } from "@/lib/format";
import {
  getOrderStatusBadgeClass,
  ORDER_STATUS_LABELS,
} from "@/lib/orders/status-labels";
import { createSupabaseAdminClient, requireSupabaseAdminClient } from "@/lib/supabase/admin";
import type { OrderStatus, PaymentStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Visão Geral",
};

interface LowStockVariantRow {
  id: string;
  sku: string;
  volume_label: string;
  stock_quantity: number;
  product_id: string;
  product:
    | { id: string; name: string; is_active: boolean }
    | Array<{ id: string; name: string; is_active: boolean }>
    | null;
  fragrance: { name: string } | Array<{ name: string }> | null;
}

interface RecentOrderSummaryRow {
  id: string;
  order_number: string;
  customer_name: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  total_cents: number;
  created_at: string;
}

interface Last30DaysOrderRow {
  total_cents: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
}

function firstItem<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function formatShortDateBR(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default async function AdminOverviewPage() {
  await requireAdmin("page");
  const db = createSupabaseAdminClient() ?? requireSupabaseAdminClient();

  const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    awaitingPrepRes,
    pendingPaymentRes,
    last30DaysOrdersRes,
    recentOrdersRes,
    productsRes,
    activeProductsRes,
    categoriesRes,
    fragrancesRes,
    variantsRes,
    lowStockRes,
  ] = await Promise.all([
    db
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("status", ["paid", "preparing"]),
    db
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("payment_status", "pending")
      .eq("status", "pending_payment"),
    db
      .from("orders")
      .select("total_cents, status, payment_status")
      .gte("created_at", thirtyDaysAgoIso),
    db
      .from("orders")
      .select("id, order_number, customer_name, status, payment_status, total_cents, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    db.from("products").select("id", { count: "exact", head: true }),
    db.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
    db.from("categories").select("id", { count: "exact", head: true }).eq("is_active", true),
    db.from("fragrances").select("id", { count: "exact", head: true }).eq("is_active", true),
    db.from("product_variants").select("id", { count: "exact", head: true }).eq("is_active", true),
    db
      .from("product_variants")
      .select(
        "id, sku, volume_label, stock_quantity, product_id, product:products!inner(id, name, is_active), fragrance:fragrances(name)",
      )
      .eq("is_active", true)
      .eq("product.is_active", true)
      .lte("stock_quantity", 3)
      .order("stock_quantity", { ascending: true })
      .limit(8),
  ]);

  const awaitingPrepCount = awaitingPrepRes.count ?? 0;
  const pendingPaymentCount = pendingPaymentRes.count ?? 0;

  const last30DaysOrders = (last30DaysOrdersRes.data ?? []) as Last30DaysOrderRow[];
  const ordersCount30d = last30DaysOrders.length;
  const approvedRevenue30dCents = last30DaysOrders.reduce((acc, row) => {
    if (
      row.payment_status === "approved" &&
      row.status !== "cancelled" &&
      row.status !== "refunded"
    ) {
      return acc + (row.total_cents ?? 0);
    }
    return acc;
  }, 0);

  const recentOrders = (recentOrdersRes.data ?? []) as RecentOrderSummaryRow[];

  const totalProducts = productsRes.count ?? 0;
  const activeProducts = activeProductsRes.count ?? 0;
  const activeCategories = categoriesRes.count ?? 0;
  const activeFragrances = fragrancesRes.count ?? 0;
  const activeVariants = variantsRes.count ?? 0;

  const lowStockVariants = ((lowStockRes.data ?? []) as unknown as LowStockVariantRow[]).map(
    (row) => ({
      id: row.id,
      sku: row.sku,
      volumeLabel: row.volume_label,
      stockQuantity: row.stock_quantity,
      productId: row.product_id,
      productName: firstItem(row.product)?.name ?? "Produto",
      fragranceName: firstItem(row.fragrance)?.name ?? null,
    }),
  );

  return (
    <div className="space-y-8">
      {/* Cabeçalho + Exportações rápidas */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
            Painel da Loja
          </p>
          <h1 className="mt-1 font-serif text-2xl text-cafe sm:text-3xl">Visão Geral</h1>
          <p className="mt-1 text-sm text-cafe-suave">
            Vendas, pedidos em preparo, alertas de estoque e atalhos rápidos para o dia a dia.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/admin/export/products"
            className="inline-flex min-h-10 items-center justify-center gap-1.5 border border-areia bg-marfim-claro px-3.5 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo sm:text-sm"
          >
            <Download size={15} />
            Exportar Produtos (CSV)
          </a>

          <a
            href="/api/admin/export/orders"
            className="inline-flex min-h-10 items-center justify-center gap-1.5 border border-areia bg-marfim-claro px-3.5 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo sm:text-sm"
          >
            <Download size={15} />
            Exportar Vendas (CSV)
          </a>

          <Link
            href="/admin/produtos/novo"
            className="inline-flex min-h-10 items-center justify-center gap-1.5 bg-oliva-profundo px-4 text-xs font-medium text-marfim-claro transition-colors hover:bg-cafe sm:text-sm"
          >
            <Plus size={16} />
            Novo produto
          </Link>
        </div>
      </div>

      {/* Indicadores reais de vendas e operação */}
      <section aria-labelledby="operacao-heading" className="space-y-3">
        <h2
          id="operacao-heading"
          className="text-xs font-semibold uppercase tracking-wider text-cafe-suave"
        >
          Vendas e Operação
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/admin/pedidos?status=paid"
            className={`border p-4 transition-colors sm:p-5 ${
              awaitingPrepCount > 0
                ? "border-oliva-profundo bg-oliva-profundo text-marfim-claro hover:bg-cafe"
                : "border-areia bg-marfim-claro text-cafe hover:border-oliva-profundo"
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-medium uppercase tracking-wider ${
                  awaitingPrepCount > 0 ? "text-marfim-claro/85" : "text-cafe-suave"
                }`}
              >
                Pagos / Em preparo
              </span>
              <ShoppingBag
                size={17}
                className={awaitingPrepCount > 0 ? "text-marfim-claro" : "text-oliva-profundo"}
              />
            </div>
            <p className="mt-3 font-serif text-3xl">{awaitingPrepCount}</p>
            <p
              className={`mt-1 text-xs ${
                awaitingPrepCount > 0 ? "text-marfim-claro/85" : "text-cafe-suave"
              }`}
            >
              {awaitingPrepCount > 0
                ? "Aguardando preparo ou envio"
                : "Nenhum pedido pendente de envio"}
            </p>
          </Link>

          <Link
            href="/admin/pedidos?status=pending_payment"
            className="border border-areia bg-marfim-claro p-4 transition-colors hover:border-oliva-profundo sm:p-5"
          >
            <div className="flex items-center justify-between text-cafe-suave">
              <span className="text-xs font-medium uppercase tracking-wider">
                Pagamentos pendentes
              </span>
              <Clock size={17} className="text-terracota" />
            </div>
            <p className="mt-3 font-serif text-3xl text-cafe">{pendingPaymentCount}</p>
            <p className="mt-1 text-xs text-cafe-suave">Aguardando confirmação Pix / cartão</p>
          </Link>

          <Link
            href="/admin/pedidos?payment_status=approved"
            className="border border-areia bg-marfim-claro p-4 transition-colors hover:border-oliva-profundo sm:p-5"
          >
            <div className="flex items-center justify-between text-cafe-suave">
              <span className="text-xs font-medium uppercase tracking-wider">
                Faturamento (30 dias)
              </span>
              <DollarSign size={17} className="text-oliva-profundo" />
            </div>
            <p className="mt-3 font-serif text-2xl text-cafe sm:text-3xl">
              {formatBRL(approvedRevenue30dCents)}
            </p>
            <p className="mt-1 text-xs text-cafe-suave">Pagamentos aprovados ativos</p>
          </Link>

          <Link
            href="/admin/pedidos"
            className="border border-areia bg-marfim-claro p-4 transition-colors hover:border-oliva-profundo sm:p-5"
          >
            <div className="flex items-center justify-between text-cafe-suave">
              <span className="text-xs font-medium uppercase tracking-wider">
                Pedidos (30 dias)
              </span>
              <ShoppingBag size={17} className="text-oliva-profundo" />
            </div>
            <p className="mt-3 font-serif text-3xl text-cafe">{ordersCount30d}</p>
            <p className="mt-1 text-xs text-cafe-suave">Total recebidos no período</p>
          </Link>
        </div>
      </section>

      {/* Últimos 5 pedidos + Alertas de estoque lado a lado em telas grandes */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="ultimos-pedidos-heading"
          className="border border-areia bg-marfim-claro p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingBag size={18} className="text-oliva-profundo" />
              <h2 id="ultimos-pedidos-heading" className="font-serif text-lg text-cafe">
                Últimos pedidos
              </h2>
            </div>
            <Link
              href="/admin/pedidos"
              className="text-xs font-medium text-oliva-profundo underline underline-offset-4 hover:text-cafe"
            >
              Ver todos
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <p className="mt-4 text-sm text-cafe-suave">
              Nenhum pedido registrado ainda. Assim que clientes concluírem compras, eles aparecerão
              aqui.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-areia">
              {recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/admin/pedidos/${order.id}`}
                    className="flex items-center justify-between gap-3 py-3 transition-colors first:pt-0 last:pb-0 hover:bg-marfim/60"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-cafe">
                          {order.order_number}
                        </span>
                        <span
                          className={`border px-2 py-0.5 text-[11px] font-medium ${getOrderStatusBadgeClass(
                            order.status,
                          )}`}
                        >
                          {ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm text-cafe">{order.customer_name}</p>
                      <p className="text-xs text-cafe-suave">
                        {formatShortDateBR(order.created_at)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-semibold text-cafe">
                        {formatBRL(order.total_cents)}
                      </span>
                      <ArrowRight size={15} className="text-oliva-profundo" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Alertas de estoque baixo */}
        <section
          aria-labelledby="estoque-heading"
          className="border border-areia bg-marfim-claro p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-terracota" />
              <h2 id="estoque-heading" className="font-serif text-lg text-cafe">
                Atenção ao estoque (≤ 3 unidades)
              </h2>
            </div>
            <Link
              href="/admin/produtos"
              className="text-xs font-medium text-oliva-profundo underline underline-offset-4 hover:text-cafe"
            >
              Ver todos
            </Link>
          </div>

          {lowStockVariants.length === 0 ? (
            <p className="mt-4 text-sm text-cafe-suave">
              Nenhuma variação ativa com estoque baixo ou esgotado no momento.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-areia">
              {lowStockVariants.map((v) => (
                <li
                  key={v.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-cafe">{v.productName}</p>
                    <p className="truncate text-xs text-cafe-suave">
                      {v.fragranceName ? `${v.fragranceName} · ` : ""}
                      {v.volumeLabel} ({v.sku})
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="border border-terracota/40 bg-terracota/10 px-2.5 py-1 text-xs font-medium text-terracota">
                      {v.stockQuantity === 0 ? "Esgotado" : `${v.stockQuantity} un.`}
                    </span>
                    <Link
                      href={`/admin/produtos/${v.productId}#variacoes`}
                      className="text-xs font-medium text-oliva-profundo underline underline-offset-4 hover:text-cafe"
                    >
                      Repor
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Cards de resumo do catálogo */}
      <section aria-labelledby="catalogo-heading" className="space-y-3">
        <h2
          id="catalogo-heading"
          className="text-xs font-semibold uppercase tracking-wider text-cafe-suave"
        >
          Resumo do Catálogo
        </h2>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Link
            href="/admin/produtos"
            className="border border-areia bg-marfim-claro p-4 transition-colors hover:border-oliva-profundo sm:p-5"
          >
            <div className="flex items-center justify-between text-cafe-suave">
              <span className="text-xs font-medium uppercase tracking-wider">Produtos ativos</span>
              <Package size={17} className="text-oliva-profundo" />
            </div>
            <p className="mt-3 font-serif text-3xl text-cafe">{activeProducts}</p>
            <p className="mt-1 text-xs text-cafe-suave">{totalProducts} cadastrados no total</p>
          </Link>

          <Link
            href="/admin/produtos"
            className="border border-areia bg-marfim-claro p-4 transition-colors hover:border-oliva-profundo sm:p-5"
          >
            <div className="flex items-center justify-between text-cafe-suave">
              <span className="text-xs font-medium uppercase tracking-wider">Variações ativas</span>
              <Package size={17} className="text-oliva-profundo" />
            </div>
            <p className="mt-3 font-serif text-3xl text-cafe">{activeVariants}</p>
            <p className="mt-1 text-xs text-cafe-suave">Combinações de aroma × volume</p>
          </Link>

          <Link
            href="/admin/fragrancias"
            className="border border-areia bg-marfim-claro p-4 transition-colors hover:border-oliva-profundo sm:p-5"
          >
            <div className="flex items-center justify-between text-cafe-suave">
              <span className="text-xs font-medium uppercase tracking-wider">Fragrâncias</span>
              <Sparkles size={17} className="text-oliva-profundo" />
            </div>
            <p className="mt-3 font-serif text-3xl text-cafe">{activeFragrances}</p>
            <p className="mt-1 text-xs text-cafe-suave">Ativas e conectadas ao quiz</p>
          </Link>

          <Link
            href="/admin/categorias"
            className="border border-areia bg-marfim-claro p-4 transition-colors hover:border-oliva-profundo sm:p-5"
          >
            <div className="flex items-center justify-between text-cafe-suave">
              <span className="text-xs font-medium uppercase tracking-wider">Categorias</span>
              <FolderTree size={17} className="text-oliva-profundo" />
            </div>
            <p className="mt-3 font-serif text-3xl text-cafe">{activeCategories}</p>
            <p className="mt-1 text-xs text-cafe-suave">Linhas visíveis na loja</p>
          </Link>
        </div>
      </section>

      {/* Atalhos rápidos pensados para uso no celular */}
      <section aria-labelledby="atalhos-heading" className="space-y-3">
        <h2
          id="atalhos-heading"
          className="text-xs font-semibold uppercase tracking-wider text-cafe-suave"
        >
          Atalhos Rápidos
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            href="/admin/pedidos"
            className="flex items-center justify-between border border-areia bg-marfim-claro px-4 py-4 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo"
          >
            <span className="flex items-center gap-2.5">
              <ShoppingBag size={16} className="text-oliva-profundo" />
              Gerenciar pedidos e rastreio
            </span>
            <ArrowRight size={16} className="text-oliva-profundo" />
          </Link>
          <Link
            href="/admin/cupons"
            className="flex items-center justify-between border border-areia bg-marfim-claro px-4 py-4 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo"
          >
            <span className="flex items-center gap-2.5">
              <TicketPercent size={16} className="text-oliva-profundo" />
              Cupons promocionais
            </span>
            <ArrowRight size={16} className="text-oliva-profundo" />
          </Link>
          <Link
            href="/admin/fretes"
            className="flex items-center justify-between border border-areia bg-marfim-claro px-4 py-4 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo"
          >
            <span className="flex items-center gap-2.5">
              <Truck size={16} className="text-oliva-profundo" />
              Regras de frete e retirada
            </span>
            <ArrowRight size={16} className="text-oliva-profundo" />
          </Link>
          <Link
            href="/admin/produtos/novo"
            className="flex items-center justify-between border border-areia bg-marfim-claro px-4 py-4 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo"
          >
            <span>Cadastrar novo produto</span>
            <ArrowRight size={16} className="text-oliva-profundo" />
          </Link>
          <Link
            href="/admin/fragrancias"
            className="flex items-center justify-between border border-areia bg-marfim-claro px-4 py-4 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo"
          >
            <span>Fragrâncias e links do quiz</span>
            <ArrowRight size={16} className="text-oliva-profundo" />
          </Link>
          <Link
            href="/admin/categorias"
            className="flex items-center justify-between border border-areia bg-marfim-claro px-4 py-4 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo"
          >
            <span>Organizar categorias e kits</span>
            <ArrowRight size={16} className="text-oliva-profundo" />
          </Link>
        </div>
      </section>
    </div>
  );
}
