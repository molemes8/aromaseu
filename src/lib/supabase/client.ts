import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv, requireSupabasePublicEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

let browserClient: SupabaseClient<Database> | null = null;

/**
 * Retorna o client Supabase singleton para uso em Client Components.
 * Retorna `null` se as variáveis de ambiente ainda não estiverem configuradas.
 */
export function createSupabaseBrowserClient(): SupabaseClient<Database> | null {
  const env = getSupabasePublicEnv();
  if (!env) {
    return null;
  }

  if (!browserClient) {
    browserClient = createBrowserClient<Database>(env.url, env.anonKey);
  }

  return browserClient;
}

/**
 * Versão estrita para fluxos que exigem Supabase obrigatoriamente (ex.: login admin).
 */
export function requireSupabaseBrowserClient(): SupabaseClient<Database> {
  const env = requireSupabasePublicEnv();
  if (!browserClient) {
    browserClient = createBrowserClient<Database>(env.url, env.anonKey);
  }
  return browserClient;
}
