import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export const PRODUCT_IMAGES_BUCKET = "product-images";
const PUBLIC_BUCKET_SEGMENT = `/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`;

/**
 * Extrai o caminho interno seguro (`products/<uuid>/<arquivo>`) a partir da URL pública
 * do bucket `product-images`. Retorna `null` se a URL não pertencer ao bucket ou for suspeita.
 */
export function extractProductImageStoragePath(urlOrPath: string): string | null {
  const raw = urlOrPath.trim();
  if (!raw) {
    return null;
  }

  let candidate = raw;

  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const parsed = new URL(raw);
      const idx = parsed.pathname.indexOf(PUBLIC_BUCKET_SEGMENT);
      if (idx === -1) {
        return null;
      }
      candidate = decodeURIComponent(parsed.pathname.slice(idx + PUBLIC_BUCKET_SEGMENT.length));
    } catch {
      return null;
    }
  }

  candidate = candidate.replace(/^\/+/, "");

  // Impede traversal e restringe estritamente ao prefixo products/<uuid>/...
  if (
    !candidate ||
    candidate.includes("..") ||
    candidate.includes("\\") ||
    !/^products\/[0-9a-f-]{36}\/[a-zA-Z0-9._-]+$/i.test(candidate)
  ) {
    return null;
  }

  return candidate;
}

/**
 * Remove um ou mais arquivos do bucket `product-images` a partir de suas URLs públicas ou caminhos.
 * Ignora URLs externas silenciosamente para nunca travar exclusões de banco.
 */
export async function removeProductImagesFromStorage(
  adminDb: SupabaseClient<Database>,
  urlsOrPaths: string[],
): Promise<void> {
  const paths = Array.from(
    new Set(
      urlsOrPaths
        .map(extractProductImageStoragePath)
        .filter((p): p is string => p !== null),
    ),
  );

  if (paths.length === 0) {
    return;
  }

  await adminDb.storage.from(PRODUCT_IMAGES_BUCKET).remove(paths);
}
