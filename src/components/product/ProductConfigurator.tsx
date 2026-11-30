"use client";

import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import { isAllowedProductImage, uniqueVolumeLabels } from "@/lib/catalog-utils";
import { formatBRL, formatBusinessDays } from "@/lib/format";
import type { CatalogProduct, CatalogProductVariant } from "@/lib/queries/catalog";
import { ProductGallery, type GalleryImage } from "./ProductGallery";
import { ShippingEstimate } from "./ShippingEstimate";

interface FragranceOption {
  id: string | null;
  name: string;
}

const NO_FRAGRANCE = "__none__";
const keyOf = (id: string | null) => id ?? NO_FRAGRANCE;

/** Primeira variante com estoque; senão a primeira. */
function pickPreferred(list: CatalogProductVariant[]): CatalogProductVariant | undefined {
  return list.find((v) => v.stock_quantity > 0) ?? list[0];
}

export function ProductConfigurator({
  product,
  initialFragranceSlug,
}: {
  product: CatalogProduct;
  initialFragranceSlug: string | null;
}) {
  const { addItem, openCart } = useCart();
  const variants = product.variants;

  const fragranceOptions = useMemo<FragranceOption[]>(() => {
    const map = new Map<string, FragranceOption & { order: number }>();
    for (const v of variants) {
      const k = keyOf(v.fragrance_id);
      if (!map.has(k)) {
        map.set(k, {
          id: v.fragrance_id,
          name: v.fragrance?.name ?? "Sem fragrância",
          order: v.fragrance?.display_order ?? Number.MAX_SAFE_INTEGER,
        });
      }
    }
    return [...map.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "pt-BR"));
  }, [variants]);

  const hasFragrances = variants.some((v) => v.fragrance_id !== null);
  const volumeOptions = useMemo(() => uniqueVolumeLabels(variants), [variants]);

  const initialVariant = useMemo(() => {
    const bySlug = initialFragranceSlug
      ? variants.filter((v) => v.fragrance?.slug === initialFragranceSlug)
      : [];
    return pickPreferred(bySlug) ?? pickPreferred(variants);
  }, [variants, initialFragranceSlug]);

  const [fragranceId, setFragranceId] = useState<string | null>(initialVariant?.fragrance_id ?? null);
  const [volumeLabel, setVolumeLabel] = useState<string | null>(initialVariant?.volume_label ?? null);
  const [quantity, setQuantity] = useState(1);
  const [pickedImage, setPickedImage] = useState<string | null>(null);

  const variant = useMemo(
    () =>
      variants.find(
        (v) => (!hasFragrances || v.fragrance_id === fragranceId) && v.volume_label === volumeLabel,
      ) ?? null,
    [variants, hasFragrances, fragranceId, volumeLabel],
  );

  const volumesForFragrance = useMemo(
    () =>
      new Set(
        variants.filter((v) => !hasFragrances || v.fragrance_id === fragranceId).map((v) => v.volume_label),
      ),
    [variants, hasFragrances, fragranceId],
  );

  const stock = variant?.stock_quantity ?? 0;
  const soldOut = !variant || stock === 0;

  function selectFragrance(id: string | null) {
    const forFragrance = variants.filter((v) => v.fragrance_id === id);
    const keep = forFragrance.find((v) => v.volume_label === volumeLabel);
    const next = keep ?? pickPreferred(forFragrance);
    setFragranceId(id);
    setVolumeLabel(next?.volume_label ?? null);
    setQuantity(1);
    setPickedImage(null);
  }

  function selectVolume(label: string) {
    if (!volumesForFragrance.has(label)) return;
    setVolumeLabel(label);
    setQuantity(1);
    setPickedImage(null);
  }

  const gallery = useMemo<GalleryImage[]>(() => {
    const list: GalleryImage[] = [];
    const seen = new Set<string>();
    const push = (url: string | null | undefined, alt: string | null | undefined) => {
      if (isAllowedProductImage(url) && !seen.has(url)) {
        seen.add(url);
        list.push({ url, alt: alt || product.name });
      }
    };
    push(variant?.image_url, product.name);
    for (const img of product.images) push(img.url, img.alt_text);
    return list;
  }, [variant, product]);

  const activeImage =
    pickedImage && gallery.some((g) => g.url === pickedImage)
      ? pickedImage
      : ((isAllowedProductImage(variant?.image_url) ? variant?.image_url : null) ??
          product.images.find((i) => i.variant_id === variant?.id && isAllowedProductImage(i.url))
            ?.url ??
          gallery[0]?.url ??
          null);

  function handleAdd() {
    if (!variant || soldOut) return;
    addItem({
      variantId: variant.id,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      fragranceName: variant.fragrance?.name ?? null,
      volumeLabel: variant.volume_label,
      unitPriceCents: variant.price_cents,
      quantity,
      maxStock: stock,
      imageUrl: activeImage,
      productionDays: product.production_days,
    });
    openCart();
  }

  const hasDiscount =
    variant?.compare_at_price_cents != null && variant.compare_at_price_cents > variant.price_cents;
  const selectedFragrance = variant?.fragrance ?? null;

  const pill = (selected: boolean, disabled = false) =>
    `min-h-11 border px-4 text-sm transition-colors ${
      selected
        ? "border-oliva-profundo bg-oliva-profundo text-marfim-claro"
        : disabled
          ? "cursor-not-allowed border-areia/60 text-cafe-suave/50 line-through"
          : "border-areia text-cafe hover:border-oliva-profundo"
    }`;

  if (variants.length === 0) {
    return (
      <div className="mt-8 border border-areia bg-papel px-6 py-14 text-center">
        <p className="font-serif text-2xl text-cafe">{product.name}</p>
        <p className="mt-3 text-cafe-suave">Este produto não está disponível para compra no momento.</p>
      </div>
    );
  }

  return (
    <div className="mt-6 grid gap-8 md:mt-8 md:grid-cols-2 md:gap-12">
      <ProductGallery
        images={gallery}
        activeUrl={activeImage}
        productName={product.name}
        onSelect={setPickedImage}
      />

      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-oliva-profundo">{product.category.name}</p>
        <h1 className="mt-2 font-serif text-3xl leading-tight text-cafe md:text-4xl">{product.name}</h1>

        {variant ? (
          <div className="mt-4 flex items-baseline gap-3 font-sans">
            <span className="text-2xl font-medium text-cafe">{formatBRL(variant.price_cents)}</span>
            {hasDiscount && (
              <span className="text-base text-cafe-suave line-through">
                {formatBRL(variant.compare_at_price_cents!)}
              </span>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-cafe-suave">Combinação indisponível.</p>
        )}

        <p
          role="status"
          className={`mt-2 text-sm ${soldOut ? "text-terracota" : "text-oliva-profundo"}`}
        >
          {soldOut
            ? "Indisponível no momento"
            : stock <= 3
              ? stock === 1
                ? "Última unidade"
                : `Últimas ${stock} unidades`
              : "Disponível"}
        </p>

        {product.description && (
          <p className="mt-6 whitespace-pre-line text-base leading-relaxed text-cafe-suave">
            {product.description}
          </p>
        )}

        {hasFragrances && (
          <fieldset className="mt-6">
            <legend className="text-sm font-medium text-cafe">
              Fragrância
              {selectedFragrance && <span className="font-normal text-cafe-suave"> · {selectedFragrance.name}</span>}
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {fragranceOptions.map((f) => (
                <button
                  key={keyOf(f.id)}
                  type="button"
                  aria-pressed={f.id === fragranceId}
                  onClick={() => selectFragrance(f.id)}
                  className={pill(f.id === fragranceId)}
                >
                  {f.name}
                </button>
              ))}
            </div>
            {(selectedFragrance?.short_description || selectedFragrance?.olfactory_notes) && (
              <div className="mt-3 text-sm text-cafe-suave">
                {selectedFragrance.short_description && <p>{selectedFragrance.short_description}</p>}
                {selectedFragrance.olfactory_notes && (
                  <p className="mt-1">Notas olfativas: {selectedFragrance.olfactory_notes}</p>
                )}
              </div>
            )}
          </fieldset>
        )}

        {volumeOptions.length > 0 && (
          <fieldset className="mt-6">
            <legend className="text-sm font-medium text-cafe">Tamanho / Volume</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {volumeOptions.map((label) => {
                const exists = volumesForFragrance.has(label);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={label === volumeLabel}
                    aria-disabled={!exists}
                    disabled={!exists}
                    title={exists ? undefined : "Indisponível nesta fragrância"}
                    onClick={() => selectVolume(label)}
                    className={pill(label === volumeLabel, !exists)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <div className="mt-6 flex items-center gap-4">
          <span className="text-sm font-medium text-cafe">Quantidade</span>
          <div className="flex items-center border border-areia">
            <button
              type="button"
              aria-label="Diminuir quantidade"
              disabled={quantity <= 1 || soldOut}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="flex h-11 w-11 items-center justify-center text-cafe disabled:opacity-40"
            >
              <Minus size={16} />
            </button>
            <span className="w-10 text-center tabular-nums" aria-live="polite">
              {soldOut ? 0 : Math.min(quantity, stock)}
            </span>
            <button
              type="button"
              aria-label="Aumentar quantidade"
              disabled={soldOut || quantity >= stock}
              onClick={() => setQuantity((q) => Math.min(stock, q + 1))}
              className="flex h-11 w-11 items-center justify-center text-cafe disabled:opacity-40"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={soldOut}
          className="mt-6 min-h-12 w-full border border-oliva-profundo bg-oliva-profundo px-7 text-sm font-medium tracking-wide text-marfim-claro transition-colors hover:bg-cafe disabled:cursor-not-allowed disabled:border-areia disabled:bg-areia/60 disabled:text-cafe-suave md:w-auto md:min-w-72"
        >
          {soldOut ? "Indisponível no momento" : "Adicionar à sacola"}
        </button>

        {product.production_days > 0 && (
          <p className="mt-4 text-sm text-cafe-suave">
            Prazo de produção artesanal: {formatBusinessDays(product.production_days)}
          </p>
        )}

        <div className="mt-6">
          <ShippingEstimate variantId={variant?.id ?? null} quantity={soldOut ? 1 : quantity} />
        </div>

        <div className="mt-8 divide-y divide-areia border-y border-areia">
          {product.usage_instructions?.trim() && (
            <Accordion title="Modo de uso">{product.usage_instructions}</Accordion>
          )}
          {product.care_instructions?.trim() && (
            <Accordion title="Cuidados">{product.care_instructions}</Accordion>
          )}
          <Accordion title="Conteúdo líquido" defaultOpen>
            {variant ? variant.volume_label : "Selecione um tamanho para ver o conteúdo líquido."}
          </Accordion>
        </div>
      </div>
    </div>
  );
}

function Accordion({
  title,
  children,
  defaultOpen = false,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="group py-1">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-sm font-medium text-cafe [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="text-lg leading-none text-cafe-suave transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="whitespace-pre-line pb-4 text-sm leading-relaxed text-cafe-suave">{children}</div>
    </details>
  );
}