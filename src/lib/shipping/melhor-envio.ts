import type { ShippingOption } from "../../types/shipping";

export const MELHOR_ENVIO_PRODUCTION_BASE_URL = "https://www.melhorenvio.com.br";
export const MELHOR_ENVIO_SANDBOX_BASE_URL = "https://sandbox.melhorenvio.com.br";
export const DEFAULT_USER_AGENT_EMAIL = "contato@aromaseu.com.br";

export const FALLBACK_UNIT_WEIGHT_GRAMS = 300;
export const MIN_UNIT_WEIGHT_KG = 0.01;
export const MIN_LENGTH_CM = 16;
export const MIN_WIDTH_CM = 11;
export const FALLBACK_HEIGHT_CM = 6;
export const MAX_DIMENSION_CM = 100;
export const MAX_PRODUCT_QUANTITY_PER_LINE = 100;

export interface MelhorEnvioEnvConfig {
  token: string | null;
  isSandbox: boolean;
  baseUrl: string;
  userAgentOverride: string | null;
}

export interface MelhorEnvioProductInput {
  id: string;
  priceCents: number;
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  quantity: number;
}

export interface MelhorEnvioProductPayloadItem {
  id: string;
  width: number;
  height: number;
  length: number;
  weight: number;
  insurance_value: number;
  quantity: number;
}

export interface MelhorEnvioCalculatePayload {
  from: { postal_code: string };
  to: { postal_code: string };
  products: MelhorEnvioProductPayloadItem[];
  options: {
    receipt: false;
    own_hand: false;
  };
}

export interface MelhorEnvioRawQuote {
  id?: number | string;
  name?: string;
  price?: string | number | null;
  custom_price?: string | number | null;
  delivery_time?: number | string | null;
  custom_delivery_time?: number | string | null;
  delivery_range?: {
    min?: number | string | null;
    max?: number | string | null;
  } | null;
  error?: string | null;
  company?: {
    id?: number;
    name?: string;
  } | null;
}

export interface MelhorEnvioErroredService {
  id?: number | string;
  name?: string;
  company?: string;
  error: string;
}

export interface MelhorEnvioParseResult {
  options: ShippingOption[];
  totalQuotes: number;
  erroredServices: MelhorEnvioErroredService[];
  invalidPriceCount: number;
  filteredOutByCorreiosOnly: number;
}

export function sanitizeEnvValue(value: string | undefined): string | null {
  if (!value) return null;
  const cleaned = value.trim().replace(/^["']+|["']+$/g, "").trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function sanitizeMelhorEnvioToken(value: string | undefined): string | null {
  const cleaned = sanitizeEnvValue(value);
  if (!cleaned) return null;
  const withoutBearer = cleaned.replace(/^bearer(?:\s+|$)/i, "").trim();
  return withoutBearer.length > 0 ? withoutBearer : null;
}

export function parseMelhorEnvioSandboxFlag(value: string | undefined): boolean {
  const cleaned = sanitizeEnvValue(value)?.toLowerCase();
  if (!cleaned) return true;
  if (cleaned === "false" || cleaned === "0" || cleaned === "no" || cleaned === "off") {
    return false;
  }
  return true;
}

export function readMelhorEnvioEnv(
  env: Record<string, string | undefined> = process.env,
): MelhorEnvioEnvConfig {
  const token = sanitizeMelhorEnvioToken(env.MELHOR_ENVIO_TOKEN);
  const isSandbox = parseMelhorEnvioSandboxFlag(env.MELHOR_ENVIO_SANDBOX);
  const baseUrl = isSandbox
    ? MELHOR_ENVIO_SANDBOX_BASE_URL
    : MELHOR_ENVIO_PRODUCTION_BASE_URL;
  const userAgentOverride = sanitizeEnvValue(env.MELHOR_ENVIO_USER_AGENT);

  return {
    token,
    isSandbox,
    baseUrl,
    userAgentOverride,
  };
}

export function buildMelhorEnvioUserAgent(
  userAgentOverride: string | null,
  contactEmail: string | null,
): string {
  if (userAgentOverride) {
    return userAgentOverride;
  }

  const trimmedEmail = contactEmail?.trim() ?? "";
  const validEmail =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
      ? trimmedEmail
      : DEFAULT_USER_AGENT_EMAIL;

  return `Aroma Seu (${validEmail})`;
}

export function buildMelhorEnvioCalculatePayload(params: {
  originCep: string;
  destinationCep: string;
  items: MelhorEnvioProductInput[];
}): { payload: MelhorEnvioCalculatePayload; warnings: string[] } {
  const warnings: string[] = [];
  const products: MelhorEnvioProductPayloadItem[] = [];
  let missingWeight = false;
  let missingDimensions = false;

  for (const item of params.items) {
    const rawWeightGrams = Number(item.weightGrams);
    const hasValidWeight = Number.isFinite(rawWeightGrams) && rawWeightGrams > 0;
    if (!hasValidWeight) {
      missingWeight = true;
    }
    const unitWeightGrams = hasValidWeight ? rawWeightGrams : FALLBACK_UNIT_WEIGHT_GRAMS;
    const weightKg = Math.max(
      MIN_UNIT_WEIGHT_KG,
      Number((unitWeightGrams / 1000).toFixed(3)),
    );

    const rawLength = Number(item.lengthCm);
    const rawWidth = Number(item.widthCm);
    const rawHeight = Number(item.heightCm);
    const hasValidDims =
      Number.isFinite(rawLength) &&
      rawLength > 0 &&
      Number.isFinite(rawWidth) &&
      rawWidth > 0 &&
      Number.isFinite(rawHeight) &&
      rawHeight > 0;

    if (!hasValidDims) {
      missingDimensions = true;
    }

    const length = Math.max(
      1,
      Math.min(MAX_DIMENSION_CM, Math.ceil(hasValidDims ? rawLength : MIN_LENGTH_CM)),
    );
    const width = Math.max(
      1,
      Math.min(MAX_DIMENSION_CM, Math.ceil(hasValidDims ? rawWidth : MIN_WIDTH_CM)),
    );
    const height = Math.max(
      1,
      Math.min(MAX_DIMENSION_CM, Math.ceil(hasValidDims ? rawHeight : FALLBACK_HEIGHT_CM)),
    );

    const insuranceValue = Math.max(0, Number((item.priceCents / 100).toFixed(2)));

    let remaining = Math.max(1, Math.floor(item.quantity));
    let chunkIndex = 0;
    while (remaining > 0) {
      const chunkQty = Math.min(remaining, MAX_PRODUCT_QUANTITY_PER_LINE);
      products.push({
        id: chunkIndex === 0 ? item.id : `${item.id}-${chunkIndex + 1}`,
        width,
        height,
        length,
        weight: weightKg,
        insurance_value: insuranceValue,
        quantity: chunkQty,
      });
      remaining -= chunkQty;
      chunkIndex += 1;
    }
  }

  if (missingWeight) {
    warnings.push("Algum item não possui peso cadastrado; utilizado peso mínimo de segurança.");
  }
  if (missingDimensions) {
    warnings.push(
      "Algum item não possui dimensões completas; utilizadas dimensões mínimas de segurança.",
    );
  }

  return {
    payload: {
      from: { postal_code: params.originCep },
      to: { postal_code: params.destinationCep },
      products,
      options: {
        receipt: false,
        own_hand: false,
      },
    },
    warnings,
  };
}

function parseNonNegativeNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number.parseFloat(trimmed.replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function parseMelhorEnvioResponse(
  rawData: unknown,
  params: { productionDays: number; correiosOnly: boolean },
): MelhorEnvioParseResult {
  const quotes: MelhorEnvioRawQuote[] = Array.isArray(rawData)
    ? (rawData as MelhorEnvioRawQuote[])
    : rawData && typeof rawData === "object"
      ? [rawData as MelhorEnvioRawQuote]
      : [];

  const options: ShippingOption[] = [];
  const erroredServices: MelhorEnvioErroredService[] = [];
  let invalidPriceCount = 0;
  let filteredOutByCorreiosOnly = 0;

  for (const quote of quotes) {
    if (!quote || typeof quote !== "object") continue;

    const errorMessage = typeof quote.error === "string" ? quote.error.trim() : "";
    if (errorMessage) {
      erroredServices.push({
        id: quote.id,
        name: quote.name?.trim() || undefined,
        company: quote.company?.name?.trim() || undefined,
        error: errorMessage,
      });
      continue;
    }

    const numericPrice =
      parseNonNegativeNumber(quote.custom_price) ?? parseNonNegativeNumber(quote.price);
    if (numericPrice === null) {
      invalidPriceCount += 1;
      continue;
    }

    const companyName = quote.company?.name?.trim() || "Transportadora";
    if (params.correiosOnly && !companyName.toLowerCase().includes("correios")) {
      filteredOutByCorreiosOnly += 1;
      continue;
    }

    const serviceName = quote.name?.trim() || "Envio";
    const displayName = serviceName.toLowerCase().includes(companyName.toLowerCase())
      ? serviceName
      : `${companyName} — ${serviceName}`;

    const parsedDays =
      parseNonNegativeNumber(quote.custom_delivery_time) ??
      parseNonNegativeNumber(quote.delivery_time) ??
      parseNonNegativeNumber(quote.delivery_range?.max) ??
      0;
    const carrierDays = Math.max(0, Math.round(parsedDays));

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

  return {
    options,
    totalQuotes: quotes.length,
    erroredServices,
    invalidPriceCount,
    filteredOutByCorreiosOnly,
  };
}
