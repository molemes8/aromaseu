"use server";

import { revalidateStoreAndShippingPaths } from "@/lib/admin/revalidate";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { parseBRLToCents } from "@/lib/format";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import { isValidUUID, onlyDigits } from "@/lib/validation/checkout";
import type { ShippingRuleType, TablesInsert } from "@/types/database";

export interface ShippingActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export type DeliveryModeFlag =
  | "pickup_enabled"
  | "local_delivery_enabled"
  | "carrier_correios_enabled"
  | "carrier_melhor_envio_enabled";

const ALLOWED_FLAGS = new Set<DeliveryModeFlag>([
  "pickup_enabled",
  "local_delivery_enabled",
  "carrier_correios_enabled",
  "carrier_melhor_envio_enabled",
]);

const FLAG_LABELS: Record<DeliveryModeFlag, string> = {
  pickup_enabled: "Retirada local",
  local_delivery_enabled: "Entrega local",
  carrier_correios_enabled: "Correios",
  carrier_melhor_envio_enabled: "Melhor Envio",
};

const VALID_RULE_TYPES = new Set<ShippingRuleType>([
  "local_delivery",
  "pickup",
  "fixed_region",
]);

function handleActionError(err: unknown, fallback: string): ShippingActionResult {
  if (err instanceof AdminAuthError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: fallback };
}

export async function toggleStoreDeliveryModeAction(
  field: DeliveryModeFlag,
  enabled: boolean,
): Promise<ShippingActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!ALLOWED_FLAGS.has(field)) {
      return { ok: false, error: "Modalidade inválida." };
    }

    const flagValue = Boolean(enabled);
    let payload: TablesInsert<"store_settings">;
    switch (field) {
      case "pickup_enabled":
        payload = { id: 1, pickup_enabled: flagValue };
        break;
      case "local_delivery_enabled":
        payload = { id: 1, local_delivery_enabled: flagValue };
        break;
      case "carrier_correios_enabled":
        payload = { id: 1, carrier_correios_enabled: flagValue };
        break;
      case "carrier_melhor_envio_enabled":
        payload = { id: 1, carrier_melhor_envio_enabled: flagValue };
        break;
    }

    const { error } = await db.from("store_settings").upsert(payload, { onConflict: "id" });

    if (error) {
      return { ok: false, error: "Não foi possível salvar a modalidade na loja." };
    }

    revalidateStoreAndShippingPaths();

    const label = FLAG_LABELS[field];
    return {
      ok: true,
      message: enabled
        ? `Modalidade "${label}" habilitada na loja.`
        : `Modalidade "${label}" desativada na loja.`,
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao atualizar modalidade de entrega.");
  }
}

export interface SaveShippingRuleInput {
  id?: string;
  name: string;
  ruleType: ShippingRuleType;
  cepStartInput: string;
  cepEndInput: string;
  priceInput: string;
  extraDaysInput: string;
  description: string;
  displayOrderInput: string;
  isActive: boolean;
}

export async function saveShippingRuleAction(
  input: SaveShippingRuleInput,
): Promise<ShippingActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (input.id && !isValidUUID(input.id)) {
      return { ok: false, error: "Identificador de regra inválido." };
    }

    const name = input.name.trim();
    if (name.length < 2 || name.length > 100) {
      return {
        ok: false,
        error: "Informe um nome claro para a regra de entrega (mínimo 2 caracteres).",
      };
    }

    if (!VALID_RULE_TYPES.has(input.ruleType)) {
      return { ok: false, error: "Tipo de regra de frete inválido." };
    }

    const rawCepStart = input.cepStartInput.trim();
    const rawCepEnd = input.cepEndInput.trim();
    const cepStartDigits = onlyDigits(rawCepStart);
    const cepEndDigits = onlyDigits(rawCepEnd);

    if (rawCepStart && cepStartDigits.length !== 8) {
      return {
        ok: false,
        error: "O CEP inicial deve conter exatamente 8 dígitos numéricos (ou ficar em branco).",
      };
    }

    if (rawCepEnd && cepEndDigits.length !== 8) {
      return {
        ok: false,
        error: "O CEP final deve conter exatamente 8 dígitos numéricos (ou ficar em branco).",
      };
    }

    if (cepStartDigits && cepEndDigits && cepStartDigits > cepEndDigits) {
      return {
        ok: false,
        error: "O CEP inicial não pode ser maior que o CEP final.",
      };
    }

    const trimmedPrice = input.priceInput.trim();
    const priceCents = trimmedPrice ? parseBRLToCents(trimmedPrice) : 0;
    if (priceCents === null || priceCents < 0) {
      return {
        ok: false,
        error: "Informe um valor de frete válido em reais (use 0,00 para gratuito).",
      };
    }

    const rawExtraDays = input.extraDaysInput.trim() || "0";
    if (!/^\d+$/.test(rawExtraDays)) {
      return {
        ok: false,
        error: "O prazo adicional deve ser um número inteiro de dias úteis (0 ou mais).",
      };
    }
    const extraDays = Math.min(90, Number.parseInt(rawExtraDays, 10));

    const rawDisplayOrder = input.displayOrderInput.trim() || "0";
    const displayOrder = /^\d+$/.test(rawDisplayOrder)
      ? Math.max(0, Number.parseInt(rawDisplayOrder, 10))
      : 0;

    const description = input.description.trim() ? input.description.trim().slice(0, 240) : null;

    const payload = {
      name,
      rule_type: input.ruleType,
      cep_start: cepStartDigits || null,
      cep_end: cepEndDigits || null,
      price_cents: priceCents,
      extra_days: extraDays,
      description,
      display_order: displayOrder,
      is_active: Boolean(input.isActive),
    };

    if (input.id) {
      const { error } = await db.from("shipping_rules").update(payload).eq("id", input.id);
      if (error) {
        return { ok: false, error: "Não foi possível atualizar a regra de frete." };
      }
      revalidateStoreAndShippingPaths();
      return { ok: true, message: `Regra "${name}" atualizada com sucesso.` };
    }

    const { error } = await db.from("shipping_rules").insert(payload);
    if (error) {
      return { ok: false, error: "Não foi possível criar a regra de frete." };
    }

    revalidateStoreAndShippingPaths();
    return { ok: true, message: `Regra "${name}" criada com sucesso.` };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao salvar a regra de frete.");
  }
}

export async function toggleShippingRuleActiveAction(
  id: string,
  nextIsActive: boolean,
): Promise<ShippingActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!isValidUUID(id)) {
      return { ok: false, error: "Regra inválida." };
    }

    const { error } = await db
      .from("shipping_rules")
      .update({ is_active: Boolean(nextIsActive) })
      .eq("id", id);

    if (error) {
      return { ok: false, error: "Não foi possível atualizar o status da regra." };
    }

    revalidateStoreAndShippingPaths();
    return {
      ok: true,
      message: nextIsActive ? "Regra de frete ativada." : "Regra de frete desativada.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao alterar o status da regra.");
  }
}

export async function deleteShippingRuleAction(id: string): Promise<ShippingActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!isValidUUID(id)) {
      return { ok: false, error: "Regra inválida." };
    }

    const { error } = await db.from("shipping_rules").delete().eq("id", id);
    if (error) {
      return { ok: false, error: "Não foi possível excluir a regra de frete." };
    }

    revalidateStoreAndShippingPaths();
    return { ok: true, message: "Regra de frete excluída com sucesso." };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao excluir a regra de frete.");
  }
}
