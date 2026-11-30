import type { CatalogProduct, CatalogProductVariant } from "@/lib/queries/catalog";

/** Helpers puros (sem server-only) para exibição de produtos. */

export function isSupabasePublicImage(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      u.hostname.endsWith(".supabase.co") &&
      u.pathname.startsWith("/storage/v1/object/public/")
    );
  } catch {
    return false;
  }
}

export function isDemoPublicImage(url: string): boolean {
  return url.startsWith("/demo/") && !url.includes("..") && !url.includes("//");
}

/** Aceita imagens hospedadas no Storage público do Supabase ou ativos locais em `/demo/`. */
export function isAllowedProductImage(url: string | null | undefined): url is string {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return isSupabasePublicImage(trimmed) || isDemoPublicImage(trimmed);
}

/** Imagens fora do Storage do Supabase não passam pelo otimizador (evita erro de remotePatterns). */
export function shouldBypassOptimizer(url: string): boolean {
  return !isSupabasePublicImage(url);
}

export function uniqueVolumeLabels(variants: CatalogProductVariant[]): string[] {
  const map = new Map<string, number>();
  for (const v of variants) {
    if (!map.has(v.volume_label)) map.set(v.volume_label, v.volume_ml ?? Number.MAX_SAFE_INTEGER);
  }
  return [...map.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "pt-BR", { numeric: true }))
    .map(([label]) => label);
}

export interface ProductPriceSummary {
  minCents: number;
  maxCents: number;
  isRange: boolean;
}

export function summarizePrice(variants: CatalogProductVariant[]): ProductPriceSummary | null {
  if (variants.length === 0) return null;
  const prices = variants.map((v) => v.price_cents);
  const minCents = Math.min(...prices);
  const maxCents = Math.max(...prices);
  return { minCents, maxCents, isRange: minCents !== maxCents };
}

export function isSoldOut(variants: CatalogProductVariant[]): boolean {
  return variants.length > 0 && variants.every((v) => v.stock_quantity === 0);
}

export function getCardImageUrl(product: CatalogProduct): string | null {
  const candidates = [
    product.primaryImage?.url,
    product.images[0]?.url,
    product.variants.find((v) => isAllowedProductImage(v.image_url))?.image_url,
  ];
  return candidates.find((url) => isAllowedProductImage(url)) ?? null;
}
