"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Download,
  Edit2,
  ImageIcon,
  Plus,
  Power,
  Search,
} from "lucide-react";
import { shouldBypassOptimizer } from "@/lib/catalog-utils";
import { formatBRL, formatBusinessDays } from "@/lib/format";
import { toggleProductActiveAction } from "./actions";

export interface AdminProductListItem {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  primaryImageUrl: string | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  variantsCount: number;
  activeVariantsCount: number;
  totalStock: number;
  hasLowStockVariant: boolean;
  hasZeroStockVariant: boolean;
  productionDays: number;
  isActive: boolean;
  isFeatured: boolean;
}

interface ProductsListClientProps {
  products: AdminProductListItem[];
  categories: Array<{ id: string; name: string }>;
}

function renderPriceRange(min: number | null, max: number | null): string {
  if (min === null || max === null) {
    return "Sem variações";
  }
  if (min === max) {
    return formatBRL(min);
  }
  return `${formatBRL(min)} – ${formatBRL(max)}`;
}

export function ProductsListClient({ products, categories }: ProductsListClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "draft">("all");
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.categoryId !== categoryFilter) {
        return false;
      }
      if (statusFilter === "active" && !p.isActive) {
        return false;
      }
      if (statusFilter === "draft" && p.isActive) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q) && !p.slug.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [products, query, categoryFilter, statusFilter]);

  function handleToggleStatus(item: AdminProductListItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleProductActiveAction(item.id, !item.isActive);
      setFeedback(res.ok ? (res.message ?? null) : (res.error ?? "Erro ao alterar status."));
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
            Catálogo
          </p>
          <h1 className="mt-1 font-serif text-2xl text-cafe sm:text-3xl">Produtos</h1>
          <p className="mt-1 text-sm text-cafe-suave">
            Cadastre produtos, envie fotos otimizadas em WebP e controle preços e estoques por
            variação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/admin/export/products"
            className="inline-flex min-h-11 items-center justify-center gap-2 border border-areia bg-marfim-claro px-4 text-sm font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo"
          >
            <Download size={16} />
            Exportar CSV
          </a>

          <Link
            href="/admin/produtos/novo"
            className="inline-flex min-h-11 items-center justify-center gap-2 bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
          >
            <Plus size={18} />
            Novo produto
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="border border-oliva-profundo/35 bg-oliva-claro/20 px-4 py-3 text-sm text-cafe"
        >
          {feedback}
        </div>
      )}

      {/* Filtros mobile-first */}
      <div className="grid gap-3 border border-areia bg-marfim-claro p-4 sm:grid-cols-[1.4fr_1fr_0.8fr]">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-cafe-suave"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar produto por nome..."
            aria-label="Buscar produto por nome"
            className="h-11 w-full border border-areia bg-marfim pl-10 pr-3.5 text-sm text-cafe placeholder:text-cafe-suave/70 focus:border-oliva-profundo focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filtrar por categoria"
          className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
        >
          <option value="all">Todas as categorias</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "draft")}
          aria-label="Filtrar por status"
          className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
        >
          <option value="all">Todos os status</option>
          <option value="active">Ativos</option>
          <option value="draft">Rascunhos</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-areia bg-marfim-claro p-8 text-center text-sm text-cafe-suave">
          {products.length === 0 ? (
            <>
              Nenhum produto cadastrado ainda. Clique em <strong>+ Novo produto</strong> para criar
              o primeiro item da vitrine.
            </>
          ) : (
            "Nenhum produto encontrado com os filtros selecionados."
          )}
        </div>
      ) : (
        <>
          {/* Cards responsivos no mobile (< lg) */}
          <div className="space-y-3 lg:hidden">
            {filtered.map((item) => {
              const stockAlert = item.hasZeroStockVariant || item.hasLowStockVariant;
              return (
                <article
                  key={item.id}
                  className="border border-areia bg-marfim-claro p-4 transition-colors"
                >
                  <div className="flex gap-3.5">
                    <Link
                      href={`/admin/produtos/${item.id}`}
                      className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden border border-areia bg-papel"
                    >
                      {item.primaryImageUrl ? (
                        <Image
                          src={item.primaryImageUrl}
                          alt={item.name}
                          fill
                          sizes="80px"
                          unoptimized={shouldBypassOptimizer(item.primaryImageUrl)}
                          className="object-cover"
                        />
                      ) : (
                        <ImageIcon size={22} className="text-cafe-suave/50" />
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/admin/produtos/${item.id}`}
                          className="font-medium leading-snug text-cafe hover:text-oliva-profundo"
                        >
                          {item.name}
                        </Link>
                        <span
                          className={`shrink-0 border px-2 py-0.5 text-[11px] font-medium ${
                            item.isActive
                              ? "border-oliva-profundo/30 bg-oliva-claro/25 text-oliva-profundo"
                              : "border-areia bg-marfim text-cafe-suave"
                          }`}
                        >
                          {item.isActive ? "Ativo" : "Rascunho"}
                        </span>
                      </div>

                      <p className="mt-0.5 text-xs text-cafe-suave">{item.categoryName}</p>
                      <p className="mt-1.5 text-sm font-medium text-cafe">
                        {renderPriceRange(item.minPriceCents, item.maxPriceCents)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-areia pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 font-medium ${
                          stockAlert
                            ? "border border-terracota/40 bg-terracota/10 text-terracota"
                            : "border border-areia bg-marfim text-cafe"
                        }`}
                      >
                        {stockAlert && <AlertTriangle size={12} />}
                        Estoque: {item.totalStock} un.
                      </span>

                      <span className="text-cafe-suave">
                        {item.productionDays === 0
                          ? "Pronta entrega"
                          : `Produção: ${formatBusinessDays(item.productionDays)}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleStatus(item)}
                        title={item.isActive ? "Mover para rascunho" : "Ativar produto"}
                        className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                      >
                        <Power size={15} />
                      </button>

                      <Link
                        href={`/admin/produtos/${item.id}`}
                        className="inline-flex h-9 items-center gap-1.5 bg-oliva-profundo px-3.5 text-xs font-medium text-marfim-claro hover:bg-cafe"
                      >
                        <Edit2 size={13} />
                        Gerenciar
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Tabela limpa no desktop (lg:) */}
          <div className="hidden overflow-x-auto border border-areia bg-marfim-claro lg:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-areia bg-papel text-xs uppercase tracking-wider text-cafe-suave">
                  <th className="px-4 py-3 font-semibold">Produto</th>
                  <th className="px-4 py-3 font-semibold">Categoria</th>
                  <th className="px-4 py-3 font-semibold">Faixa de preço</th>
                  <th className="px-4 py-3 font-semibold">Estoque total</th>
                  <th className="px-4 py-3 font-semibold">Produção</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-areia">
                {filtered.map((item) => {
                  const stockAlert = item.hasZeroStockVariant || item.hasLowStockVariant;
                  return (
                    <tr key={item.id} className="hover:bg-marfim/50">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <Link
                            href={`/admin/produtos/${item.id}`}
                            className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden border border-areia bg-papel"
                          >
                            {item.primaryImageUrl ? (
                              <Image
                                src={item.primaryImageUrl}
                                alt={item.name}
                                fill
                                sizes="48px"
                                unoptimized={shouldBypassOptimizer(item.primaryImageUrl)}
                                className="object-cover"
                              />
                            ) : (
                              <ImageIcon size={18} className="text-cafe-suave/50" />
                            )}
                          </Link>

                          <div className="min-w-0">
                            <Link
                              href={`/admin/produtos/${item.id}`}
                              className="font-medium text-cafe hover:text-oliva-profundo"
                            >
                              {item.name}
                            </Link>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-cafe-suave">
                              <span>
                                {item.variantsCount}{" "}
                                {item.variantsCount === 1 ? "variação" : "variações"}
                              </span>
                              {item.isFeatured && (
                                <span className="text-oliva-profundo">· Destaque</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-cafe">{item.categoryName}</td>

                      <td className="px-4 py-3.5 font-medium text-cafe">
                        {renderPriceRange(item.minPriceCents, item.maxPriceCents)}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium ${
                            stockAlert
                              ? "border-terracota/40 bg-terracota/10 text-terracota"
                              : "border-areia bg-marfim text-cafe"
                          }`}
                        >
                          {stockAlert && <AlertTriangle size={13} />}
                          {item.totalStock} un.
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-cafe-suave">
                        {item.productionDays === 0
                          ? "Pronta entrega"
                          : formatBusinessDays(item.productionDays)}
                      </td>

                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleStatus(item)}
                          className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                            item.isActive
                              ? "border-oliva-profundo/30 bg-oliva-claro/25 text-oliva-profundo hover:bg-oliva-claro/40"
                              : "border-areia bg-marfim text-cafe-suave hover:border-cafe"
                          }`}
                        >
                          <Power size={12} />
                          {item.isActive ? "Ativo" : "Rascunho"}
                        </button>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {item.isActive && (
                            <a
                              href={`/produto/${item.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Ver na loja"
                              className="inline-flex h-8 w-8 items-center justify-center border border-areia bg-marfim text-cafe-suave hover:border-oliva-profundo hover:text-oliva-profundo"
                            >
                              <ArrowUpRight size={14} />
                            </a>
                          )}

                          <Link
                            href={`/admin/produtos/${item.id}`}
                            className="inline-flex h-8 items-center gap-1.5 border border-oliva-profundo bg-oliva-profundo px-3 text-xs font-medium text-marfim-claro hover:bg-cafe"
                          >
                            <Edit2 size={13} />
                            Editar
                          </Link>
                        </div>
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
