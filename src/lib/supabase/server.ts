import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

/**
 * Client SSR autenticado via cookies do Next.js 16 (Server Components, Server Actions e Route Handlers).
 * Retorna `null` de forma segura caso as variáveis do Supabase não estejam configuradas.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient<Database> | null> {
  const env = getSupabasePublicEnv();
  if (!env) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Em Server Components, escrita de cookies não é permitida;
          // o refresh de sessão deve ocorrer via middleware/Route Handler.
        }
      },
    },
  });
}

/**
 * Client stateless com a anon key (sem acesso a cookies), ideal para leituras públicas
 * da vitrine e healthcheck sem forçar renderização dinâmica por leitura de cookies.
 */
export function createSupabasePublicClient(): SupabaseClient<Database> | null {
  const env = getSupabasePublicEnv();
  if (!env) {
    return null;
  }

  return createClient<Database>(env.url, env.anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
