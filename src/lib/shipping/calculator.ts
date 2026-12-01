import "server-only";

import { createSupabaseAdminClient, logSupabaseAdminError } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";
import type { ShippingRuleRow, StoreSettingsRow } from "@/types/database";
import type { ShippingItemInput, ShippingOption } from "@/types/shipping";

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

interface MelhorEnvioRawQuote {
  id?: number | string;
  name?: string;
  price?: string | number;
  custom_price?: string | number;
  delivery_time?: number | string;
  custom_delivery_time?: number | string;
  error?: string;
  company?: {
    id?: number;
    name?: string;
  };
}

const MIN_WEIGHT_GRAMS = 100;
const FALLBACK_UNIT_WEIGHT_GRAMS = 300;
const MIN_LENGTH_CM = 16;
const MIN_WIDTH_CM = 11;
const MIN_HEIGHT_CM = 2;
const FALLBACK_HEIGHT_CM = 6;
const MAX_DIMENSION_CM = 100;
const MELHOR_ENVIO_TIMEOUT_MS = 7000;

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

function buildConsolidatedPackage(
  resolved: Array<{ variant: VariantWithProduct; quantity: number }>,
): {
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  subtotalCents: number;
  warnings: string[];
} {
  const warnings: string[] = [];
  let totalWeightGrams = 0;
  let totalVolumeCm3 = 0;
  let maxLength = 0;
  let maxWidth = 0;
  let maxHeight = 0;
  let subtotalCents = 0;
  let missingWeight = false;
  let missingDimensions = false;

  for (const { variant, quantity } of resolved) {
    subtotalCents += variant.price_cents * quantity;

    const unitWeight =
      variant.weight_grams > 0 ? variant.weight_grams : FALLBACK_UNIT_WEIGHT_GRAMS;
    if (variant.weight_grams <= 0) {
      missingWeight = true;
    }
    totalWeightGrams += unitWeight * quantity;

    const hasValidDims =
      Number(variant.length_cm) > 0 &&
      Number(variant.width_cm) > 0 &&
      Number(variant.height_cm) > 0;
    if (!hasValidDims) {
      missingDimensions = true;
    }

    const l = Number(variant.length_cm) > 0 ? Number(variant.length_cm) : MIN_LENGTH_CM;
    const w = Number(variant.width_cm) > 0 ? Number(variant.width_cm) : MIN_WIDTH_CM;
    const h = Number(variant.height_cm) > 0 ? Number(variant.height_cm) : FALLBACK_HEIGHT_CM;

    maxLength = Math.max(maxLength, l);
    maxWidth = Math.max(maxWidth, w);
    maxHeight = Math.max(maxHeight, h);
    totalVolumeCm3 += l * w * h * quantity;
  }

  if (missingWeight) {
    warnings.push("Algum item não possui peso cadastrado; utilizado peso mínimo de segurança.");
  }
  if (missingDimensions) {
    warnings.push(
      "Algum item não possui dimensões completas; utilizadas dimensões mínimas de segurança.",
    );
  }

  const lengthCm = Math.max(MIN_LENGTH_CM, Math.min(MAX_DIMENSION_CM, Math.ceil(maxLength)));
  const widthCm = Math.max(MIN_WIDTH_CM, Math.min(MAX_DIMENSION_CM, Math.ceil(maxWidth)));
  const estimatedHeight = totalVolumeCm3 / (lengthCm * widthCm);
  const heightCm = Math.max(
    MIN_HEIGHT_CM,
    Math.min(MAX_DIMENSION_CM, Math.ceil(Math.max(maxHeight, estimatedHeight))),
  );
  const safeWeightGrams = Math.max(MIN_WEIGHT_GRAMS, totalWeightGrams);
  const weightKg = Number((safeWeightGrams / 1000).toFixed(3));

  return { weightKg, lengthCm, widthCm, heightCm, subtotalCents, warnings };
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
  originCep: string;
  destinationCep: string;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  insuranceValueReais: number;
  productionDays: number;
  correiosOnly: boolean;
  contactEmail: string | null;
}): Promise<{ options: ShippingOption[]; warning?: string }> {
  const token = process.env.MELHOR_ENVIO_TOKEN?.trim();
  if (!token) {
    return { options: [] };
  }

  const isSandbox = process.env.MELHOR_ENVIO_SANDBOX !== "false";
  const baseUrl = isSandbox
    ? "https://sandbox.melhorenvio.com.br"
    : "https://melhorenvio.com.br";
  const userAgentEmail = params.contactEmail?.trim() || "contato@aromaseu.com.br";

  try {
    const response = await fetch(`${baseUrl}/api/v2/me/shipment/calculate`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "User-Agent": `Aroma Seu (${userAgentEmail})`,
      },
      body: JSON.stringify({
        from: { postal_code: params.originCep },
        to: { postal_code: params.destinationCep },
        package: {
          height: params.heightCm,
          width: params.widthCm,
          length: params.lengthCm,
          weight: params.weightKg,
        },
        options: {
          insurance_value: params.insuranceValueReais,
          receipt: false,
          own_hand: false,
        },
      }),
      signal: AbortSignal.timeout(MELHOR_ENVIO_TIMEOUT_MS),
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        options: [],
        warning: "Não foi possível consultar transportadoras externas no momento.",
      };
    }

    const rawData: unknown = await response.json();
    const quotes: MelhorEnvioRawQuote[] = Array.isArray(rawData)
      ? rawData
      : rawData && typeof rawData === "object"
        ? [rawData as MelhorEnvioRawQuote]
        : [];

    const options: ShippingOption[] = [];

    for (const quote of quotes) {
      if (!quote || quote.error) continue;

      const rawPrice = quote.custom_price ?? quote.price;
      const numericPrice = typeof rawPrice === "number" ? rawPrice : Number.parseFloat(String(rawPrice ?? ""));
      if (!Number.isFinite(numericPrice) || numericPrice < 0) continue;

      const companyName = quote.company?.name?.trim() || "Transportadora";
      if (params.correiosOnly && !companyName.toLowerCase().includes("correios")) {
        continue;
      }

      const serviceName = quote.name?.trim() || "Envio";
      const displayName = serviceName.toLowerCase().includes(companyName.toLowerCase())
        ? serviceName
        : `${companyName} — ${serviceName}`;

      const rawDays = quote.custom_delivery_time ?? quote.delivery_time ?? 0;
      const carrierDays = Math.max(0, Math.round(Number(rawDays) || 0));
      const serviceId = String(quote.id ?? `${companyName}-${serviceName}`)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-");

      options.push({
        id: `melhor_envio:${serviceId}`,
        name: displayName,
        carrier: companyName,
        ruleType: "melhor_envio",
        priceCents: Math.round(numericPrice * 100),
        carrierDays,
        productionDays: params.productionDays,
        totalDays: params.productionDays + carrierDays,
        requiresAddress: true,
        description: null,
      });
    }

    options.sort((a, b) => a.priceCents - b.priceCents || a.totalDays - b.totalDays);
    return { options };
  } catch {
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

  const pkg = buildConsolidatedPackage(resolved);
  const warnings = [...pkg.warnings];

  const localOptions = mapLocalRules(rules, settings, cepDigits, productionDays);

  const carrierEnabled = Boolean(
    settings?.carrier_melhor_envio_enabled || settings?.carrier_correios_enabled,
  );
  const originCepDigits = normalizeCepDigits(settings?.origin_cep);
  const hasMelhorEnvioToken = Boolean(process.env.MELHOR_ENVIO_TOKEN?.trim());

  let externalOptions: ShippingOption[] = [];
  if (carrierEnabled && hasMelhorEnvioToken && originCepDigits.length === 8) {
    const correiosOnly =
      Boolean(settings?.carrier_correios_enabled) && !settings?.carrier_melhor_envio_enabled;

    const quote = await fetchMelhorEnvioOptions({
      originCep: originCepDigits,
      destinationCep: cepDigits,
      weightKg: pkg.weightKg,
      lengthCm: pkg.lengthCm,
      widthCm: pkg.widthCm,
      heightCm: pkg.heightCm,
      insuranceValueReais: Number((pkg.subtotalCents / 100).toFixed(2)),
      productionDays,
      correiosOnly,
      contactEmail: settings?.contact_email ?? null,
    });

    externalOptions = quote.options;
    if (quote.warning) {
      warnings.push(quote.warning);
    }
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
