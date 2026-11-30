import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminRole } from "@/types/database";

export interface AdminSession {
  userId: string;
  email: string;
  role: AdminRole;
}

export class AdminAuthError extends Error {
  readonly status: 401 | 403 | 503;

  constructor(message: string, status: 401 | 403 | 503) {
    super(message);
    this.name = "AdminAuthError";
    this.status = status;
  }
}

export type AdminAuthResolution =
  | { status: "ok"; session: AdminSession }
  | { status: "unauthenticated" }
  | { status: "forbidden"; userId: string }
  | { status: "unconfigured" };

/**
 * Validação em camada dupla:
 * 1) Confirma o token JWT diretamente no Auth Server via `supabase.auth.getUser()` (nunca `getSession()`).
 * 2) Confirma presença explícita em `public.admin_profiles` via `service_role`.
 */
export async function resolveAdminAuth(): Promise<AdminAuthResolution> {
  const supabase = await createSupabaseServerClient();
  const adminDb = createSupabaseAdminClient();

  if (!supabase || !adminDb) {
    return { status: "unconfigured" };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { status: "unauthenticated" };
  }

  const { data: profile, error: profileError } = await adminDb
    .from("admin_profiles")
    .select("id, email, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return { status: "forbidden", userId: user.id };
  }

  return {
    status: "ok",
    session: {
      userId: profile.id,
      email: profile.email,
      role: profile.role,
    },
  };
}

/**
 * Retorna a sessão administrativa validada ou `null` quando não autenticado/sem permissão.
 */
export async function getAdminSession(): Promise<AdminSession | null> {
  const result = await resolveAdminAuth();
  return result.status === "ok" ? result.session : null;
}

/**
 * Exige sessão administrativa válida.
 * - `mode = "page"` (padrão): redireciona imediatamente para `/admin/login`.
 * - `mode = "action"`: lança `AdminAuthError` com status HTTP 401, 403 ou 503
 *   para uso no topo de toda Server Action e Route Handler administrativa.
 */
export async function requireAdmin(mode: "page" | "action" = "page"): Promise<AdminSession> {
  const result = await resolveAdminAuth();

  if (result.status === "ok") {
    return result.session;
  }

  if (mode === "page") {
    redirect("/admin/login");
  }

  if (result.status === "unauthenticated") {
    throw new AdminAuthError("Sessão expirada ou não autenticada.", 401);
  }

  if (result.status === "forbidden") {
    throw new AdminAuthError("Esta conta não tem permissão para acessar o painel.", 403);
  }

  throw new AdminAuthError(
    "Supabase administrativo não configurado. Verifique NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY.",
    503,
  );
}
