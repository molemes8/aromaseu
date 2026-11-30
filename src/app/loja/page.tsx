import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProductCard } from "@/components/shop/ProductCard";
import { ShopEmptyState } from "@/components/shop/ShopEmptyState";
import { ShopFilters } from "@/components/shop/ShopFilters";
import { PageHeading } from "@/components/ui/PageHeading";
import { sanitizeSlug } from "@/lib/format";
import {
  getActiveCategories,
  getActiveFragrances,
  getAvailableVolumes,
  getCatalogProducts,
  getFragranceBySlug,
} from "@/lib/queries/catalog";

export const metadata: Metadata = {
  title: "Loja",
  description: "Difusor de varetas, home spray, água de lençóis e aromatizador para carro.",
  alternates: { canonical: "/loja" },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function sanitizeVolumeParam(value: string | undefined): string | undefined {
  const cleaned = value?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 40);
  return cleaned && cleaned.length > 0 ? cleaned : undefined;
}

export default async function LojaPage({ searchParams }: Props) {
  const raw = await searchParams;
  const categoria = sanitizeSlug(first(raw.categoria)) || undefined;
  const fragrancia = sanitizeSlug(first(raw.fragrancia)) || undefined;
  const volume = sanitizeVolumeParam(first(raw.volume));
  const fromQuiz = first(raw.origem) === "quiz" && Boolean(fragrancia);

  const [categories, fragrances, volumes, products, quizFragrance] = await Promise.all([
    getActiveCategories(),
    getActiveFragrances(),
    getAvailableVolumes(),
    getCatalogProducts({ categoria, fragrancia, volume }),
    fragrancia ? getFragranceBySlug(fragrancia) : Promise.resolve(null),
  ]);

  const visibleProducts = products.filter((p) => p.variants.length > 0);
  const hasFilters = Boolean(categoria || fragrancia || volume);
  const activeCategory = categories.find((c) => c.slug === categoria);
  const cardFragrance = quizFragrance ? quizFragrance.slug : undefined;

  const showQuizBanner = fromQuiz && quizFragrance && visibleProducts.length > 0;
  const quizUnavailable = fromQuiz && (!quizFragrance || visibleProducts.length === 0);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8 md:py-14">
      {showQuizBanner && (
        <aside
          aria-live="polite"
          className="mb-8 flex flex-col gap-2 border border-areia bg-papel px-5 py-4 text-sm text-cafe sm:flex-row sm:items-center sm:justify-between"
        >
          <p>
            Recomendação do quiz: <strong className="font-semibold">{quizFragrance.name}</strong>.
          </p>
          <Link
            href="/loja"
            className="font-medium text-oliva-profundo underline underline-offset-4 transition-colors hover:text-cafe"
          >
            Ver todos os produtos
          </Link>
        </aside>
      )}

      <PageHeading eyebrow="Loja" title={activeCategory ? activeCategory.name : "Todos os produtos"}>
        {activeCategory?.description && <p>{activeCategory.description}</p>}
      </PageHeading>

      <Suspense fallback={<div className="mb-8 h-24 border-y border-areia" aria-hidden="true" />}>
        <ShopFilters
          categories={categories.map((c) => ({ value: c.slug, label: c.name }))}
          fragrances={fragrances.map((f) => ({ value: f.slug, label: f.name }))}
          volumes={volumes.map((v) => ({ value: v, label: v }))}
        />
      </Suspense>

      {visibleProducts.length > 0 ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
          {visibleProducts.map((p, i) => (
            <li key={p.id}>
              <ProductCard product={p} fragranceSlug={cardFragrance} priority={i < 4} />
            </li>
          ))}
        </ul>
      ) : quizUnavailable ? (
        <ShopEmptyState
          filtered
          title="Ainda não temos itens nessa fragrância"
          message={
            quizFragrance
              ? `No momento não há produtos disponíveis na fragrância ${quizFragrance.name}. Explore o restante do catálogo enquanto preparamos novidades.`
              : "No momento não há produtos disponíveis nessa fragrância. Explore o restante do catálogo enquanto preparamos novidades."
          }
        />
      ) : hasFilters ? (
        <ShopEmptyState
          filtered
          title="Nenhum produto encontrado"
          message="Nenhum item combina com os filtros escolhidos. Limpe os filtros para ver o catálogo completo ou descubra sua fragrância no quiz."
        />
      ) : (
        <ShopEmptyState
          filtered={false}
          title="Nossa vitrine está sendo preparada"
          message="Em breve você encontrará aqui os aromatizadores artesanais da Aroma Seu. Que tal descobrir sua fragrância ideal no quiz?"
        />
      )}
    </div>
  );
}