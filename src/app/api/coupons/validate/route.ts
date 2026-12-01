import { NextResponse } from "next/server";
import { validateCoupon } from "@/lib/coupons/validator";
import { createSupabaseAdminClient, logSupabaseAdminError } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";
import type { ShippingItemInput } from "@/types/shipping";

interface VariantPriceRow {
  id: string;
  price_cents: number;
  is_active: boolean;
  product:
    | { is_active: boolean; category: { is_active: boolean } | Array<{ is_active: boolean }> | null }
    | Array<{
        is_active: boolean;
        category: { is_active: boolean } | Array<{ is_active: boolean }> | null;
      }>
    | null;
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ valid: false, message: "Requisição inválida." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ valid: false, message: "Dados inválidos." }, { status: 400 });
  }

  const { code, items } = body as { code?: unknown; items?: unknown };
  if (typeof code !== "string" || !Array.isArray(items) || items.length === 0 || items.length > 50) {
    return NextResponse.json(
      { valid: false, message: "Informe o código do cupom e os itens da sacola." },
      { status: 400 },
    );
  }

  const aggregated = new Map<string, number>();
  for (const rawItem of items as ShippingItemInput[]) {
    if (
      !rawItem ||
      typeof rawItem.variantId !== "string" ||
      rawItem.variantId.trim().length === 0 ||
      typeof rawItem.quantity !== "number" ||
      !Number.isInteger(rawItem.quantity) ||
      rawItem.quantity < 1 ||
      rawItem.quantity > 999
    ) {
      return NextResponse.json(
        { valid: false, message: "Itens da sacola inválidos." },
        { status: 400 },
      );
    }
    const id = rawItem.variantId.trim();
    if (!isValidUUID(id)) {
      return NextResponse.json(
        { valid: false, message: "Itens da sacola inválidos." },
        { status: 400 },
      );
    }
    aggregated.set(id, (aggregated.get(id) ?? 0) + rawItem.quantity);
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { valid: false, message: "Validação de cupons indisponível no momento." },
      { status: 503 },
    );
  }

  const variantIds = [...aggregated.keys()];
  const { data, error } = await supabase
    .from("product_variants")
    .select(
      "id, price_cents, is_active, product:products!inner(is_active, category:categories!inner(is_active))",
    )
    .in("id", variantIds)
    .eq("is_active", true);

  if (error) {
    logSupabaseAdminError("/api/coupons/validate", error, "product_variants");
    return NextResponse.json(
      { valid: false, message: "Não foi possível consultar os itens da sacola." },
      { status: 500 },
    );
  }

  const priceByVariant = new Map<string, number>();
  for (const row of (data ?? []) as unknown as VariantPriceRow[]) {
    const product = unwrapSingle(row.product);
    const category = unwrapSingle(product?.category);
    if (row.is_active && product?.is_active && category?.is_active) {
      priceByVariant.set(row.id, row.price_cents);
    }
  }

  let subtotalCents = 0;
  for (const [variantId, quantity] of aggregated.entries()) {
    const unitPrice = priceByVariant.get(variantId);
    if (unitPrice === undefined) {
      return NextResponse.json(
        { valid: false, message: "Um ou mais itens da sacola não estão mais disponíveis." },
        { status: 409 },
      );
    }
    subtotalCents += unitPrice * quantity;
  }

  const result = await validateCoupon(code, subtotalCents);
  if (!result.valid) {
    return NextResponse.json(
      { valid: false, message: result.message },
      { status: result.status ?? 200 },
    );
  }

  return NextResponse.json({
    valid: true,
    couponCode: result.couponCode,
    discountCents: result.discountCents,
    message: result.message,
  });
}
