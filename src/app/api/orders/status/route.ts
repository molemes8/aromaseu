import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isValidUUID } from "@/lib/validation/checkout";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const orderNumber = url.searchParams.get("orderNumber")?.trim() ?? "";
  const token = url.searchParams.get("token")?.trim() ?? "";

  if (!orderNumber || orderNumber.length > 40 || !isValidUUID(token)) {
    return NextResponse.json(
      { message: "Pedido não encontrado." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { message: "Serviço temporariamente indisponível." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { data: order, error } = await supabase
    .from("orders")
    .select("order_number, status, payment_status, payment_method, tracking_code, updated_at")
    .eq("order_number", orderNumber)
    .eq("access_token", token)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json(
      { message: "Pedido não encontrado." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      orderNumber: order.order_number,
      status: order.status,
      paymentStatus: order.payment_status,
      paymentMethod: order.payment_method,
      trackingCode: order.tracking_code,
      updatedAt: order.updated_at,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
