import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { ProductEditorShell } from "@/components/admin/products/ProductEditorShell";
import { requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: "Editar Produto",
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminEditarProdutoPage({ params, searchParams }: PageProps) {
  await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const db = requireSupabaseAdminClient();

  const [productRes, categoriesRes, fragrancesRes, imagesRes, variantsRes] = await Promise.all([
    db.from("products").select("*").eq("id", id).maybeSingle(),
    db
      .from("categories")
      .select("id, name, is_active")
      .order("display_order", { ascending: true })
      .order("name", { ascending: true }),
    db
      .from("fragrances")
      .select("id, name, slug, is_active")
      .order("display_order", { ascending: true })
      .order("name", { ascending: true }),
    db
      .from("product_images")
      .select("*")
      .eq("product_id", id)
      .order("is_primary", { ascending: false })
      .order("display_order", { ascending: true }),
    db
      .from("product_variants")
      .select("*")
      .eq("product_id", id)
      .order("volume_ml", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (!productRes.data) {
    notFound();
  }

  const product = productRes.data;
  const criadoParam = Array.isArray(query.criado) ? query.criado[0] : query.criado;
  const justCreated = criadoParam === "1";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/admin/produtos"
            className="inline-flex items-center gap-1.5 text-sm text-oliva-profundo hover:text-cafe"
          >
            <ArrowLeft size={15} />
            Voltar para Produtos
          </Link>
          <h1 className="mt-2 font-serif text-2xl text-cafe sm:text-3xl">{product.name}</h1>
          <p className="mt-0.5 font-mono text-xs text-cafe-suave">/produto/{product.slug}</p>
        </div>

        {product.is_active && (
          <a
            href={`/produto/${product.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center justify-center gap-1.5 border border-areia bg-marfim-claro px-4 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo sm:text-sm"
          >
            <span>Ver página na loja</span>
            <ArrowUpRight size={15} />
          </a>
        )}
      </div>

      <ProductEditorShell
        product={product}
        categories={categoriesRes.data ?? []}
        fragrances={fragrancesRes.data ?? []}
        initialImages={imagesRes.data ?? []}
        initialVariants={variantsRes.data ?? []}
        justCreated={justCreated}
      />
    </div>
  );
}
