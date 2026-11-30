import { isValidCEP } from "@/lib/format";
import type { ShippingItemInput, ShippingOption, ShippingQuoteResponse } from "@/types/shipping";

export type ShippingQuoteResult =
  | { status: "invalid_cep"; message: string }
  | { status: "error"; message: string }
  | {
      status: "ok";
      options: ShippingOption[];
      productionDays: number;
      message?: string;
    };

/**
 * Chama a rota real POST /api/shipping/quote para calcular frete/retirada.
 */
export async function requestShippingQuote(
  cep: string,
  items: ShippingItemInput[],
): Promise<ShippingQuoteResult> {
  if (!isValidCEP(cep)) {
    return { status: "invalid_cep", message: "Informe um CEP válido com 8 dígitos." };
  }

  if (items.length === 0) {
    return { status: "error", message: "Selecione uma opção do produto para calcular a entrega." };
  }

  try {
    const response = await fetch("/api/shipping/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cep, items }),
    });

    const data = (await response.json().catch(() => null)) as
      | (ShippingQuoteResponse & { message?: string })
      | null;

    if (!response.ok || !data) {
      return {
        status: "error",
        message: data?.message ?? "Não foi possível calcular a entrega agora. Tente novamente.",
      };
    }

    return {
      status: "ok",
      options: Array.isArray(data.options) ? data.options : [],
      productionDays: typeof data.productionDays === "number" ? data.productionDays : 0,
      message: data.message,
    };
  } catch {
    return {
      status: "error",
      message: "Falha de conexão ao calcular a entrega. Verifique sua internet e tente novamente.",
    };
  }
}
