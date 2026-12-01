import { NextResponse } from "next/server";
import { calculateShipping } from "@/lib/shipping/calculator";
import type { ShippingItemInput } from "@/types/shipping";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Requisição inválida." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ message: "Dados de cotação inválidos." }, { status: 400 });
  }

  const { cep, items } = body as { cep?: unknown; items?: unknown };
  if (typeof cep !== "string" || !Array.isArray(items)) {
    return NextResponse.json(
      { message: "Informe o CEP e os itens para calcular a entrega." },
      { status: 400 },
    );
  }

  const result = await calculateShipping({
    cep,
    items: items as ShippingItemInput[],
    route: "/api/shipping/quote",
  });

  if (!result.ok) {
    return NextResponse.json({ message: result.message }, { status: result.status });
  }

  return NextResponse.json({
    options: result.options,
    productionDays: result.productionDays,
    ...(result.message ? { message: result.message } : {}),
    ...(result.warnings.length > 0 ? { warnings: result.warnings } : {}),
  });
}
