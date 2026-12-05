import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MELHOR_ENVIO_PRODUCTION_BASE_URL,
  MELHOR_ENVIO_SANDBOX_BASE_URL,
  buildMelhorEnvioCalculatePayload,
  buildMelhorEnvioUserAgent,
  parseMelhorEnvioResponse,
  parseMelhorEnvioSandboxFlag,
  readMelhorEnvioEnv,
  sanitizeMelhorEnvioToken,
} from "../melhor-envio.ts";

describe("Melhor Envio — Leitura e sanitização de variáveis de ambiente", () => {
  it("remove espaços, aspas acidentais e prefixo Bearer duplicado do token", () => {
    assert.equal(sanitizeMelhorEnvioToken('  "Bearer eyJhbGciOi..."  '), "eyJhbGciOi...");
    assert.equal(sanitizeMelhorEnvioToken("'bearer token-123'"), "token-123");
    assert.equal(sanitizeMelhorEnvioToken("  token-puro  "), "token-puro");
    assert.equal(sanitizeMelhorEnvioToken("Bearer   "), null);
    assert.equal(sanitizeMelhorEnvioToken(""), null);
    assert.equal(sanitizeMelhorEnvioToken(undefined), null);
  });

  it("interpreta MELHOR_ENVIO_SANDBOX de forma tolerante a espaços, aspas e caixa", () => {
    assert.equal(parseMelhorEnvioSandboxFlag("false"), false);
    assert.equal(parseMelhorEnvioSandboxFlag(" FALSE "), false);
    assert.equal(parseMelhorEnvioSandboxFlag('"false"'), false);
    assert.equal(parseMelhorEnvioSandboxFlag("0"), false);
    assert.equal(parseMelhorEnvioSandboxFlag("true"), true);
    assert.equal(parseMelhorEnvioSandboxFlag(undefined), true);
  });

  it("usa https://www.melhorenvio.com.br em produção para evitar redirect cross-origin", () => {
    const prod = readMelhorEnvioEnv({
      MELHOR_ENVIO_TOKEN: "Bearer meu-token",
      MELHOR_ENVIO_SANDBOX: " false ",
      MELHOR_ENVIO_USER_AGENT: '"Aroma Seu (ops@aromaseu.com.br)"',
    });

    assert.equal(prod.token, "meu-token");
    assert.equal(prod.isSandbox, false);
    assert.equal(prod.baseUrl, MELHOR_ENVIO_PRODUCTION_BASE_URL);
    assert.equal(prod.userAgentOverride, "Aroma Seu (ops@aromaseu.com.br)");

    const sandbox = readMelhorEnvioEnv({
      MELHOR_ENVIO_TOKEN: "meu-token-sandbox",
      MELHOR_ENVIO_SANDBOX: "true",
    });
    assert.equal(sandbox.isSandbox, true);
    assert.equal(sandbox.baseUrl, MELHOR_ENVIO_SANDBOX_BASE_URL);
  });

  it("monta User-Agent válido com e-mail de contato ou override explícito", () => {
    assert.equal(
      buildMelhorEnvioUserAgent("Aroma Seu (custom@aromaseu.com.br)", "outro@exemplo.com"),
      "Aroma Seu (custom@aromaseu.com.br)",
    );
    assert.equal(
      buildMelhorEnvioUserAgent(null, "atendimento@aromaseu.com.br"),
      "Aroma Seu (atendimento@aromaseu.com.br)",
    );
    assert.equal(
      buildMelhorEnvioUserAgent(null, "invalido"),
      "Aroma Seu (contato@aromaseu.com.br)",
    );
    assert.equal(buildMelhorEnvioUserAgent(null, null), "Aroma Seu (contato@aromaseu.com.br)");
  });
});

describe("Melhor Envio — Payload com products (kg e cm) e parse da resposta", () => {
  it("converte gramas para kg, mantém dimensões em cm e calcula insurance_value unitário", () => {
    const { payload, warnings } = buildMelhorEnvioCalculatePayload({
      originCep: "01310100",
      destinationCep: "20040020",
      items: [
        {
          id: "var-1",
          priceCents: 8990,
          weightGrams: 450,
          lengthCm: 18.2,
          widthCm: 12,
          heightCm: 8.5,
          quantity: 2,
        },
      ],
    });

    assert.deepEqual(warnings, []);
    assert.deepEqual(payload, {
      from: { postal_code: "01310100" },
      to: { postal_code: "20040020" },
      products: [
        {
          id: "var-1",
          width: 12,
          height: 9,
          length: 19,
          weight: 0.45,
          insurance_value: 89.9,
          quantity: 2,
        },
      ],
      options: {
        receipt: false,
        own_hand: false,
      },
    });
  });

  it("aplica fallbacks de peso/dimensões e emite warnings quando ausentes", () => {
    const { payload, warnings } = buildMelhorEnvioCalculatePayload({
      originCep: "01310100",
      destinationCep: "20040020",
      items: [
        {
          id: "var-2",
          priceCents: 5000,
          weightGrams: 0,
          lengthCm: 0,
          widthCm: 0,
          heightCm: 0,
          quantity: 1,
        },
      ],
    });

    assert.equal(warnings.length, 2);
    assert.equal(payload.products[0].weight, 0.3);
    assert.equal(payload.products[0].length, 16);
    assert.equal(payload.products[0].width, 11);
    assert.equal(payload.products[0].height, 6);
  });

  it("mantém serviços válidos mesmo quando outros serviços do array retornam error ou custom_price vazio", () => {
    const parsed = parseMelhorEnvioResponse(
      [
        {
          id: 1,
          name: "PAC",
          price: "24.50",
          custom_price: "",
          delivery_time: 7,
          custom_delivery_time: "",
          company: { id: 1, name: "Correios" },
        },
        {
          id: 2,
          name: "SEDEX",
          price: "39.90",
          custom_price: "35.10",
          delivery_time: 3,
          custom_delivery_time: 2,
          company: { id: 1, name: "Correios" },
        },
        {
          id: 3,
          name: ".Package",
          error: "Dimensões excedem o limite da transportadora",
          company: { id: 2, name: "Jadlog" },
        },
        {
          id: 4,
          name: ".Com",
          price: "29.00",
          delivery_time: 4,
          company: { id: 2, name: "Jadlog" },
        },
      ],
      { productionDays: 2, correiosOnly: false },
    );

    assert.equal(parsed.totalQuotes, 4);
    assert.equal(parsed.erroredServices.length, 1);
    assert.equal(parsed.erroredServices[0].company, "Jadlog");
    assert.equal(parsed.options.length, 3);
    assert.equal(parsed.options[0].name, "Correios — PAC");
    assert.equal(parsed.options[0].priceCents, 2450);
    assert.equal(parsed.options[0].carrierDays, 7);
    assert.equal(parsed.options[0].totalDays, 9);
    assert.equal(parsed.options[1].name, "Jadlog — .Com");
    assert.equal(parsed.options[2].name, "Correios — SEDEX");
    assert.equal(parsed.options[2].priceCents, 3510);
    assert.equal(parsed.options[2].carrierDays, 2);
  });

  it("filtra apenas Correios quando correiosOnly=true e contabiliza descartes", () => {
    const parsed = parseMelhorEnvioResponse(
      [
        {
          id: 1,
          name: "PAC",
          price: "24.50",
          delivery_time: 7,
          company: { id: 1, name: "Correios" },
        },
        {
          id: 4,
          name: ".Com",
          price: "19.00",
          delivery_time: 4,
          company: { id: 2, name: "Jadlog" },
        },
      ],
      { productionDays: 1, correiosOnly: true },
    );

    assert.equal(parsed.options.length, 1);
    assert.equal(parsed.options[0].carrier, "Correios");
    assert.equal(parsed.filteredOutByCorreiosOnly, 1);
  });
});
