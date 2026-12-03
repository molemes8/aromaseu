import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";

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
} from "../mercadopago-orders.ts";

function sumOrderItemsCents(
  items: Array<{ unit_price: string; quantity: number }>,
): number {
  return items.reduce(
    (acc, item) => acc + parseDecimalToCents(item.unit_price) * item.quantity,
    0,
  );
}

describe("Mercado Pago Orders API — Cálculo exato de items, frete, cupom e payload", () => {
  it("monta pedido simples sem desconto e sem frete com strings decimais de 2 casas", () => {
    const items = buildMercadoPagoOrderItems({
      orderNumber: "AS-00001",
      items: [
        {
          id: "var-1",
          title: "Difusor de Varetas — 250 ml",
          quantity: 1,
          unitPriceCents: 8990,
        },
      ],
      subtotalCents: 8990,
      discountCents: 0,
      couponCode: null,
      shippingCents: 0,
      shippingMethodName: "Retirada no Ateliê",
      totalCents: 8990,
    });

    assert.deepEqual(items, [
      {
        title: "Difusor de Varetas — 250 ml",
        unit_price: "89.90",
        quantity: 1,
      },
    ]);
    assert.equal(sumOrderItemsCents(items), 8990);
  });

  it("inclui frete pago (> 0) como item dedicado e bate exatamente com total_amount", () => {
    const items = buildMercadoPagoOrderItems({
      orderNumber: "AS-00002",
      items: [
        { title: "Difusor de Varetas — Lavanda — 250ml", quantity: 2, unitPriceCents: 8990 },
        { title: "Aromatizador para Carro — 10ml", quantity: 1, unitPriceCents: 3490 },
      ],
      subtotalCents: 21470,
      discountCents: 0,
      couponCode: null,
      shippingCents: 2450,
      shippingMethodName: "Correios SEDEX",
      totalCents: 23920,
    });

    assert.equal(items.length, 3);
    assert.deepEqual(items[2], {
      title: "Frete — Correios SEDEX",
      unit_price: "24.50",
      quantity: 1,
    });
    assert.equal(sumOrderItemsCents(items), 23920);
    assert.equal(formatCentsDecimal(sumOrderItemsCents(items)), "239.20");
  });

  it("divide linha com quantity > 1 quando o desconto de cupom não divide exato por unidade", () => {
    // 3 x R$ 89,90 = R$ 269,70; desconto R$ 10,00 => líquido produtos R$ 259,70 (25970 / 3 = 8656 resto 2)
    // + frete R$ 22,45 => total R$ 282,15 (28215 centavos)
    const items = buildMercadoPagoOrderItems({
      orderNumber: "AS-00003",
      items: [
        {
          title: "Difusor de Varetas — 250 ml",
          quantity: 3,
          unitPriceCents: 8990,
        },
      ],
      subtotalCents: 26970,
      discountCents: 1000,
      couponCode: "BEMVINDO10",
      shippingCents: 2245,
      shippingMethodName: "PAC",
      totalCents: 28215,
    });

    assert.deepEqual(items, [
      {
        title: "Difusor de Varetas — 250 ml",
        unit_price: "86.56",
        quantity: 1,
      },
      {
        title: "Difusor de Varetas — 250 ml",
        unit_price: "86.57",
        quantity: 2,
      },
      {
        title: "Frete — PAC",
        unit_price: "22.45",
        quantity: 1,
      },
    ]);
    assert.equal(sumOrderItemsCents(items), 28215);
  });

  it("rateia cupom percentual quebrado entre múltiplos itens e frete sem perder 1 centavo", () => {
    const rawItems = [
      { title: "Home Spray — Bambu — 500ml", quantity: 3, unitPriceCents: 3333 }, // 9999
      { title: "Água de Lençóis — Alecrim — 250ml", quantity: 2, unitPriceCents: 4790 }, // 9580
      { title: "Carro — Baunilha — 10ml", quantity: 4, unitPriceCents: 1999 }, // 7996
    ];
    const subtotalCents = 9999 + 9580 + 7996; // 27575
    const discountCents = Math.round(subtotalCents * 0.13); // 3585
    const shippingCents = 1873;
    const totalCents = subtotalCents - discountCents + shippingCents; // 25863

    const mpItems = buildMercadoPagoOrderItems({
      orderNumber: "AS-00004",
      items: rawItems,
      subtotalCents,
      discountCents,
      couponCode: "AROMA13",
      shippingCents,
      shippingMethodName: "Jadlog",
      totalCents,
    });

    for (const item of mpItems) {
      assert.match(item.unit_price, /^\d+\.\d{2}$/);
      assert.ok(parseDecimalToCents(item.unit_price) > 0);
      assert.ok(Number.isInteger(item.quantity) && item.quantity >= 1);
    }
    assert.equal(sumOrderItemsCents(mpItems), totalCents);
  });

  it("evita valores zero ou negativos quando o desconto quase zera múltiplas unidades ou é 100% nos produtos", () => {
    // 4 unidades somando apenas R$ 0,02 líquidos + frete R$ 15,00 = R$ 15,02
    const almostFree = buildMercadoPagoOrderItems({
      orderNumber: "AS-00005",
      items: [{ title: "Home Spray — 250ml", quantity: 4, unitPriceCents: 2500 }],
      subtotalCents: 10000,
      discountCents: 9998,
      couponCode: "VIP9998",
      shippingCents: 1500,
      shippingMethodName: "Entrega Local",
      totalCents: 1502,
    });

    assert.equal(sumOrderItemsCents(almostFree), 1502);
    assert.ok(almostFree.every((i) => parseDecimalToCents(i.unit_price) > 0));

    // 100% de desconto nos produtos, pagando apenas o frete R$ 19,90
    const onlyShipping = buildMercadoPagoOrderItems({
      orderNumber: "AS-00006",
      items: [{ title: "Difusor — 250ml", quantity: 1, unitPriceCents: 8990 }],
      subtotalCents: 8990,
      discountCents: 8990,
      couponCode: "CORTESIA",
      shippingCents: 1990,
      shippingMethodName: "SEDEX",
      totalCents: 1990,
    });

    assert.deepEqual(onlyShipping, [
      {
        title: "Frete — SEDEX",
        unit_price: "19.90",
        quantity: 1,
      },
    ]);
    assert.equal(sumOrderItemsCents(onlyShipping), 1990);
  });

  it("gera payload estritamente aderente ao contrato POST /v1/orders e higieniza NEXT_PUBLIC_SITE_URL", async () => {
    const orderId = "550e8400-e29b-41d4-a716-446655440000";
    const accessToken = "123e4567-e89b-12d3-a456-426614174000";
    const items = buildMercadoPagoOrderItems({
      orderNumber: "AS-00042",
      items: [{ title: "Difusor de Varetas — 250 ml", quantity: 1, unitPriceCents: 8990 }],
      subtotalCents: 8990,
      discountCents: 0,
      shippingCents: 0,
      totalCents: 8990,
    });

    // Em produção, mesmo que NEXT_PUBLIC_SITE_URL contenha espaços ou localhost, usa o domínio público HTTPS
    assert.equal(
      resolveMercadoPagoSiteUrl({
        siteUrl: "  http://localhost:3000/  ",
        nodeEnv: "production",
      }),
      "https://aromaseu.vercel.app",
    );
    assert.equal(
      resolveMercadoPagoSiteUrl({
        siteUrl: "  https://loja.aromaseu.com.br/// \n",
        nodeEnv: "production",
      }),
      "https://loja.aromaseu.com.br",
    );

    const payload = buildMercadoPagoOrderPayload({
      externalReference: orderId,
      orderNumber: "AS-00042",
      orderAccessToken: accessToken,
      payerEmail: "  Cliente@Email.com ",
      totalCents: 8990,
      items,
      siteUrl: "  https://aromaseu.vercel.app/ ",
      nodeEnv: "production",
    });

    assert.equal(payload.type, "online");
    assert.equal(payload.processing_mode, "manual");
    assert.equal(payload.capture_mode, "automatic_async");
    assert.equal(payload.total_amount, "89.90");
    assert.equal(payload.external_reference, orderId);
    assert.equal(payload.expiration_time, "P1D");
    assert.equal(payload.description, "Pedido Aroma Seu #AS-00042");
    assert.deepEqual(payload.payer, { email: "cliente@email.com" });
    assert.equal(payload.config.online.auto_return, "approved");
    assert.equal(
      payload.config.online.success_url,
      `https://aromaseu.vercel.app/pedido/AS-00042?token=${accessToken}&pagamento=sucesso`,
    );
    assert.equal(
      payload.config.online.failure_url,
      `https://aromaseu.vercel.app/pedido/AS-00042?token=${accessToken}&pagamento=falha`,
    );
    assert.equal(
      payload.config.online.pending_url,
      `https://aromaseu.vercel.app/pedido/AS-00042?token=${accessToken}&pagamento=pendente`,
    );

    // X-Idempotency-Key determinístico e UUID v5 válido
    const key1 = await deriveOrderIdempotencyKey(orderId);
    const key2 = await deriveOrderIdempotencyKey(orderId);
    const keyOther = await deriveOrderIdempotencyKey("660e8400-e29b-41d4-a716-446655440000");

    assert.equal(key1, key2);
    assert.notEqual(key1, keyOther);
    assert.match(
      key1,
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("sanitiza logs de erro da Orders API removendo token, CPF e e-mail", () => {
    const sanitized = sanitizeMercadoPagoErrors({
      errors: [
        {
          code: "invalid_payer",
          message: "Invalid email cliente@dominio.com for CPF 123.456.789-01 with Bearer APP_USR-secret-token",
          details: ["payer.email: cliente@dominio.com"],
        },
      ],
    });

    assert.equal(sanitized.length, 1);
    assert.equal(sanitized[0].code, "invalid_payer");
    assert.ok(!sanitized[0].message.includes("cliente@dominio.com"));
    assert.ok(!sanitized[0].message.includes("123.456.789-01"));
    assert.ok(!sanitized[0].message.includes("APP_USR-secret-token"));
    assert.ok(!sanitized[0].details?.[0].includes("cliente@dominio.com"));
  });
});

describe("Mercado Pago Orders API — Mapeamento de todos os status oficiais", () => {
  it("mapeia `processed` (accredited e partially_refunded) para pago e preserva status logísticos avançados", () => {
    const paidFromPending = mapMercadoPagoOrderStatus({
      mpStatus: "processed",
      mpStatusDetail: "accredited",
      currentOrderStatus: "pending_payment",
      currentPaymentStatus: "pending",
    });

    assert.deepEqual(paidFromPending, {
      category: "paid",
      orderStatus: "paid",
      paymentStatus: "approved",
      shouldDeductStock: true,
      shouldRestoreStock: false,
    });

    const partialRefundStillPaid = mapMercadoPagoOrderStatus({
      mpStatus: "processed",
      mpStatusDetail: "partially_refunded",
      currentOrderStatus: "shipped",
      currentPaymentStatus: "approved",
    });

    assert.equal(partialRefundStillPaid.orderStatus, "shipped");
    assert.equal(partialRefundStillPaid.paymentStatus, "approved");
    assert.equal(partialRefundStillPaid.shouldDeductStock, true);
  });

  it("mapeia todos os status pendentes (`created`, `processing`, `action_required`) sem regredir pedidos já aprovados", () => {
    const pendingCases: Array<[string, string]> = [
      ["created", "created"],
      ["processing", "in_process"],
      ["processing", "in_review"],
      ["action_required", "waiting_payment"],
      ["action_required", "waiting_transfer"],
      ["action_required", "waiting_capture"],
      ["action_required", "waiting_retry"],
    ];

    for (const [mpStatus, mpStatusDetail] of pendingCases) {
      const mapped = mapMercadoPagoOrderStatus({
        mpStatus,
        mpStatusDetail,
        currentOrderStatus: "pending_payment",
        currentPaymentStatus: "pending",
      });

      assert.equal(mapped.category, "pending", `Falhou em ${mpStatus}/${mpStatusDetail}`);
      assert.equal(mapped.orderStatus, "pending_payment");
      assert.equal(mapped.paymentStatus, "pending");
      assert.equal(mapped.shouldDeductStock, false);
      assert.equal(mapped.shouldRestoreStock, false);
    }

    // Não regride se já aprovado
    const nonRegressive = mapMercadoPagoOrderStatus({
      mpStatus: "action_required",
      mpStatusDetail: "waiting_payment",
      currentOrderStatus: "paid",
      currentPaymentStatus: "approved",
    });
    assert.equal(nonRegressive.orderStatus, "paid");
    assert.equal(nonRegressive.paymentStatus, "approved");
  });

  it("mapeia `canceled` (com um único `l`) e `failed` (incluindo `expired`) corretamente", () => {
    const canceled = mapMercadoPagoOrderStatus({
      mpStatus: "canceled",
      mpStatusDetail: "expired",
    });

    assert.deepEqual(canceled, {
      category: "cancelled",
      orderStatus: "cancelled",
      paymentStatus: "cancelled",
      shouldDeductStock: false,
      shouldRestoreStock: true,
    });

    const failed = mapMercadoPagoOrderStatus({
      mpStatus: "failed",
      mpStatusDetail: "expired",
    });

    assert.deepEqual(failed, {
      category: "failed",
      orderStatus: "cancelled",
      paymentStatus: "rejected",
      shouldDeductStock: false,
      shouldRestoreStock: true,
    });
  });

  it("mapeia `refunded` e `charged_back` para estorno com devolução de estoque", () => {
    for (const mpStatus of ["refunded", "charged_back"]) {
      const mapped = mapMercadoPagoOrderStatus({
        mpStatus,
        currentOrderStatus: "paid",
        currentPaymentStatus: "approved",
      });

      assert.deepEqual(mapped, {
        category: "refunded",
        orderStatus: "refunded",
        paymentStatus: "refunded",
        shouldDeductStock: false,
        shouldRestoreStock: true,
      });
    }
  });

  it("extrai método de pagamento Pix e Cartão de `transactions.payments`", () => {
    const pixMeta = extractOrderPaymentMetadata([
      {
        id: "PAY01PIX999",
        status: "processed",
        statusDetail: "accredited",
        amount: "89.90",
        paidAmount: "89.90",
        paymentMethodId: "pix",
        paymentMethodType: "bank_transfer",
      },
    ]);
    assert.deepEqual(pixMeta, { paymentMethod: "pix", primaryPaymentId: "PAY01PIX999" });

    const cardMeta = extractOrderPaymentMetadata([
      {
        id: "PAY01CARD888",
        status: "processed",
        statusDetail: "accredited",
        amount: "89.90",
        paidAmount: "89.90",
        paymentMethodId: "master",
        paymentMethodType: "credit_card",
      },
    ]);
    assert.deepEqual(cardMeta, { paymentMethod: "credit_card", primaryPaymentId: "PAY01CARD888" });
  });
});

describe("Mercado Pago Webhook — Validação HMAC-SHA256 com `data.id` alfanumérico (`ORD01...`)", () => {
  const secret = "whsec_test_aroma_seu_orders_2026";
  const requestId = "9f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f";
  const ts = "1764720000";
  const alphanumericOrderId = "ORD01M28P44G5FG8RJPM579EH56FV";

  it("valida com sucesso assinatura gerada com `data.id` normalizado em minúsculas no manifest", async () => {
    // O Mercado Pago assina o manifest sempre com `id` alfanumérico em minúsculas
    const officialManifest = `id:${alphanumericOrderId.toLowerCase()};request-id:${requestId};ts:${ts};`;
    const v1 = createHmac("sha256", secret).update(officialManifest).digest("hex");

    const isValid = await verifyMercadoPagoWebhookSignature({
      xSignature: `ts=${ts},v1=${v1}`,
      xRequestId: requestId,
      // Na query/body o ID chega em maiúsculas (ORD01...)
      dataId: alphanumericOrderId,
      secret,
    });

    assert.equal(isValid, true);
  });

  it("rejeita assinatura inválida, adulterada ou assinada sem normalização minúscula", async () => {
    const wrongUppercaseManifest = `id:${alphanumericOrderId};request-id:${requestId};ts:${ts};`;
    const wrongV1 = createHmac("sha256", secret).update(wrongUppercaseManifest).digest("hex");

    const uppercaseAttempt = await verifyMercadoPagoWebhookSignature({
      xSignature: `ts=${ts},v1=${wrongV1}`,
      xRequestId: requestId,
      dataId: alphanumericOrderId,
      secret,
    });
    assert.equal(uppercaseAttempt, false);

    const wrongSecretAttempt = await verifyMercadoPagoWebhookSignature({
      xSignature: `ts=${ts},v1=${wrongV1}`,
      xRequestId: requestId,
      dataId: alphanumericOrderId,
      secret: "outro_secret_invalido",
    });
    assert.equal(wrongSecretAttempt, false);

    const missingHeaderAttempt = await verifyMercadoPagoWebhookSignature({
      xSignature: null,
      xRequestId: requestId,
      dataId: alphanumericOrderId,
      secret,
    });
    assert.equal(missingHeaderAttempt, false);
  });
});
