import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { CategoriesManager, type AdminCategoryItem } from "./CategoriesManager";

export const metadata: Metadata = {
  title: "Categorias",
};

export default async function AdminCategoriasPage() {
  await requireAdmin();
  const db = requireSupabaseAdminClient();

  const [categoriesRes, productsRes] = await Promise.all([
    db
      .from("categories")
      .select("id, name, slug, description, display_order, is_active")
      .order("display_order", { ascending: true })
      .order("name", { ascending: true }),
    db.from("products").select("category_id"),
  ]);

  const countByCategory = new Map<string, number>();
  for (const row of productsRes.data ?? []) {
    countByCategory.set(row.category_id, (countByCategory.get(row.category_id) ?? 0) + 1);
  }

  const categories: AdminCategoryItem[] = (categoriesRes.data ?? []).map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description,
    display_order: cat.display_order,
    is_active: cat.is_active,
    productsCount: countByCategory.get(cat.id) ?? 0,
  }));

  return <CategoriesManager categories={categories} />;
}
