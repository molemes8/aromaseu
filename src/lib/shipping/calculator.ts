import "server-only";

import { createSupabaseAdminClient, logSupabaseAdminError } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";
import type { ShippingRuleRow, StoreSettingsRow } from "@/types/database";
import type { ShippingItemInput, ShippingOption } from "@/types/shipping";
import {
  buildMelhorEnvioCalculatePayload,
  buildMelhorEnvioUserAgent,
  parseMelhorEnvioResponse,
  readMelhorEnvioEnv,
  type MelhorEnvioCalculatePayload,
  type MelhorEnvioEnvConfig,
} from "./melhor-envio";

export interface ShippingCalculationSuccess {
  ok: true;
  options: ShippingOption[];
  productionDays: number;
  warnings: string[];
  message?: string;
}

export interface ShippingCalculationError {
  ok: false;
  status: number;
  message: string;
}

export type ShippingCalculationResult = ShippingCalculationSuccess | ShippingCalculationError;

interface VariantWithProduct {
  id: string;
  price_cents: number;
  weight_grams: number;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  is_active: boolean;
  product:
    | {
        id: string;
        production_days: number;
        is_active: boolean;
        category: { is_active: boolean } | Array<{ is_active: boolean }> | null;
      }
    | Array<{
        id: string;
        production_days: number;
        is_active: boolean;
        category: { is_active: boolean } | Array<{ is_active: boolean }> | null;
      }>
    | null;
}

const MELHOR_ENVIO_TIMEOUT_MS = 10000;
const MAX_ERROR_BODY_LOG_LENGTH = 500;

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function normalizeCepDigits(cep: string | null | undefined): string {
  return (cep ?? "").replace(/\D/g, "");
}

function isCepInRange(cepDigits: string, start: string | null, end: string | null): boolean {
  const startDigits = normalizeCepDigits(start);
  const endDigits = normalizeCepDigits(end);

  if (startDigits.length === 8 && endDigits.length === 8) {
    return cepDigits >= startDigits && cepDigits <= endDigits;
  }
  if (startDigits.length === 8) {
    return cepDigits >= startDigits;
  }
  if (endDigits.length === 8) {
    return cepDigits <= endDigits;
  }
  return true;
}

function aggregateItems(rawItems: ShippingItemInput[]): Map<string, number> | null {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    return null;
  }

  const aggregated = new Map<string, number>();
  for (const item of rawItems) {
    if (
      !item ||
      typeof item.variantId !== "string" ||
      item.variantId.trim().length === 0 ||
      typeof item.quantity !== "number" ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 999
    ) {
      return null;
    }
    const id = item.variantId.trim();
    if (!isValidUUID(id)) {
      return null;
    }
    aggregated.set(id, (aggregated.get(id) ?? 0) + item.quantity);
  }

  return aggregated;
}

function mapLocalRules(
  rules: ShippingRuleRow[],
  settings: StoreSettingsRow | null,
  cepDigits: string,
  productionDays: number,
): ShippingOption[] {
  const options: ShippingOption[] = [];

  for (const rule of rules) {
    if (!rule.is_active) continue;

    if (rule.rule_type === "pickup" && !settings?.pickup_enabled) continue;
    if (rule.rule_type === "local_delivery" && !settings?.local_delivery_enabled) continue;

    if (!isCepInRange(cepDigits, rule.cep_start, rule.cep_end)) continue;

    const carrierDays = Math.max(0, rule.extra_days);
    const requiresAddress = rule.rule_type !== "pickup";
    const carrier =
      rule.rule_type === "pickup"
        ? "Retirada"
        : rule.rule_type === "local_delivery"
          ? "Entrega local"
          : "Aroma Seu";

    options.push({
      id: `rule:${rule.id}`,
      name: rule.name,
      carrier,
      ruleType: rule.rule_type,
      priceCents: rule.price_cents,
      carrierDays,
      productionDays,
      totalDays: productionDays + carrierDays,
      requiresAddress,
      description: rule.description,
    });
  }

  return options;
}

async function fetchMelhorEnvioOptions(params: {
  routeName: string;
  envConfig: MelhorEnvioEnvConfig;
  payload: MelhorEnvioCalculatePayload;
  productionDays: number;
  correiosOnly: boolean;
  contactEmail: string | null;
}): Promise<{ options: ShippingOption[]; warning?: string }> {
  const { token, isSandbox, baseUrl, userAgentOverride } = params.envConfig;
  if (!token) {
    return { options: [] };
  }

  const endpoint = `${baseUrl}/api/v2/me/shipment/calculate`;
  const userAgent = buildMelhorEnvioUserAgent(userAgentOverride, params.contactEmail);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "User-Agent": userAgent,
      },
      body: JSON.stringify(params.payload),
      signal: AbortSignal.timeout(MELHOR_ENVIO_TIMEOUT_MS),
      cache: "no-store",
    });

    if (!response.ok) {
      const rawErrorBody = await response.text().catch(() => "");
      console.error("[shipping:melhor-envio] http_error", {
        route: params.routeName,
        status: response.status,
        statusText: response.statusText,
        endpoint,
        isSandbox,
        originCep: params.payload.from.postal_code,
        destinationCep: params.payload.to.postal_code,
        productCount: params.payload.products.length,
        responseSnippet: rawErrorBody.slice(0, MAX_ERROR_BODY_LOG_LENGTH),
      });
      return {
        options: [],
        warning: "Não foi possível consultar transportadoras externas no momento.",
      };
    }

    const rawData: unknown = await response.json();
    const parsed = parseMelhorEnvioResponse(rawData, {
      productionDays: params.productionDays,
      correiosOnly: params.correiosOnly,
    });

    if (parsed.erroredServices.length > 0 || parsed.options.length === 0) {
      console.warn("[shipping:melhor-envio] quote_diagnostics", {
        route: params.routeName,
        isSandbox,
        originCep: params.payload.from.postal_code,
        destinationCep: params.payload.to.postal_code,
        correiosOnly: params.correiosOnly,
        totalQuotes: parsed.totalQuotes,
        validOptionsCount: parsed.options.length,
        invalidPriceCount: parsed.invalidPriceCount,
        filteredOutByCorreiosOnly: parsed.filteredOutByCorreiosOnly,
        erroredServices: parsed.erroredServices,
      });
    }

    return { options: parsed.options };
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error("[shipping:melhor-envio] request_failed", {
      route: params.routeName,
      endpoint,
      isSandbox,
      originCep: params.payload.from.postal_code,
      destinationCep: params.payload.to.postal_code,
      errorName: err.name,
      errorMessage: err.message,
    });
    return {
      options: [],
      warning: "Tempo limite excedido ao consultar transportadoras externas.",
    };
  }
}

export async function calculateShipping(input: {
  cep: string;
  items: ShippingItemInput[];
  route?: string;
}): Promise<ShippingCalculationResult> {
  const routeName = input.route ?? "/api/shipping/quote";
  const cepDigits = normalizeCepDigits(input.cep);
  if (cepDigits.length !== 8) {
    return { ok: false, status: 400, message: "Informe um CEP válido com 8 dígitos." };
  }

  const aggregated = aggregateItems(input.items);
  if (!aggregated) {
    return {
      ok: false,
      status: 400,
      message: "Informe ao menos um item válido para calcular a entrega.",
    };
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      message: "Cálculo de entrega indisponível no momento. Tente novamente em instantes.",
    };
  }

  const variantIds = [...aggregated.keys()];

  const [settingsResult, rulesResult, variantsResult] = await Promise.all([
    supabase.from("store_settings").select("*").eq("id", 1).maybeSingle(),
    supabase
      .from("shipping_rules")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .order("price_cents", { ascending: true }),
    supabase
      .from("product_variants")
      .select(
        "id, price_cents, weight_grams, length_cm, width_cm, height_cm, is_active, product:products!inner(id, production_days, is_active, category:categories!inner(is_active))",
      )
      .in("id", variantIds)
      .eq("is_active", true),
  ]);

  if (variantsResult.error) {
    logSupabaseAdminError(routeName, variantsResult.error, "product_variants");
    return {
      ok: false,
      status: 500,
      message: "Não foi possível consultar os itens para calcular a entrega.",
    };
  }

  if (settingsResult.error) {
    logSupabaseAdminError(routeName, settingsResult.error, "store_settings");
    return {
      ok: false,
      status: 500,
      message: "Não foi possível consultar as configurações de entrega no momento.",
    };
  }

  if (rulesResult.error) {
    logSupabaseAdminError(routeName, rulesResult.error, "shipping_rules");
    return {
      ok: false,
      status: 500,
      message: "Não foi possível consultar as regras de entrega no momento.",
    };
  }

  const variantMap = new Map<string, VariantWithProduct>();
  for (const row of (variantsResult.data ?? []) as unknown as VariantWithProduct[]) {
    const product = unwrapSingle(row.product);
    const category = unwrapSingle(product?.category);
    if (row.is_active && product?.is_active && category?.is_active) {
      variantMap.set(row.id, row);
    }
  }

  const resolved: Array<{ variant: VariantWithProduct; quantity: number; productionDays: number }> =
    [];
  for (const [variantId, quantity] of aggregated.entries()) {
    const variant = variantMap.get(variantId);
    if (!variant) {
      return {
        ok: false,
        status: 409,
        message: "Um ou mais itens selecionados não estão mais disponíveis.",
      };
    }
    const product = unwrapSingle(variant.product);
    resolved.push({
      variant,
      quantity,
      productionDays: Math.max(0, product?.production_days ?? 0),
    });
  }

  const settings = settingsResult.data ?? null;
  const rules = rulesResult.data ?? [];

  const productionDays = Math.max(
    settings?.default_production_days ?? 0,
    ...resolved.map((r) => r.productionDays),
  );

  const originCepDigits = normalizeCepDigits(settings?.origin_cep);
  const melhorEnvioPayload = buildMelhorEnvioCalculatePayload({
    originCep: originCepDigits,
    destinationCep: cepDigits,
    items: resolved.map(({ variant, quantity }) => ({
      id: variant.id,
      priceCents: variant.price_cents,
      weightGrams: variant.weight_grams,
      lengthCm: Number(variant.length_cm),
      widthCm: Number(variant.width_cm),
      heightCm: Number(variant.height_cm),
      quantity,
    })),
  });
  const warnings = [...melhorEnvioPayload.warnings];

  const localOptions = mapLocalRules(rules, settings, cepDigits, productionDays);

  const carrierMelhorEnvioEnabled = Boolean(settings?.carrier_melhor_envio_enabled);
  const carrierCorreiosEnabled = Boolean(settings?.carrier_correios_enabled);
  const carrierEnabled = carrierMelhorEnvioEnabled || carrierCorreiosEnabled;
  const melhorEnvioEnv = readMelhorEnvioEnv();
  const hasMelhorEnvioToken = Boolean(melhorEnvioEnv.token);
  const hasValidOriginCep = originCepDigits.length === 8;

  let externalOptions: ShippingOption[] = [];
  if (carrierEnabled && hasMelhorEnvioToken && hasValidOriginCep) {
    const correiosOnly = carrierCorreiosEnabled && !carrierMelhorEnvioEnabled;

    const quote = await fetchMelhorEnvioOptions({
      routeName,
      envConfig: melhorEnvioEnv,
      payload: melhorEnvioPayload.payload,
      productionDays,
      correiosOnly,
      contactEmail: settings?.contact_email ?? null,
    });

    externalOptions = quote.options;
    if (quote.warning) {
      warnings.push(quote.warning);
    }
  } else {
    const skipReasons: string[] = [];
    if (!carrierEnabled) {
      skipReasons.push("carrier_disabled_in_store_settings");
    }
    if (!hasMelhorEnvioToken) {
      skipReasons.push("missing_melhor_envio_token");
    }
    if (!hasValidOriginCep) {
      skipReasons.push("invalid_or_missing_origin_cep");
    }

    console.warn("[shipping:melhor-envio] skipped", {
      route: routeName,
      reasons: skipReasons,
      carrierMelhorEnvioEnabled,
      carrierCorreiosEnabled,
      hasToken: hasMelhorEnvioToken,
      hasValidOriginCep,
      originCepLength: originCepDigits.length,
      isSandbox: melhorEnvioEnv.isSandbox,
    });
  }

  const options = [...localOptions, ...externalOptions];

  if (options.length === 0) {
    return {
      ok: true,
      options: [],
      productionDays,
      warnings,
      message:
        "No momento não há opções de entrega disponíveis para este CEP. Entre em contato conosco para consultar possibilidades de envio.",
    };
  }

  return {
    ok: true,
    options,
    productionDays,
    warnings,
  };
}
