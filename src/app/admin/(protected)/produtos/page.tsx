import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { ProductsListClient, type AdminProductListItem } from "./ProductsListClient";

export const metadata: Metadata = {
  title: "Produtos",
};

interface RawProductRow {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  production_days: number;
  is_active: boolean;
  is_featured: boolean;
  category: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  variants: Array<{
    id: string;
    price_cents: number;
    stock_quantity: number;
    is_active: boolean;
    image_url: string | null;
  }> | null;
  images: Array<{
    id: string;
    url: string;
    is_primary: boolean;
    display_order: number;
  }> | null;
}

function unwrap<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function AdminProdutosPage() {
  await requireAdmin();
  const db = requireSupabaseAdminClient();

  const [productsRes, categoriesRes] = await Promise.all([
    db
      .from("products")
      .select(
        `
        id,
        category_id,
        name,
        slug,
        production_days,
        is_active,
        is_featured,
        category:categories(id, name),
        variants:product_variants(id, price_cents, stock_quantity, is_active, image_url),
        images:product_images(id, url, is_primary, display_order)
      `,
      )
      .order("created_at", { ascending: false }),
    db
      .from("categories")
      .select("id, name")
      .order("display_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  const rawProducts = (productsRes.data ?? []) as unknown as RawProductRow[];

  const products: AdminProductListItem[] = rawProducts.map((row) => {
    const category = unwrap(row.category);
    const variants = row.variants ?? [];
    const activeVariants = variants.filter((v) => v.is_active);
    const priceSource = activeVariants.length > 0 ? activeVariants : variants;

    const minPriceCents =
      priceSource.length > 0 ? Math.min(...priceSource.map((v) => v.price_cents)) : null;
    const maxPriceCents =
      priceSource.length > 0 ? Math.max(...priceSource.map((v) => v.price_cents)) : null;

    const totalStock = variants.reduce((acc, v) => acc + Math.max(0, v.stock_quantity), 0);
    const hasZeroStockVariant = activeVariants.some((v) => v.stock_quantity === 0);
    const hasLowStockVariant = activeVariants.some(
      (v) => v.stock_quantity > 0 && v.stock_quantity <= 3,
    );

    const sortedImages = [...(row.images ?? [])].sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return a.display_order - b.display_order;
    });

    const primaryImageUrl =
      sortedImages[0]?.url ?? variants.find((v) => v.image_url)?.image_url ?? null;

    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      categoryId: row.category_id,
      categoryName: category?.name ?? "Sem categoria",
      primaryImageUrl,
      minPriceCents,
      maxPriceCents,
      variantsCount: variants.length,
      activeVariantsCount: activeVariants.length,
      totalStock,
      hasLowStockVariant,
      hasZeroStockVariant,
      productionDays: row.production_days,
      isActive: row.is_active,
      isFeatured: row.is_featured,
    };
  });

  return <ProductsListClient products={products} categories={categoriesRes.data ?? []} />;
}
