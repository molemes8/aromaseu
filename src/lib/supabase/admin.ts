import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminEnv, requireSupabaseAdminEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

/**
 * Opções compatíveis tanto com chaves `sb_secret_...` quanto `service_role` JWT legadas.
 * Nunca envie header manual `Authorization: Bearer` com `sb_secret_...`.
 */
const ADMIN_CLIENT_OPTIONS = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
} as const;

export interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

/**
 * Registra erro estruturado do PostgREST/Supabase nos logs do servidor sem expor chaves ou PII.
 */
export function logSupabaseAdminError(
  route: string,
  error: SupabaseErrorLike,
  table?: string,
): void {
  console.error("[supabase]", {
    route,
    ...(table ? { table } : {}),
    code: error.code ?? null,
    message: error.message ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null,
  });
}

/**
 * Client administrativo com SUPABASE_SERVICE_ROLE_KEY (`sb_secret_...`, bypassa RLS).
 * Uso exclusivo server-side (Route Handlers de checkout, frete, cupons, webhooks e admin).
 * Retorna `null` se a chave secreta não estiver configurada.
 */
export function createSupabaseAdminClient(): SupabaseClient<Database> | null {
  const env = getSupabaseAdminEnv();
  if (!env) {
    return null;
  }

  return createClient<Database>(env.url, env.serviceRoleKey, ADMIN_CLIENT_OPTIONS);
}

/**
 * Versão estrita que lança erro claro quando o fluxo exige `service_role` obrigatoriamente.
 */
export function requireSupabaseAdminClient(): SupabaseClient<Database> {
  const env = requireSupabaseAdminEnv();
  return createClient<Database>(env.url, env.serviceRoleKey, ADMIN_CLIENT_OPTIONS);
}
