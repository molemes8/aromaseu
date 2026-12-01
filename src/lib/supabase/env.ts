export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

export interface SupabaseAdminEnv {
  url: string;
  serviceRoleKey: string;
}

function readTrimmed(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/^["']+|["']+$/g, "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Lê as variáveis públicas do Supabase sem lançar erro durante build/dev
 * quando o ambiente ainda não foi preenchido.
 * Referências diretas a `process.env.NEXT_PUBLIC_*` garantem inlining no bundle client.
 */
export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const url = readTrimmed(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = readTrimmed(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  if (!url || !anonKey || !isValidHttpUrl(url)) {
    return null;
  }

  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicEnv() !== null;
}

export function requireSupabasePublicEnv(): SupabasePublicEnv {
  const env = getSupabasePublicEnv();
  if (!env) {
    throw new Error(
      "Supabase não configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY válidas.",
    );
  }
  return env;
}

/**
 * Lê a URL e a Service Role Key (uso estritamente server-side).
 */
export function getSupabaseAdminEnv(): SupabaseAdminEnv | null {
  const url = readTrimmed(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceRoleKey = readTrimmed(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!url || !serviceRoleKey || !isValidHttpUrl(url)) {
    return null;
  }

  return { url, serviceRoleKey };
}

export function isSupabaseAdminConfigured(): boolean {
  return getSupabaseAdminEnv() !== null;
}

export function requireSupabaseAdminEnv(): SupabaseAdminEnv {
  const env = getSupabaseAdminEnv();
  if (!env) {
    throw new Error(
      "Supabase admin não configurado: defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  return env;
}
