import { NextResponse } from "next/server";
import { createSupabasePublicClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
} as const;

/**
 * Comparação em tempo constante usando apenas Web Standards (Cloudflare-ready).
 */
function timingSafeStringEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);

  const maxLength = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;

  for (let i = 0; i < maxLength; i += 1) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }

  return diff === 0;
}

export async function GET(request: Request) {
  const configuredSecret = process.env.HEALTHCHECK_SECRET?.trim();
  if (configuredSecret) {
    const providedSecret = request.headers.get("x-healthcheck-secret")?.trim() ?? "";
    if (!providedSecret || !timingSafeStringEqual(providedSecret, configuredSecret)) {
      return NextResponse.json(
        { status: "unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }
  }

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return NextResponse.json(
      { status: "ok", db: "unconfigured" },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  const { error } = await supabase.from("categories").select("id").limit(1);

  if (error) {
    return NextResponse.json(
      { status: "error", db: "disconnected" },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { status: "ok", db: "connected" },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
