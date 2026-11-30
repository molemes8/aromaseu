import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminEnv, requireSupabaseAdminEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

const ADMIN_CLIENT_OPTIONS = {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
} as const;

/**
 * Client administrativo com SUPABASE_SERVICE_ROLE_KEY (bypassa RLS).
 * Uso exclusivo server-side (Route Handlers de checkout, webhooks e consulta por access_token).
 * Retorna `null` se a service role key não estiver configurada.
 */
export function createSupabaseAdminClient(): SupabaseClient<Database> | null {
  const env = getSupabaseAdminEnv();
  if (!env) {
    return null;
  }

  return createClient<Database>(env.url, env.serviceRoleKey, ADMIN_CLIENT_OPTIONS);
}

/**
 * Versão estrita que lança erro claro quando o fluxo exige service_role obrigatoriamente.
 */
export function requireSupabaseAdminClient(): SupabaseClient<Database> {
  const env = requireSupabaseAdminEnv();
  return createClient<Database>(env.url, env.serviceRoleKey, ADMIN_CLIENT_OPTIONS);
}
