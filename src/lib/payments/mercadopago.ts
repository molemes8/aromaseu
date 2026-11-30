import "server-only";

import { SITE_URL } from "@/lib/constants";

const MP_API_BASE = "https://api.mercadopago.com";
const MP_TIMEOUT_MS = 10000;

export interface MercadoPagoLineInput {
  id: string;
  title: string;
  quantity: number;
  unitPriceCents: number;
}

interface MercadoPagoPreferenceItem {
  id: string;
  title: string;
  quantity: number;
  currency_id: "BRL";
  unit_price: number;
}

export interface MercadoPagoPreferenceResponse {
  preferenceId: string;
  checkoutUrl: string;
}

export interface MercadoPagoPaymentDetails {
  id: string;
  status: string;
  statusDetail: string | null;
  externalReference: string | null;
  transactionAmount: number;
  paymentTypeId: string | null;
  paymentMethodId: string | null;
}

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

/**
 * Monta os itens enviados ao Mercado Pago garantindo que a soma exata em centavos
 * corresponda ao `totalCents` do pedido sem centavo perdido por arredondamento.
 */
export function buildMercadoPagoItems(params: {
  orderNumber: string;
  items: MercadoPagoLineInput[];
  subtotalCents: number;
  discountCents: number;
  couponCode: string | null;
  shippingCents: number;
  shippingMethodName: string;
  totalCents: number;
}): MercadoPagoPreferenceItem[] {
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

  const mpItems: MercadoPagoPreferenceItem[] = [];
  const netProductsCents = subtotalCents - discountCents;

  if (discountCents === 0) {
    for (const item of items) {
      mpItems.push({
        id: item.id,
        title: item.title.slice(0, 250),
        quantity: item.quantity,
        currency_id: "BRL",
        unit_price: Number((item.unitPriceCents / 100).toFixed(2)),
      });
    }
    if (shippingCents > 0) {
      mpItems.push({
        id: "shipping",
        title: `Entrega: ${shippingMethodName}`.slice(0, 250),
        quantity: 1,
        currency_id: "BRL",
        unit_price: Number((shippingCents / 100).toFixed(2)),
      });
    }
  } else if (netProductsCents > 0) {
    // Rateia o desconto proporcionalmente por linha (quantity: 1 por linha evita perda de centavos)
    let remainingDiscount = discountCents;
    const adjustedLines: Array<{ id: string; title: string; netCents: number }> = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const lineTotal = item.unitPriceCents * item.quantity;
      const isLast = i === items.length - 1;
      const share = isLast
        ? remainingDiscount
        : Math.min(remainingDiscount, Math.round((lineTotal * discountCents) / subtotalCents));
      remainingDiscount -= share;

      const label =
        item.quantity > 1 ? `${item.quantity}x ${item.title}` : item.title;
      adjustedLines.push({
        id: item.id,
        title: couponCode ? `${label} (cupom ${couponCode})` : label,
        netCents: lineTotal - share,
      });
    }

    const allPositive = adjustedLines.every((l) => l.netCents > 0);
    if (allPositive) {
      for (const line of adjustedLines) {
        mpItems.push({
          id: line.id,
          title: line.title.slice(0, 250),
          quantity: 1,
          currency_id: "BRL",
          unit_price: Number((line.netCents / 100).toFixed(2)),
        });
      }
    } else {
      // Fallback consolidado quando o desconto zera algum item individual
      const summary = items.map((i) => `${i.quantity}x ${i.title}`).join(", ");
      const title = couponCode
        ? `Pedido ${orderNumber} — ${summary} (cupom ${couponCode})`
        : `Pedido ${orderNumber} — ${summary}`;
      mpItems.push({
        id: orderNumber,
        title: title.slice(0, 250),
        quantity: 1,
        currency_id: "BRL",
        unit_price: Number((netProductsCents / 100).toFixed(2)),
      });
    }

    if (shippingCents > 0) {
      mpItems.push({
        id: "shipping",
        title: `Entrega: ${shippingMethodName}`.slice(0, 250),
        quantity: 1,
        currency_id: "BRL",
        unit_price: Number((shippingCents / 100).toFixed(2)),
      });
    }
  } else {
    // 100% de desconto nos produtos, restando apenas o frete
    const title = couponCode
      ? `Pedido ${orderNumber} (cupom ${couponCode}) + Entrega: ${shippingMethodName}`
      : `Pedido ${orderNumber} + Entrega: ${shippingMethodName}`;
    mpItems.push({
      id: orderNumber,
      title: title.slice(0, 250),
      quantity: 1,
      currency_id: "BRL",
      unit_price: Number((totalCents / 100).toFixed(2)),
    });
  }

  const computedCents = mpItems.reduce(
    (sum, item) => sum + Math.round(item.unit_price * 100) * item.quantity,
    0,
  );
  if (computedCents !== totalCents) {
    throw new Error(
      `Divergência de centavos ao montar preferência (${computedCents} !== ${totalCents}).`,
    );
  }

  return mpItems;
}

export async function createMercadoPagoPreference(params: {
  orderId: string;
  orderNumber: string;
  accessToken: string;
  idempotencyKey: string;
  customerName: string;
  customerEmail: string;
  customerCpf: string;
  items: MercadoPagoPreferenceItem[];
}): Promise<MercadoPagoPreferenceResponse> {
  const mpAccessToken = getMercadoPagoAccessToken();
  if (!mpAccessToken) {
    throw new Error("MERCADO_PAGO_ACCESS_TOKEN não configurado.");
  }

  const baseUrl = SITE_URL.replace(/\/+$/, "");
  const isHttps = baseUrl.startsWith("https://");
  const orderBasePath = `${baseUrl}/pedido/${encodeURIComponent(params.orderNumber)}?token=${encodeURIComponent(params.accessToken)}`;

  const nameParts = params.customerName.trim().split(/\s+/);
  const firstName = nameParts[0] ?? params.customerName;
  const lastName = nameParts.slice(1).join(" ") || firstName;

  const payload: Record<string, unknown> = {
    external_reference: params.orderId,
    statement_descriptor: "AROMA SEU",
    items: params.items,
    payer: {
      name: firstName,
      surname: lastName,
      email: params.customerEmail,
      identification: {
        type: "CPF",
        number: params.customerCpf,
      },
    },
    back_urls: {
      success: `${orderBasePath}&retorno=aprovado`,
      pending: `${orderBasePath}&retorno=pendente`,
      failure: `${orderBasePath}&retorno=falha`,
    },
    ...(isHttps
      ? {
          auto_return: "approved",
          notification_url: `${baseUrl}/api/webhooks/mercadopago`,
        }
      : {}),
  };

  const response = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${mpAccessToken}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": params.idempotencyKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(MP_TIMEOUT_MS),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => null)) as {
    id?: string;
    init_point?: string;
    sandbox_init_point?: string;
    message?: string;
  } | null;

  if (!response.ok || !data?.id || !data?.init_point) {
    throw new Error(
      `Mercado Pago retornou erro (${response.status}): ${data?.message ?? "falha ao criar preferência"}`,
    );
  }

  return {
    preferenceId: data.id,
    checkoutUrl: data.init_point,
  };
}

export async function getMercadoPagoPayment(
  paymentId: string,
): Promise<MercadoPagoPaymentDetails | null> {
  const mpAccessToken = getMercadoPagoAccessToken();
  if (!mpAccessToken) {
    throw new Error("MERCADO_PAGO_ACCESS_TOKEN não configurado.");
  }

  const response = await fetch(
    `${MP_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${mpAccessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(MP_TIMEOUT_MS),
      cache: "no-store",
    },
  );

  if (response.status === 404) {
    return null;
  }

  const data = (await response.json().catch(() => null)) as {
    id?: number | string;
    status?: string;
    status_detail?: string;
    external_reference?: string;
    transaction_amount?: number;
    payment_type_id?: string;
    payment_method_id?: string;
  } | null;

  if (!response.ok || !data || data.id === undefined || typeof data.status !== "string") {
    throw new Error(`Erro ao consultar pagamento ${paymentId} no Mercado Pago (${response.status}).`);
  }

  return {
    id: String(data.id),
    status: data.status,
    statusDetail: data.status_detail ?? null,
    externalReference: data.external_reference ?? null,
    transactionAmount: Number(data.transaction_amount ?? 0),
    paymentTypeId: data.payment_type_id ?? null,
    paymentMethodId: data.payment_method_id ?? null,
  };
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
 * Template oficial: `id:${dataId};request-id:${xRequestId};ts:${ts};`
 */
export async function verifyMercadoPagoWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
}): Promise<boolean> {
  const { xSignature, xRequestId, dataId, secret } = params;
  if (!xSignature || !secret) return false;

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

  let manifest = "";
  if (dataId) {
    manifest += `id:${dataId.toLowerCase()};`;
  }
  if (xRequestId) {
    manifest += `request-id:${xRequestId};`;
  }
  manifest += `ts:${ts};`;

  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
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
