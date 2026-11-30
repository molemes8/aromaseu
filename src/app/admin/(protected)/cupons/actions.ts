"use server";

import { revalidateCouponsPaths } from "@/lib/admin/revalidate";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { parseBRLToCents } from "@/lib/format";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";
import type { DiscountType } from "@/types/database";

export interface CouponActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export interface SaveCouponInput {
  id?: string;
  code: string;
  discountType: DiscountType;
  discountValueInput: string;
  minOrderInput: string;
  maxUsesInput: string;
  startsAtInput: string;
  expiresAtInput: string;
  isActive: boolean;
}

function handleActionError(err: unknown, fallback: string): CouponActionResult {
  if (err instanceof AdminAuthError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: fallback };
}

/**
 * Converte valor de `datetime-local` (`YYYY-MM-DDTHH:mm`) assumindo horário de Brasília (`-03:00`)
 * para ISO UTC seguro, ou retorna `null` se vazio.
 */
function parseDateTimeLocalBR(raw: string): string | null | "invalid" {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasZone = /[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed);
  const candidate = hasZone
    ? trimmed
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)
      ? `${trimmed}:00-03:00`
      : `${trimmed}-03:00`;

  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime())) {
    return "invalid";
  }
  return parsed.toISOString();
}

export async function saveCouponAction(input: SaveCouponInput): Promise<CouponActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (input.id && !isValidUUID(input.id)) {
      return { ok: false, error: "Identificador de cupom inválido." };
    }

    const code = input.code.replace(/\s+/g, "").toUpperCase();
    if (code.length < 2 || code.length > 40) {
      return {
        ok: false,
        error: "Informe um código de cupom válido (entre 2 e 40 caracteres, sem espaços).",
      };
    }

    if (!/^[A-Z0-9_-]+$/.test(code)) {
      return {
        ok: false,
        error: "Use apenas letras sem acento, números, hífen (-) ou sublinhado (_) no código.",
      };
    }

    const discountType: DiscountType =
      input.discountType === "fixed_cents" ? "fixed_cents" : "percentage";

    let discountValue = 0;
    if (discountType === "percentage") {
      const cleanedPct = input.discountValueInput.trim();
      if (!/^\d+$/.test(cleanedPct)) {
        return {
          ok: false,
          error: "Para desconto percentual, informe um número inteiro entre 1 e 100.",
        };
      }
      const pct = Number.parseInt(cleanedPct, 10);
      if (pct < 1 || pct > 100) {
        return {
          ok: false,
          error: "O percentual de desconto deve ficar entre 1% e 100%.",
        };
      }
      discountValue = pct;
    } else {
      const cents = parseBRLToCents(input.discountValueInput);
      if (cents === null || cents <= 0) {
        return {
          ok: false,
          error: "Informe um valor fixo de desconto maior que R$ 0,00 (ex.: 15,00).",
        };
      }
      discountValue = cents;
    }

    let minOrderCents = 0;
    if (input.minOrderInput.trim()) {
      const parsedMin = parseBRLToCents(input.minOrderInput);
      if (parsedMin === null) {
        return {
          ok: false,
          error: "Informe um valor válido para o pedido mínimo em reais (ex.: 150,00 ou 0,00).",
        };
      }
      minOrderCents = parsedMin;
    }

    let maxUses: number | null = null;
    if (input.maxUsesInput.trim()) {
      const cleanedMax = input.maxUsesInput.trim();
      if (!/^\d+$/.test(cleanedMax)) {
        return {
          ok: false,
          error: "O limite máximo de usos deve ser um número inteiro positivo (ou deixe vazio para ilimitado).",
        };
      }
      const parsedMax = Number.parseInt(cleanedMax, 10);
      if (!Number.isSafeInteger(parsedMax) || parsedMax < 1) {
        return {
          ok: false,
          error: "O limite máximo de usos deve ser pelo menos 1.",
        };
      }
      maxUses = parsedMax;
    }

    const startsAt = parseDateTimeLocalBR(input.startsAtInput);
    if (startsAt === "invalid") {
      return { ok: false, error: "Data/hora inicial inválida." };
    }

    const expiresAt = parseDateTimeLocalBR(input.expiresAtInput);
    if (expiresAt === "invalid") {
      return { ok: false, error: "Data/hora de expiração inválida." };
    }

    if (startsAt && expiresAt && new Date(expiresAt).getTime() <= new Date(startsAt).getTime()) {
      return {
        ok: false,
        error: "A data de expiração deve ser posterior à data de início.",
      };
    }

    const payload = {
      code,
      discount_type: discountType,
      discount_value: discountValue,
      min_order_cents: minOrderCents,
      max_uses: maxUses,
      starts_at: startsAt,
      expires_at: expiresAt,
      is_active: Boolean(input.isActive),
    };

    if (input.id) {
      const { error } = await db.from("coupons").update(payload).eq("id", input.id);

      if (error) {
        if (error.code === "23505") {
          return {
            ok: false,
            error: `Já existe outro cupom com o código "${code}".`,
          };
        }
        return { ok: false, error: "Não foi possível atualizar o cupom." };
      }

      revalidateCouponsPaths();
      return { ok: true, message: `Cupom "${code}" atualizado com sucesso.` };
    }

    const { error } = await db.from("coupons").insert(payload);

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          error: `Já existe um cupom cadastrado com o código "${code}".`,
        };
      }
      return { ok: false, error: "Não foi possível criar o cupom." };
    }

    revalidateCouponsPaths();
    return { ok: true, message: `Cupom "${code}" criado com sucesso.` };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao salvar o cupom.");
  }
}

export async function toggleCouponActiveAction(
  id: string,
  nextIsActive: boolean,
): Promise<CouponActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!isValidUUID(id)) {
      return { ok: false, error: "Cupom inválido." };
    }

    const { error } = await db
      .from("coupons")
      .update({ is_active: Boolean(nextIsActive) })
      .eq("id", id);

    if (error) {
      return { ok: false, error: "Não foi possível alterar o status do cupom." };
    }

    revalidateCouponsPaths();
    return {
      ok: true,
      message: nextIsActive ? "Cupom ativado com sucesso." : "Cupom pausado/desativado.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao atualizar o status do cupom.");
  }
}

export async function deleteCouponAction(id: string): Promise<CouponActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!isValidUUID(id)) {
      return { ok: false, error: "Cupom inválido." };
    }

    const { data: coupon, error: couponErr } = await db
      .from("coupons")
      .select("id, code, uses_count")
      .eq("id", id)
      .maybeSingle();

    if (couponErr || !coupon) {
      return { ok: false, error: "Cupom não encontrado." };
    }

    if (coupon.uses_count > 0) {
      return {
        ok: false,
        error: `O cupom "${coupon.code}" já possui ${coupon.uses_count} ${
          coupon.uses_count === 1 ? "uso registrado" : "usos registrados"
        } e não pode ser excluído. Desative-o para encerrar a promoção preservando o histórico de pedidos.`,
      };
    }

    const [byIdRes, byCodeRes] = await Promise.all([
      db.from("orders").select("id", { count: "exact", head: true }).eq("coupon_id", coupon.id),
      db.from("orders").select("id", { count: "exact", head: true }).eq("coupon_code", coupon.code),
    ]);

    const referencedOrders = Math.max(byIdRes.count ?? 0, byCodeRes.count ?? 0);
    if (referencedOrders > 0) {
      return {
        ok: false,
        error: `O cupom "${coupon.code}" está vinculado a ${referencedOrders} ${
          referencedOrders === 1 ? "pedido" : "pedidos"
        } e não pode ser excluído. Sugerimos desativá-lo para preservar o histórico financeiro.`,
      };
    }

    const { error: deleteErr } = await db.from("coupons").delete().eq("id", coupon.id);

    if (deleteErr) {
      return { ok: false, error: "Não foi possível excluir o cupom." };
    }

    revalidateCouponsPaths();
    return { ok: true, message: `Cupom "${coupon.code}" excluído com sucesso.` };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao excluir o cupom.");
  }
}
