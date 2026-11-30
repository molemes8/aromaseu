import { NextResponse } from "next/server";
import { buildCsvDocument, formatDecimalBR, getTodayIsoDateBR, type CsvPrimitive } from "@/lib/admin/csv";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { centsToInputValue } from "@/lib/format";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";

interface ExportProductRow {
  id: string;
  name: string;
  slug: string;
  production_days: number;
  is_active: boolean;
  category: { name: string } | Array<{ name: string }> | null;
  variants: Array<{
    id: string;
    sku: string;
    volume_label: string;
    price_cents: number;
    compare_at_price_cents: number | null;
    stock_quantity: number;
    weight_grams: number;
    length_cm: number;
    width_cm: number;
    height_cm: number;
    is_active: boolean;
    fragrance: { name: string } | Array<{ name: string }> | null;
  }> | null;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

const PRODUCT_CSV_HEADERS = [
  "Produto",
  "Slug",
  "Categoria",
  "Status Produto",
  "Prazo Produção (dias)",
  "SKU",
  "Fragrância",
  "Volume",
  "Preço (R$)",
  "Preço Anterior (R$)",
  "Estoque",
  "Peso (g)",
  "Comprimento (cm)",
  "Largura (cm)",
  "Altura (cm)",
  "Status Variante",
] as const;

export async function GET() {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    const { data, error } = await db
      .from("products")
      .select(
        `
        id,
        name,
        slug,
        production_days,
        is_active,
        category:categories(name),
        variants:product_variants(
          id,
          sku,
          volume_label,
          price_cents,
          compare_at_price_cents,
          stock_quantity,
          weight_grams,
          length_cm,
          width_cm,
          height_cm,
          is_active,
          fragrance:fragrances(name)
        )
      `,
      )
      .order("name", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: "Não foi possível consultar o catálogo para exportação." },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }

    const products = (data ?? []) as unknown as ExportProductRow[];
    const rows: CsvPrimitive[][] = [];

    for (const product of products) {
      const categoryName = unwrap(product.category)?.name ?? "";
      const productStatus = product.is_active ? "Ativo" : "Inativo";
      const variants = [...(product.variants ?? [])].sort((a, b) =>
        a.sku.localeCompare(b.sku, "pt-BR"),
      );

      if (variants.length === 0) {
        rows.push([
          product.name,
          product.slug,
          categoryName,
          productStatus,
          product.production_days,
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
        ]);
        continue;
      }

      for (const variant of variants) {
        const fragranceName = unwrap(variant.fragrance)?.name ?? "";
        rows.push([
          product.name,
          product.slug,
          categoryName,
          productStatus,
          product.production_days,
          variant.sku,
          fragranceName,
          variant.volume_label,
          centsToInputValue(variant.price_cents),
          variant.compare_at_price_cents !== null
            ? centsToInputValue(variant.compare_at_price_cents)
            : "",
          variant.stock_quantity,
          variant.weight_grams,
          formatDecimalBR(variant.length_cm),
          formatDecimalBR(variant.width_cm),
          formatDecimalBR(variant.height_cm),
          variant.is_active ? "Ativa" : "Inativa",
        ]);
      }
    }

    const csv = buildCsvDocument(PRODUCT_CSV_HEADERS, rows);
    const filename = `aroma-seu-produtos-${getTodayIsoDateBR()}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Erro inesperado ao exportar produtos." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
