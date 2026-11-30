import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { FragrancesManager, type AdminFragranceItem } from "./FragrancesManager";

export const metadata: Metadata = {
  title: "Fragrâncias",
};

export default async function AdminFragranciasPage() {
  await requireAdmin();
  const db = requireSupabaseAdminClient();

  const [fragrancesRes, variantsRes] = await Promise.all([
    db
      .from("fragrances")
      .select("id, name, slug, short_description, olfactory_notes, display_order, is_active")
      .order("display_order", { ascending: true })
      .order("name", { ascending: true }),
    db.from("product_variants").select("fragrance_id").not("fragrance_id", "is", null),
  ]);

  const countByFragrance = new Map<string, number>();
  for (const row of variantsRes.data ?? []) {
    if (row.fragrance_id) {
      countByFragrance.set(row.fragrance_id, (countByFragrance.get(row.fragrance_id) ?? 0) + 1);
    }
  }

  const fragrances: AdminFragranceItem[] = (fragrancesRes.data ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    slug: f.slug,
    short_description: f.short_description,
    olfactory_notes: f.olfactory_notes,
    display_order: f.display_order,
    is_active: f.is_active,
    variantsCount: countByFragrance.get(f.id) ?? 0,
  }));

  return <FragrancesManager fragrances={fragrances} />;
}
