import "server-only";

import { createSupabasePublicClient } from "@/lib/supabase/server";
import type {
  CategoryRow,
  FragranceRow,
  ProductImageRow,
  ProductRow,
  ProductVariantRow,
  PublicStoreSettingsRow,
} from "@/types/database";

export type CatalogCategorySummary = Pick<
  CategoryRow,
  "id" | "name" | "slug" | "description" | "display_order"
>;

export type CatalogFragranceSummary = Pick<
  FragranceRow,
  "id" | "name" | "slug" | "short_description" | "olfactory_notes" | "display_order" | "is_active"
>;

export type CatalogProductVariant = ProductVariantRow & {
  fragrance: CatalogFragranceSummary | null;
};

export interface CatalogProduct extends ProductRow {
  category: CatalogCategorySummary;
  variants: CatalogProductVariant[];
  images: ProductImageRow[];
  primaryImage: ProductImageRow | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  totalStock: number;
  hasStock: boolean;
  availableVolumes: string[];
}

export interface CatalogProductFilters {
  categoria?: string;
  fragrancia?: string;
  volume?: string;
  featuredOnly?: boolean;
  limit?: number;
}

interface RawCatalogProductRow extends ProductRow {
  category: CatalogCategorySummary | CatalogCategorySummary[] | null;
  variants:
    | Array<
        ProductVariantRow & {
          fragrance: CatalogFragranceSummary | CatalogFragranceSummary[] | null;
        }
      >
    | null;
  images: ProductImageRow[] | null;
}

const PRODUCT_BASE_COLUMNS = `
  id,
  category_id,
  name,
  slug,
  description,
  usage_instructions,
  care_instructions,
  production_days,
  is_active,
  is_featured,
  created_at,
  updated_at
`;

const CATEGORY_SUMMARY_COLUMNS = `
  id,
  name,
  slug,
  description,
  display_order
`;

const FRAGRANCE_SUMMARY_COLUMNS = `
  id,
  name,
  slug,
  short_description,
  olfactory_notes,
  display_order,
  is_active
`;

const VARIANT_COLUMNS = `
  id,
  product_id,
  fragrance_id,
  sku,
  volume_label,
  volume_ml,
  price_cents,
  compare_at_price_cents,
  stock_quantity,
  weight_grams,
  length_cm,
  width_cm,
  height_cm,
  image_url,
  is_active,
  created_at,
  updated_at
`;

const IMAGE_COLUMNS = `
  id,
  product_id,
  variant_id,
  url,
  alt_text,
  display_order,
  is_primary,
  created_at
`;

function cleanSlug(value?: string): string | undefined {
  const trimmed = value?.trim().toLowerCase();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function parseVolumeMl(value?: string): number | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{1,5})\s*ml$/i);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapRawCatalogProduct(row: RawCatalogProductRow): CatalogProduct | null {
  const category = unwrapSingle(row.category);
  if (!category) {
    return null;
  }

  const variants: CatalogProductVariant[] = (row.variants ?? [])
    .filter((variant) => variant.is_active)
    .map((variant) => ({
      ...variant,
      fragrance: unwrapSingle(variant.fragrance),
    }))
    .filter(
      (variant) =>
        variant.fragrance_id === null ||
        (variant.fragrance !== null && variant.fragrance.is_active),
    )
    .sort((a, b) => {
      if (a.price_cents !== b.price_cents) {
        return a.price_cents - b.price_cents;
      }
      const volA = a.volume_ml ?? Number.MAX_SAFE_INTEGER;
      const volB = b.volume_ml ?? Number.MAX_SAFE_INTEGER;
      if (volA !== volB) {
        return volA - volB;
      }
      return a.volume_label.localeCompare(b.volume_label, "pt-BR");
    });

  const images: ProductImageRow[] = [...(row.images ?? [])].sort((a, b) => {
    if (a.is_primary !== b.is_primary) {
      return a.is_primary ? -1 : 1;
    }
    return a.display_order - b.display_order;
  });

  const minPriceCents =
    variants.length > 0 ? Math.min(...variants.map((variant) => variant.price_cents)) : null;

  const maxPriceCents =
    variants.length > 0 ? Math.max(...variants.map((variant) => variant.price_cents)) : null;

  const totalStock = variants.reduce(
    (sum, variant) => sum + Math.max(0, variant.stock_quantity),
    0,
  );

  const hasStock = totalStock > 0;

  const volumeMap = new Map<string, number>();
  for (const variant of variants) {
    const label = variant.volume_label.trim();
    if (label && !volumeMap.has(label)) {
      volumeMap.set(label, variant.volume_ml ?? Number.MAX_SAFE_INTEGER);
    }
  }
  const availableVolumes = [...volumeMap.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "pt-BR", { numeric: true }))
    .map(([label]) => label);

  return {
    id: row.id,
    category_id: row.category_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    usage_instructions: row.usage_instructions,
    care_instructions: row.care_instructions,
    production_days: row.production_days,
    is_active: row.is_active,
    is_featured: row.is_featured,
    created_at: row.created_at,
    updated_at: row.updated_at,
    category,
    variants,
    images,
    primaryImage: images[0] ?? null,
    minPriceCents,
    maxPriceCents,
    totalStock,
    hasStock,
    availableVolumes,
  };
}

/**
 * Lista todas as categorias ativas ordenadas por display_order.
 * Retorna lista vazia se o Supabase ainda não estiver configurado.
 */
export async function getActiveCategories(): Promise<CategoryRow[]> {
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("is_active", true)
    .order("display_order", { ascending: true })
    .order("name", { ascending: true });

  if (error || !data) {
    return [];
  }

  return data;
}

/**
 * Lista todas as fragrâncias ativas ordenadas por display_order.
 * Retorna lista vazia se o Supabase ainda não estiver configurado.
 */
export async function getActiveFragrances(): Promise<FragranceRow[]> {
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("fragrances")
    .select("*")
    .eq("is_active", true)
    .order("display_order", { ascending: true })
    .order("name", { ascending: true });

  if (error || !data) {
    return [];
  }

  return data;
}

/**
 * Busca uma fragrância ativa pelo slug (usado na integração com o quiz externo).
 */
export async function getFragranceBySlug(slug: string): Promise<FragranceRow | null> {
  const normalizedSlug = cleanSlug(slug);
  if (!normalizedSlug) {
    return null;
  }

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("fragrances")
    .select("*")
    .eq("slug", normalizedSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data;
}

/**
 * Busca produtos ativos com categoria, variações ativas, fragrâncias e imagens,
 * suportando filtros combináveis por `categoria`, `fragrancia` e `volume`.
 */
export async function getCatalogProducts(
  filters: CatalogProductFilters = {},
): Promise<CatalogProduct[]> {
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return [];
  }

  const categorySlug = cleanSlug(filters.categoria);
  const fragranceSlug = cleanSlug(filters.fragrancia);
  const volumeRaw = filters.volume?.trim();
  const volumeMl = parseVolumeMl(volumeRaw);
  const hasVariantFilter = Boolean(fragranceSlug || volumeRaw);

  const variantRelation = hasVariantFilter ? "product_variants!inner" : "product_variants";
  const fragranceRelation = fragranceSlug ? "fragrances!inner" : "fragrances";

  const selectClause = `
    ${PRODUCT_BASE_COLUMNS},
    category:categories!inner(${CATEGORY_SUMMARY_COLUMNS}),
    variants:${variantRelation}(
      ${VARIANT_COLUMNS},
      fragrance:${fragranceRelation}(${FRAGRANCE_SUMMARY_COLUMNS})
    ),
    images:product_images(${IMAGE_COLUMNS})
  `;

  let query = supabase
    .from("products")
    .select(selectClause)
    .eq("is_active", true)
    .eq("category.is_active", true)
    .eq("variants.is_active", true);

  if (categorySlug) {
    query = query.eq("category.slug", categorySlug);
  }

  if (fragranceSlug) {
    query = query
      .eq("variants.fragrance.slug", fragranceSlug)
      .eq("variants.fragrance.is_active", true);
  }

  if (volumeMl !== null) {
    // volumeMl é um inteiro positivo validado, seguro para filtro composto no PostgREST
    query = query.or(
      `volume_ml.eq.${volumeMl},volume_label.ilike.${volumeMl} ml,volume_label.ilike.${volumeMl}ml`,
      { referencedTable: "variants" },
    );
  } else if (volumeRaw) {
    query = query.ilike("variants.volume_label", volumeRaw);
  }

  if (filters.featuredOnly) {
    query = query.eq("is_featured", true);
  }

  query = query
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false });

  if (typeof filters.limit === "number" && filters.limit > 0) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;

  if (error || !data) {
    return [];
  }

  const rows = data as unknown as RawCatalogProductRow[];
  return rows
    .map(mapRawCatalogProduct)
    .filter((product): product is CatalogProduct => product !== null);
}

/**
 * Busca um produto ativo completo pelo slug, incluindo variações ativas, fragrâncias e imagens.
 */
export async function getProductBySlug(slug: string): Promise<CatalogProduct | null> {
  const normalizedSlug = cleanSlug(slug);
  if (!normalizedSlug) {
    return null;
  }

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return null;
  }

  const selectClause = `
    ${PRODUCT_BASE_COLUMNS},
    category:categories!inner(${CATEGORY_SUMMARY_COLUMNS}),
    variants:product_variants(
      ${VARIANT_COLUMNS},
      fragrance:fragrances(${FRAGRANCE_SUMMARY_COLUMNS})
    ),
    images:product_images(${IMAGE_COLUMNS})
  `;

  const { data, error } = await supabase
    .from("products")
    .select(selectClause)
    .eq("slug", normalizedSlug)
    .eq("is_active", true)
    .eq("category.is_active", true)
    .eq("variants.is_active", true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return mapRawCatalogProduct(data as unknown as RawCatalogProductRow);
}

/**
 * Lê configurações públicas seguras da loja via view `public_store_settings`.
 */
export async function getPublicStoreSettings(): Promise<PublicStoreSettingsRow | null> {
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("public_store_settings")
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data;
}

/**
 * Volumes (rótulos) realmente disponíveis em variações ativas de produtos ativos,
 * ordenados por volume em ml. Usado nos filtros da vitrine.
 */
export async function getAvailableVolumes(): Promise<string[]> {
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("product_variants")
    .select(
      "volume_label, volume_ml, fragrance_id, fragrance:fragrances(is_active), product:products!inner(is_active, category:categories!inner(is_active))",
    )
    .eq("is_active", true)
    .eq("product.is_active", true)
    .eq("product.category.is_active", true);

  if (error || !data) {
    return [];
  }

  const seen = new Map<string, number>();
  for (const row of data as unknown as Array<{
    volume_label: string;
    volume_ml: number | null;
    fragrance_id: string | null;
    fragrance: { is_active: boolean } | Array<{ is_active: boolean }> | null;
  }>) {
    const fragrance = unwrapSingle(row.fragrance);
    if (row.fragrance_id !== null && (!fragrance || !fragrance.is_active)) {
      continue;
    }
    const label = row.volume_label?.trim();
    if (label && !seen.has(label)) {
      seen.set(label, row.volume_ml ?? Number.MAX_SAFE_INTEGER);
    }
  }

  return [...seen.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "pt-BR", { numeric: true }))
    .map(([label]) => label);
}