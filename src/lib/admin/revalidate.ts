import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";
import { STORE_IDENTIFICATION_CACHE_TAG } from "@/lib/queries/store-identification";

/**
 * Revalida imediatamente a vitrine pública e as listagens do painel administrativo
 * após qualquer alteração em categorias, fragrâncias, produtos, imagens ou variantes.
 */
export function revalidateCatalogPaths(productSlug?: string, previousProductSlug?: string): void {
  revalidatePath("/");
  revalidatePath("/loja");
  revalidatePath("/produto/[slug]", "page");

  if (productSlug) {
    revalidatePath(`/produto/${productSlug}`);
  }

  if (previousProductSlug && previousProductSlug !== productSlug) {
    revalidatePath(`/produto/${previousProductSlug}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/categorias");
  revalidatePath("/admin/fragrancias");
  revalidatePath("/admin/produtos");
}

/**
 * Revalida configurações da loja, regras de frete e todas as páginas públicas/admin afetadas.
 */
export function revalidateStoreAndShippingPaths(): void {
  revalidateTag(STORE_IDENTIFICATION_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/loja");
  revalidatePath("/produto/[slug]", "page");
  revalidatePath("/checkout");
  revalidatePath("/entregas");
  revalidatePath("/contato");
  revalidatePath("/sobre");
  revalidatePath("/faq");
  revalidatePath("/trocas-e-devolucoes");
  revalidatePath("/privacidade");
  revalidatePath("/termos");
  revalidatePath("/admin");
  revalidatePath("/admin/fretes");
  revalidatePath("/admin/configuracoes");
}

/**
 * Revalida listagem de cupons e visão geral.
 */
export function revalidateCouponsPaths(): void {
  revalidatePath("/admin");
  revalidatePath("/admin/cupons");
}

/**
 * Revalida páginas administrativas e acompanhamento público de um pedido.
 */
export function revalidateOrderPaths(orderId?: string, orderNumber?: string): void {
  revalidatePath("/admin");
  revalidatePath("/admin/pedidos");
  if (orderId) {
    revalidatePath(`/admin/pedidos/${orderId}`);
  }
  if (orderNumber) {
    revalidatePath(`/pedido/${orderNumber}`);
  }
}
