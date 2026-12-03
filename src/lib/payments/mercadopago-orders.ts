import type { OrderStatus, PaymentMethod, PaymentStatus } from "../../types/database";

const PRODUCTION_SITE_FALLBACK = "https://aromaseu.vercel.app";
// Namespace UUID (RFC 4122 URL namespace: 6ba7b811-9dad-11d1-80b4-00c04fd430c8)
const UUID_V5_NAMESPACE_BYTES = new Uint8Array([
  0x6b, 0xa7, 0xb8, 0x11, 0x9d, 0xad, 0x11, 0xd1,
  0x80, 0xb4, 0x00, 0xc0, 0x4f, 0xd4, 0x30, 0xc8,
]);

const PROGRESSED_FULFILLMENT_STATUSES = new Set<OrderStatus>([
  "preparing",
  "shipped",
  "delivered",
]);

export interface MercadoPagoLineInput {
  id?: string;
  title: string;
  quantity: number;
  unitPriceCents: number;
}

export interface MercadoPagoOrderItem {
  title: string;
  unit_price: string;
  quantity: number;
}

export interface MercadoPagoCreateOrderPayload {
  type: "online";
  processing_mode: "manual";
  capture_mode: "automatic_async";
  total_amount: string;
  external_reference: string;
  expiration_time: "P1D";
  description: string;
  payer: {
    email: string;
  };
  items: MercadoPagoOrderItem[];
  config: {
    online: {
      success_url: string;
      failure_url: string;
      pending_url: string;
      auto_return: "approved";
    };
  };
}

export interface MercadoPagoOrderPaymentTransaction {
  id: string;
  status: string | null;
  statusDetail: string | null;
  amount: string | null;
  paidAmount: string | null;
  paymentMethodId: string | null;
  paymentMethodType: string | null;
}

export interface MercadoPagoOrderDetails {
  id: string;
  status: string;
  statusDetail: string | null;
  externalReference: string | null;
  totalAmount: string;
  totalPaidAmount: string | null;
  checkoutUrl: string | null;
  payments: MercadoPagoOrderPaymentTransaction[];
}

export interface MercadoPagoCreatedOrder {
  orderId: string;
  checkoutUrl: string;
  status: string | null;
}

export interface MercadoPagoApiErrorItem {
  code?: string;
  message: string;
  details?: string[];
}

export type MappedOrderCategory = "paid" | "pending" | "cancelled" | "failed" | "refunded" | "unknown";

export interface MappedMercadoPagoOrderState {
  category: MappedOrderCategory;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  shouldDeductStock: boolean;
  shouldRestoreStock: boolean;
}

/**
 * Converte um valor inteiro em centavos para string decimal com 2 casas ("89.90").
 */
export function formatCentsDecimal(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) {
    throw new Error(`Valor em centavos inválido: ${cents}`);
  }
  const reais = Math.floor(cents / 100);
  const centavos = cents % 100;
  return `${reais}.${String(centavos).padStart(2, "0")}`;
}

/**
 * Converte uma string decimal ("89.90") ou número para centavos inteiros sem perda por ponto flutuante.
 */
export function parseDecimalToCents(value: string | number): number {
  const raw = typeof value === "number" ? value.toFixed(2) : String(value).trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) {
    throw new Error(`Valor monetário decimal inválido: "${String(value)}"`);
  }
  const intPart = Number(match[1]);
  const decPart = Number((match[2] ?? "").padEnd(2, "0"));
  const total = intPart * 100 + decPart;
  if (!Number.isSafeInteger(total)) {
    throw new Error(`Valor monetário fora do limite seguro: "${String(value)}"`);
  }
  return total;
}

/**
 * Resolve a URL pública base para redirecionamento do Checkout Pro:
 * - Aplica `.trim()` e remove barras finais
 * - Nunca retorna `localhost` / loopback em produção
 * - Fallback limpo para `https://aromaseu.vercel.app`
 */
export function resolveMercadoPagoSiteUrl(options?: {
  siteUrl?: string;
  nodeEnv?: string;
  vercelEnv?: string;
}): string {
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV;
  const vercelEnv = options?.vercelEnv ?? process.env.VERCEL_ENV;
  const isProduction = nodeEnv === "production" || vercelEnv === "production";

  let candidate = (options?.siteUrl ?? process.env.NEXT_PUBLIC_SITE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");

  if (!candidate) {
    return PRODUCTION_SITE_FALLBACK;
  }

  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const isLocalhost =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".localhost");

    if (isProduction && isLocalhost) {
      return PRODUCTION_SITE_FALLBACK;
    }

    if (isProduction && parsed.protocol === "http:") {
      parsed.protocol = "https:";
    }

    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return PRODUCTION_SITE_FALLBACK;
  }
}

function buildOrderReturnUrl(
  baseUrl: string,
  orderNumber: string,
  pagamento: "sucesso" | "falha" | "pendente",
  orderAccessToken?: string | null,
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const encodedOrder = encodeURIComponent(orderNumber.trim());
  const cleanToken = orderAccessToken?.trim();
  if (cleanToken) {
    return `${cleanBase}/pedido/${encodedOrder}?token=${encodeURIComponent(cleanToken)}&pagamento=${pagamento}`;
  }
  return `${cleanBase}/pedido/${encodedOrder}?pagamento=${pagamento}`;
}

function sanitizeTitle(raw: string, fallback: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim().slice(0, 250);
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Converte os itens do carrinho + frete + cupom de desconto no array `items` da Orders API,
 * garantindo estritamente `sum(unit_price * quantity) === total_amount` até o último centavo,
 * sem valores zero ou negativos.
 */
export function buildMercadoPagoOrderItems(params: {
  orderNumber: string;
  items: MercadoPagoLineInput[];
  subtotalCents: number;
  discountCents: number;
  couponCode?: string | null;
  shippingCents: number;
  shippingMethodName?: string | null;
  totalCents: number;
}): MercadoPagoOrderItem[] {
  const {
    orderNumber,
    items,
    subtotalCents,
    discountCents,
    couponCode,
    shippingCents,
    shippingMethodName,
    totalCents,
  } = params;

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("A lista de itens do pedido não pode estar vazia.");
  }
  if (
    !Number.isInteger(subtotalCents) ||
    !Number.isInteger(discountCents) ||
    !Number.isInteger(shippingCents) ||
    !Number.isInteger(totalCents)
  ) {
    throw new Error("Valores monetários do pedido devem ser inteiros em centavos.");
  }
  if (subtotalCents < 0 || discountCents < 0 || shippingCents < 0 || totalCents <= 0) {
    throw new Error("Valores monetários do pedido inválidos para pagamento online.");
  }
  if (discountCents > subtotalCents) {
    throw new Error("O desconto não pode exceder o subtotal dos produtos.");
  }
  if (subtotalCents - discountCents + shippingCents !== totalCents) {
    throw new Error(
      `Inconsistência contábil no pedido: subtotal(${subtotalCents}) - desconto(${discountCents}) + frete(${shippingCents}) !== total(${totalCents}).`,
    );
  }

  let computedSubtotal = 0;
  let totalUnits = 0;
  for (const item of items) {
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      !Number.isInteger(item.unitPriceCents) ||
      item.unitPriceCents <= 0
    ) {
      throw new Error("Cada item deve ter quantidade >= 1 e preço unitário > 0.");
    }
    computedSubtotal += item.unitPriceCents * item.quantity;
    totalUnits += item.quantity;
  }

  if (computedSubtotal !== subtotalCents) {
    throw new Error(
      `Soma dos itens (${computedSubtotal}) difere do subtotal informado (${subtotalCents}).`,
    );
  }

  const shippingTitle = shippingMethodName?.trim()
    ? sanitizeTitle(`Frete — ${shippingMethodName.trim()}`, "Frete")
    : "Frete";

  const result: MercadoPagoOrderItem[] = [];
  const netProductsCents = subtotalCents - discountCents;

  if (discountCents === 0) {
    for (const item of items) {
      result.push({
        title: sanitizeTitle(item.title, "Produto Aroma Seu"),
        unit_price: formatCentsDecimal(item.unitPriceCents),
        quantity: item.quantity,
      });
    }
    if (shippingCents > 0) {
      result.push({
        title: shippingTitle,
        unit_price: formatCentsDecimal(shippingCents),
        quantity: 1,
      });
    }
  } else if (netProductsCents >= totalUnits) {
    // Cada unidade mantém ao menos R$ 0,01; o saldo líquido restante é distribuído
    // proporcionalmente pelo Método dos Maiores Restos usando aritmética inteira exata.
    const distributableNet = netProductsCents - totalUnits;
    const capacities = items.map((item) => item.unitPriceCents * item.quantity - item.quantity);
    const totalCapacity = subtotalCents - totalUnits;

    const allocated = new Array<number>(items.length).fill(0);

    if (distributableNet > 0 && totalCapacity > 0) {
      const bigDist = BigInt(distributableNet);
      const bigCapTotal = BigInt(totalCapacity);
      const remainders: Array<{ index: number; rem: bigint }> = [];
      let sumQuotients = 0;

      for (let i = 0; i < items.length; i++) {
        const prod = BigInt(capacities[i]) * bigDist;
        const q = Number(prod / bigCapTotal);
        const rem = prod % bigCapTotal;
        allocated[i] = q;
        sumQuotients += q;
        remainders.push({ index: i, rem });
      }

      const leftover = distributableNet - sumQuotients;
      remainders.sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.index - b.index));
      for (let k = 0; k < leftover; k++) {
        allocated[remainders[k].index] += 1;
      }
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const lineNetCents = item.quantity + allocated[i];
      const baseUnitCents = Math.floor(lineNetCents / item.quantity);
      const extraCentUnits = lineNetCents % item.quantity;
      const normalUnits = item.quantity - extraCentUnits;
      const baseTitle = sanitizeTitle(item.title, "Produto Aroma Seu");

      result.push({
        title: baseTitle,
        unit_price: formatCentsDecimal(baseUnitCents),
        quantity: normalUnits,
      });

      if (extraCentUnits > 0) {
        result.push({
          title: baseTitle,
          unit_price: formatCentsDecimal(baseUnitCents + 1),
          quantity: extraCentUnits,
        });
      }
    }

    if (shippingCents > 0) {
      result.push({
        title: shippingTitle,
        unit_price: formatCentsDecimal(shippingCents),
        quantity: 1,
      });
    }
  } else if (netProductsCents > 0) {
    // Caso extremo em que o saldo líquido dos produtos é menor que 1 centavo por unidade
    // (ex.: 4 unidades somando R$ 0,02 líquidos): consolida os produtos em 1 linha > 0.
    const summary = items.map((i) => `${i.quantity}x ${i.title}`).join(", ");
    const label = couponCode
      ? `Pedido ${orderNumber} — ${summary} (cupom ${couponCode})`
      : `Pedido ${orderNumber} — ${summary}`;
    result.push({
      title: sanitizeTitle(label, `Pedido ${orderNumber}`),
      unit_price: formatCentsDecimal(netProductsCents),
      quantity: 1,
    });

    if (shippingCents > 0) {
      result.push({
        title: shippingTitle,
        unit_price: formatCentsDecimal(shippingCents),
        quantity: 1,
      });
    }
  } else {
    // 100% de desconto nos produtos, cobrando exclusivamente o frete (> 0)
    result.push({
      title: shippingTitle,
      unit_price: formatCentsDecimal(shippingCents),
      quantity: 1,
    });
  }

  // Verificação matemática rígida: soma(unit_price * quantity) === totalCents
  let verifiedSumCents = 0;
  for (const outItem of result) {
    const unitCents = parseDecimalToCents(outItem.unit_price);
    if (unitCents <= 0 || !Number.isInteger(outItem.quantity) || outItem.quantity < 1) {
      throw new Error("Item inválido gerado para o Mercado Pago (valor ou quantidade <= 0).");
    }
    verifiedSumCents += unitCents * outItem.quantity;
  }

  if (verifiedSumCents !== totalCents) {
    throw new Error(
      `Divergência de centavos nos itens da Order (${verifiedSumCents} !== ${totalCents}).`,
    );
  }

  return result;
}

/**
 * Monta o payload oficial do `POST /v1/orders` (Checkout Pro) validando a soma ao centavo.
 */
export function buildMercadoPagoOrderPayload(params: {
  externalReference: string;
  orderNumber: string;
  orderAccessToken?: string | null;
  payerEmail: string;
  totalCents: number;
  items: MercadoPagoOrderItem[];
  siteUrl?: string;
  nodeEnv?: string;
  vercelEnv?: string;
}): MercadoPagoCreateOrderPayload {
  const totalAmount = formatCentsDecimal(params.totalCents);
  const itemsSumCents = params.items.reduce(
    (sum, item) => sum + parseDecimalToCents(item.unit_price) * item.quantity,
    0,
  );

  if (itemsSumCents !== params.totalCents || formatCentsDecimal(itemsSumCents) !== totalAmount) {
    throw new Error(
      `Soma dos itens (${formatCentsDecimal(itemsSumCents)}) difere de total_amount (${totalAmount}).`,
    );
  }

  const baseUrl = resolveMercadoPagoSiteUrl({
    siteUrl: params.siteUrl,
    nodeEnv: params.nodeEnv,
    vercelEnv: params.vercelEnv,
  });

  const cleanOrderNumber = params.orderNumber.trim();
  const cleanEmail = params.payerEmail.trim().toLowerCase();

  return {
    type: "online",
    processing_mode: "manual",
    capture_mode: "automatic_async",
    total_amount: totalAmount,
    external_reference: params.externalReference.trim(),
    expiration_time: "P1D",
    description: `Pedido Aroma Seu #${cleanOrderNumber}`,
    payer: {
      email: cleanEmail,
    },
    items: params.items,
    config: {
      online: {
        success_url: buildOrderReturnUrl(
          baseUrl,
          cleanOrderNumber,
          "sucesso",
          params.orderAccessToken,
        ),
        failure_url: buildOrderReturnUrl(
          baseUrl,
          cleanOrderNumber,
          "falha",
          params.orderAccessToken,
        ),
        pending_url: buildOrderReturnUrl(
          baseUrl,
          cleanOrderNumber,
          "pendente",
          params.orderAccessToken,
        ),
        auto_return: "approved",
      },
    },
  };
}

/**
 * Gera um `X-Idempotency-Key` determinístico (UUID v5 RFC 4122 válido) vinculado ao pedido.
 */
export async function deriveOrderIdempotencyKey(orderSeed: string): Promise<string> {
  const normalized = `aromaseu:mp-order:${orderSeed.trim().toLowerCase()}`;
  const nameBytes = new TextEncoder().encode(normalized);

  const combined = new Uint8Array(UUID_V5_NAMESPACE_BYTES.length + nameBytes.length);
  combined.set(UUID_V5_NAMESPACE_BYTES, 0);
  combined.set(nameBytes, UUID_V5_NAMESPACE_BYTES.length);

  const hashBuffer = await crypto.subtle.digest("SHA-1", combined);
  const bytes = new Uint8Array(hashBuffer).slice(0, 16);

  // RFC 4122 version 5 (0101xxxx) e variant 1 (10xxxxxx)
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

/**
 * Mapeia os status oficiais da API de Orders do Mercado Pago (`/v1/orders`)
 * para os status internos da tabela `orders`.
 *
 * Atenção especial: o Mercado Pago usa `canceled` (com um único `l`) na API de Orders,
 * enquanto o enum interno do banco de dados usa `cancelled` (com dois `l`).
 */
export function mapMercadoPagoOrderStatus(params: {
  mpStatus: string;
  mpStatusDetail?: string | null;
  currentOrderStatus?: OrderStatus;
  currentPaymentStatus?: PaymentStatus;
}): MappedMercadoPagoOrderState {
  const status = params.mpStatus.trim().toLowerCase();
  const currentOrderStatus = params.currentOrderStatus ?? "pending_payment";
  const currentPaymentStatus = params.currentPaymentStatus ?? "pending";

  if (status === "processed") {
    const nextOrderStatus: OrderStatus = PROGRESSED_FULFILLMENT_STATUSES.has(currentOrderStatus)
      ? currentOrderStatus
      : "paid";

    return {
      category: "paid",
      orderStatus: nextOrderStatus,
      paymentStatus: "approved",
      shouldDeductStock: true,
      shouldRestoreStock: false,
    };
  }

  if (status === "created" || status === "processing" || status === "action_required") {
    if (currentPaymentStatus === "approved") {
      return {
        category: "pending",
        orderStatus: currentOrderStatus,
        paymentStatus: currentPaymentStatus,
        shouldDeductStock: false,
        shouldRestoreStock: false,
      };
    }

    return {
      category: "pending",
      orderStatus: "pending_payment",
      paymentStatus: "pending",
      shouldDeductStock: false,
      shouldRestoreStock: false,
    };
  }

  if (status === "canceled" || status === "cancelled") {
    return {
      category: "cancelled",
      orderStatus: "cancelled",
      paymentStatus: "cancelled",
      shouldDeductStock: false,
      shouldRestoreStock: true,
    };
  }

  if (status === "failed") {
    return {
      category: "failed",
      orderStatus: "cancelled",
      paymentStatus: "rejected",
      shouldDeductStock: false,
      shouldRestoreStock: true,
    };
  }

  if (status === "refunded" || status === "charged_back") {
    return {
      category: "refunded",
      orderStatus: "refunded",
      paymentStatus: "refunded",
      shouldDeductStock: false,
      shouldRestoreStock: true,
    };
  }

  return {
    category: "unknown",
    orderStatus: currentOrderStatus,
    paymentStatus: currentPaymentStatus,
    shouldDeductStock: false,
    shouldRestoreStock: false,
  };
}

/**
 * Extrai o método de pagamento interno (`pix` | `credit_card` | `null`) e o ID da transação
 * principal a partir de `transactions.payments` retornado por `GET /v1/orders/{id}`.
 */
export function extractOrderPaymentMetadata(
  payments: MercadoPagoOrderPaymentTransaction[] | null | undefined,
): {
  paymentMethod: PaymentMethod | null;
  primaryPaymentId: string | null;
} {
  if (!Array.isArray(payments) || payments.length === 0) {
    return { paymentMethod: null, primaryPaymentId: null };
  }

  const preferred =
    payments.find((p) => p.status?.toLowerCase() === "processed") ??
    payments[payments.length - 1] ??
    payments[0];

  const methodId = preferred?.paymentMethodId?.toLowerCase() ?? null;
  const methodType = preferred?.paymentMethodType?.toLowerCase() ?? null;

  let paymentMethod: PaymentMethod | null = null;
  if (methodId === "pix" || methodType === "pix" || methodType === "bank_transfer") {
    paymentMethod = "pix";
  } else if (methodType === "credit_card") {
    paymentMethod = "credit_card";
  }

  return {
    paymentMethod,
    primaryPaymentId: preferred?.id ? String(preferred.id) : null,
  };
}

function redactSensitiveText(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[EMAIL_REDACTED]")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF_REDACTED]");
}

/**
 * Normaliza e sanitiza o array `errors` (ou `cause`) retornado pela API do Mercado Pago,
 * garantindo que tokens, CPFs ou e-mails jamais vazem para os logs.
 */
export function sanitizeMercadoPagoErrors(rawBody: unknown): MercadoPagoApiErrorItem[] {
  if (!rawBody || typeof rawBody !== "object") {
    return [];
  }

  const obj = rawBody as Record<string, unknown>;

  if (Array.isArray(obj.errors)) {
    return obj.errors.map((entry) => {
      if (!entry || typeof entry !== "object") {
        return { message: redactSensitiveText(String(entry)) };
      }
      const item = entry as Record<string, unknown>;
      const code = typeof item.code === "string" ? item.code : undefined;
      const message =
        typeof item.message === "string"
          ? redactSensitiveText(item.message)
          : typeof item.description === "string"
            ? redactSensitiveText(item.description)
            : "Erro retornado pela Orders API";
      const details = Array.isArray(item.details)
        ? item.details.map((d) => redactSensitiveText(String(d)))
        : undefined;

      return {
        ...(code ? { code } : {}),
        message,
        ...(details && details.length > 0 ? { details } : {}),
      };
    });
  }

  if (Array.isArray(obj.cause)) {
    return obj.cause.map((entry) => {
      if (!entry || typeof entry !== "object") {
        return { message: redactSensitiveText(String(entry)) };
      }
      const item = entry as Record<string, unknown>;
      const code = item.code !== undefined ? String(item.code) : undefined;
      const message =
        typeof item.description === "string"
          ? redactSensitiveText(item.description)
          : typeof item.message === "string"
            ? redactSensitiveText(item.message)
            : "Erro de validação no Mercado Pago";
      return {
        ...(code ? { code } : {}),
        message,
      };
    });
  }

  if (typeof obj.message === "string" && obj.message.trim().length > 0) {
    return [
      {
        ...(typeof obj.error === "string" ? { code: obj.error } : {}),
        message: redactSensitiveText(obj.message),
      },
    ];
  }

  return [];
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Valida a assinatura HMAC-SHA256 do header `x-signature` do Mercado Pago usando Web Crypto API.
 * Template oficial: `id:${dataId.toLowerCase()};request-id:${xRequestId};ts:${ts};`
 * Importante: IDs alfanuméricos da Orders API (`ORD01...`) DEVEM ser convertidos para minúsculas no manifest.
 */
export async function verifyMercadoPagoWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
}): Promise<boolean> {
  const { xSignature, xRequestId, dataId, secret } = params;
  const cleanSecret = secret.trim();
  if (!xSignature || !cleanSecret) return false;

  let ts: string | null = null;
  let v1: string | null = null;

  for (const part of xSignature.split(",")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key === "ts") ts = val;
    if (key === "v1") v1 = val;
  }

  if (!ts || !v1 || !/^[a-f0-9]{64}$/i.test(v1)) {
    return false;
  }

  const normalizedDataId = dataId?.trim().toLowerCase() ?? "";
  const normalizedRequestId = xRequestId?.trim() ?? "";

  let manifest = "";
  if (normalizedDataId.length > 0) {
    manifest += `id:${normalizedDataId};`;
  }
  if (normalizedRequestId.length > 0) {
    manifest += `request-id:${normalizedRequestId};`;
  }
  manifest += `ts:${ts};`;

  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(cleanSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    encoder.encode(manifest),
  );

  const computedHex = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return timingSafeEqualHex(computedHex, v1.toLowerCase());
}
