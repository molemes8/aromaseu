import Image from "next/image";
import Link from "next/link";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { getCardImageUrl, shouldBypassOptimizer } from "@/lib/catalog-utils";
import { formatBRL } from "@/lib/format";
import type { CatalogProduct } from "@/lib/queries/catalog";

export function ProductCard({
  product,
  fragranceSlug,
  priority = false,
}: {
  product: CatalogProduct;
  /** Quando há filtro de fragrância ativo, o link abre o produto pré-selecionado. */
  fragranceSlug?: string;
  priority?: boolean;
}) {
  const href = fragranceSlug
    ? `/produto/${product.slug}?fragrancia=${encodeURIComponent(fragranceSlug)}`
    : `/produto/${product.slug}`;
  const imageUrl = getCardImageUrl(product);
  const hasPriceRange =
    product.minPriceCents !== null &&
    product.maxPriceCents !== null &&
    product.minPriceCents !== product.maxPriceCents;
  const soldOut = product.variants.length > 0 && !product.hasStock;
  const volumes = product.availableVolumes;

  return (
    <Link href={href} className="group block">
      <div className="relative">
        {imageUrl ? (
          <div className="relative aspect-[4/5] w-full overflow-hidden border border-areia/70 bg-marfim-claro">
            <Image
              src={imageUrl}
              alt={product.primaryImage?.alt_text || product.name}
              fill
              priority={priority}
              sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
              unoptimized={shouldBypassOptimizer(imageUrl)}
              className="object-cover transition-opacity group-hover:opacity-90"
            />
          </div>
        ) : (
          <ImagePlaceholder
            aspect="aspect-[4/5]"
            label={`${product.name} — fotografia em breve`}
            className="transition-opacity group-hover:opacity-80"
          />
        )}
        {soldOut && (
          <span className="absolute left-2 top-2 bg-marfim-claro/95 px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-cafe-suave">
            Esgotado
          </span>
        )}
      </div>
      <p className="mt-3 text-xs uppercase tracking-[0.14em] text-cafe-suave">{product.category.name}</p>
      <h2 className="mt-1 text-base font-medium leading-snug text-cafe">{product.name}</h2>
      {volumes.length > 0 && <p className="mt-1 text-sm text-cafe-suave">{volumes.join(" · ")}</p>}
      {product.minPriceCents !== null && (
        <p className="mt-1 text-sm font-medium text-cafe">
          {hasPriceRange
            ? `A partir de ${formatBRL(product.minPriceCents)}`
            : formatBRL(product.minPriceCents)}
        </p>
      )}
    </Link>
  );
}