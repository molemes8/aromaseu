import "server-only";

import { formatBRL } from "@/lib/format";
import { createSupabaseAdminClient, logSupabaseAdminError } from "@/lib/supabase/admin";
import type { DiscountType } from "@/types/database";

export type CouponValidationResult =
  | {
      valid: true;
      couponId: string;
      couponCode: string;
      discountType: DiscountType;
      discountValue: number;
      discountCents: number;
      message: string;
    }
  | {
      valid: false;
      message: string;
      status?: number;
    };

export async function validateCoupon(
  rawCode: string,
  subtotalCents: number,
  route = "/api/coupons/validate",
): Promise<CouponValidationResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code || code.length > 64) {
    return { valid: false, message: "Informe um código de cupom válido." };
  }

  if (!Number.isInteger(subtotalCents) || subtotalCents <= 0) {
    return { valid: false, message: "Adicione itens à sacola antes de aplicar um cupom." };
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return {
      valid: false,
      status: 503,
      message: "Validação de cupons indisponível no momento.",
    };
  }

  const { data: coupon, error } = await supabase
    .from("coupons")
    .select("*")
    .eq("code", code)
    .maybeSingle();

  if (error) {
    logSupabaseAdminError(route, error, "coupons");
    return {
      valid: false,
      status: 500,
      message: "Não foi possível validar o cupom no momento.",
    };
  }

  if (!coupon || !coupon.is_active) {
    return { valid: false, message: "Cupom inválido ou inativo." };
  }

  const now = Date.now();
  if (coupon.starts_at && new Date(coupon.starts_at).getTime() > now) {
    return { valid: false, message: "Este cupom ainda não está vigente." };
  }

  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < now) {
    return { valid: false, message: "Este cupom expirou." };
  }

  if (coupon.max_uses !== null && coupon.uses_count >= coupon.max_uses) {
    return { valid: false, message: "Este cupom atingiu o limite máximo de usos." };
  }

  if (subtotalCents < coupon.min_order_cents) {
    return {
      valid: false,
      message: `Este cupom exige pedido mínimo de ${formatBRL(coupon.min_order_cents)} em produtos.`,
    };
  }

  const rawDiscount =
    coupon.discount_type === "percentage"
      ? Math.round((subtotalCents * coupon.discount_value) / 100)
      : coupon.discount_value;

  const discountCents = Math.max(0, Math.min(rawDiscount, subtotalCents));

  return {
    valid: true,
    couponId: coupon.id,
    couponCode: coupon.code,
    discountType: coupon.discount_type,
    discountValue: coupon.discount_value,
    discountCents,
    message:
      coupon.discount_type === "percentage"
        ? `Cupom ${coupon.code} aplicado (${coupon.discount_value}% de desconto).`
        : `Cupom ${coupon.code} aplicado (${formatBRL(discountCents)} de desconto).`,
  };
}
