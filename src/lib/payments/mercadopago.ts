import "server-only";

import {
  buildMercadoPagoOrderItems,
  buildMercadoPagoOrderPayload,
  deriveOrderIdempotencyKey,
  extractOrderPaymentMetadata,
  formatCentsDecimal,
  mapMercadoPagoOrderStatus,
  parseDecimalToCents,
  resolveMercadoPagoSiteUrl,
  sanitizeMercadoPagoErrors,
  verifyMercadoPagoWebhookSignature,
  type MappedMercadoPagoOrderState,
  type MappedOrderCategory,
  type MercadoPagoApiErrorItem,
  type MercadoPagoCreatedOrder,
  type MercadoPagoCreateOrderPayload,
  type MercadoPagoLineInput,
  type MercadoPagoOrderDetails,
  type MercadoPagoOrderItem,
  type MercadoPagoOrderPaymentTransaction,
} from "./mercadopago-orders";

export {
  buildMercadoPagoOrderItems,
  buildMercadoPagoOrderPayload,
  deriveOrderIdempotencyKey,
  extractOrderPaymentMetadata,
  formatCentsDecimal,
  mapMercadoPagoOrderStatus,
  parseDecimalToCents,
  resolveMercadoPagoSiteUrl,
  sanitizeMercadoPagoErrors,
  verifyMercadoPagoWebhookSignature,
  type MappedMercadoPagoOrderState,
  type MappedOrderCategory,
  type MercadoPagoApiErrorItem,
  type MercadoPagoCreatedOrder,
  type MercadoPagoCreateOrderPayload,
  type MercadoPagoLineInput,
  type MercadoPagoOrderDetails,
  type MercadoPagoOrderItem,
  type MercadoPagoOrderPaymentTransaction,
};

const MP_API_BASE = "https://api.mercadopago.com";
const MP_TIMEOUT_MS = 10000;

export function getMercadoPagoAccessToken(): string | null {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim();
  return token && token.length > 0 ? token : null;
}

export function isMercadoPagoConfigured(): boolean {
  return getMercadoPagoAccessToken() !== null;
}

export function getMercadoPagoWebhookSecret(): string | null {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim();
  return secret && secret.length > 0 ? secret : null;
}

interface RawMercadoPagoPaymentNode {
  id?: string | number;
  status?: string;
  status_detail?: string;
  amount?: string | number;
  paid_amount?: string | number;
  payment_method?: {
    id?: string;
    type?: string;
  };
}

interface RawMercadoPagoOrderResponse {
  id?: string | number;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string | number;
  total_paid_amount?: string | number;
  checkout_url?: string;
  type_response?: {
    checkout_url?: string;
  };
  transactions?: {
    payments?: RawMercadoPagoPaymentNode[];
  };
  errors?: unknown[];
  cause?: unknown[];
  error?: string;
  message?: string;
}

/**
 * Cria uma Order (Checkout Pro) na API oficial `POST https://api.mercadopago.com/v1/orders`.
 */
export async function createMercadoPagoOrder(params: {
  orderId: string;
  orderNumber: string;
  orderAccessToken: string;
  customerEmail: string;
  totalCents: number;
  items: MercadoPagoOrderItem[];
}): Promise<MercadoPagoCreatedOrder> {
  const mpAccessToken = getMercadoPagoAccessToken();
  if (!mpAccessToken) {
    throw new Error("MERCADO_PAGO_ACCESS_TOKEN não configurado.");
  }

  const idempotencyHeader = await deriveOrderIdempotencyKey(params.orderId);
  const payload = buildMercadoPagoOrderPayload({
    externalReference: params.orderId,
    orderNumber: params.orderNumber,
    orderAccessToken: params.orderAccessToken,
    payerEmail: params.customerEmail,
    totalCents: params.totalCents,
    items: params.items,
  });

  const response = await fetch(`${MP_API_BASE}/v1/orders`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${mpAccessToken}`,
      "X-Idempotency-Key": idempotencyHeader,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(MP_TIMEOUT_MS),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => null)) as RawMercadoPagoOrderResponse | null;
  const createdId = data?.id !== undefined && data?.id !== null ? String(data.id).trim() : "";
  const checkoutUrl = (data?.checkout_url ?? data?.type_response?.checkout_url ?? "").trim();

  if (!response.ok || !createdId || !checkoutUrl) {
    const errors = sanitizeMercadoPagoErrors(data);
    console.error("[mercadopago/orders] Erro ao criar Order no Mercado Pago:", {
      operation: "POST /v1/orders",
      orderNumber: params.orderNumber,
      status: response.status,
      errors,
    });
    const firstMsg = errors[0]?.message ?? "falha ao criar order de pagamento";
    throw new Error(`Mercado Pago retornou erro (${response.status}): ${firstMsg}`);
  }

  return {
    orderId: createdId,
    checkoutUrl,
    status: typeof data?.status === "string" ? data.status : null,
  };
}

/**
 * Consulta o estado autoritativo de uma Order em `GET https://api.mercadopago.com/v1/orders/{id}`.
 */
export async function getMercadoPagoOrder(
  mpOrderId: string,
): Promise<MercadoPagoOrderDetails | null> {
  const mpAccessToken = getMercadoPagoAccessToken();
  if (!mpAccessToken) {
    throw new Error("MERCADO_PAGO_ACCESS_TOKEN não configurado.");
  }

  const cleanId = mpOrderId.trim();
  if (!cleanId) {
    return null;
  }

  const response = await fetch(`${MP_API_BASE}/v1/orders/${encodeURIComponent(cleanId)}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${mpAccessToken}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(MP_TIMEOUT_MS),
    cache: "no-store",
  });

  if (response.status === 404) {
    return null;
  }

  const data = (await response.json().catch(() => null)) as RawMercadoPagoOrderResponse | null;

  if (
    !response.ok ||
    !data ||
    data.id === undefined ||
    data.id === null ||
    typeof data.status !== "string" ||
    data.total_amount === undefined ||
    data.total_amount === null
  ) {
    const errors = sanitizeMercadoPagoErrors(data);
    console.error("[mercadopago/orders] Erro ao consultar Order no Mercado Pago:", {
      operation: "GET /v1/orders/{id}",
      mpOrderId: cleanId,
      status: response.status,
      errors,
    });
    throw new Error(`Erro ao consultar Order ${cleanId} no Mercado Pago (${response.status}).`);
  }

  const rawPayments = Array.isArray(data.transactions?.payments)
    ? data.transactions.payments
    : [];

  const payments: MercadoPagoOrderPaymentTransaction[] = rawPayments
    .filter((p): p is RawMercadoPagoPaymentNode => Boolean(p && typeof p === "object"))
    .map((p) => ({
      id: p.id !== undefined && p.id !== null ? String(p.id) : "",
      status: typeof p.status === "string" ? p.status : null,
      statusDetail: typeof p.status_detail === "string" ? p.status_detail : null,
      amount: p.amount !== undefined && p.amount !== null ? String(p.amount) : null,
      paidAmount:
        p.paid_amount !== undefined && p.paid_amount !== null ? String(p.paid_amount) : null,
      paymentMethodId:
        typeof p.payment_method?.id === "string" ? p.payment_method.id : null,
      paymentMethodType:
        typeof p.payment_method?.type === "string" ? p.payment_method.type : null,
    }));

  const normalizedTotalAmount = formatCentsDecimal(parseDecimalToCents(data.total_amount));
  const normalizedPaidAmount =
    data.total_paid_amount !== undefined && data.total_paid_amount !== null
      ? formatCentsDecimal(parseDecimalToCents(data.total_paid_amount))
      : null;

  return {
    id: String(data.id).trim(),
    status: data.status.trim(),
    statusDetail: typeof data.status_detail === "string" ? data.status_detail.trim() : null,
    externalReference:
      typeof data.external_reference === "string" ? data.external_reference.trim() : null,
    totalAmount: normalizedTotalAmount,
    totalPaidAmount: normalizedPaidAmount,
    checkoutUrl:
      typeof data.checkout_url === "string"
        ? data.checkout_url.trim()
        : typeof data.type_response?.checkout_url === "string"
          ? data.type_response.checkout_url.trim()
          : null,
    payments,
  };
}
