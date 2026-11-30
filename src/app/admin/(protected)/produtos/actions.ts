"use server";

import { revalidateCatalogPaths } from "@/lib/admin/revalidate";
import { removeProductImagesFromStorage } from "@/lib/admin/storage";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { parseBRLToCents, sanitizeSlug } from "@/lib/format";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ProductActionResult {
  ok: boolean;
  message?: string;
  error?: string;
  productId?: string;
  slug?: string;
}

export interface SaveProductInput {
  id?: string;
  name: string;
  slug: string;
  categoryId: string;
  description: string;
  usageInstructions: string;
  careInstructions: string;
  productionDays: number;
  isActive: boolean;
  isFeatured: boolean;
}

export interface SaveVariantInput {
  id?: string;
  productId: string;
  fragranceId: string | null;
  volumeLabel: string;
  volumeMl: number | null;
  sku: string;
  priceBRL: string;
  compareAtPriceBRL: string;
  stockQuantity: number;
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  imageUrl: string | null;
  isActive: boolean;
}

function handleActionError(err: unknown, fallback: string): ProductActionResult {
  if (err instanceof AdminAuthError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: fallback };
}

async function getProductSlugById(productId: string): Promise<string | undefined> {
  const db = requireSupabaseAdminClient();
  const { data } = await db
    .from("products")
    .select("slug")
    .eq("id", productId)
    .maybeSingle();
  return data?.slug;
}

export async function saveProductAction(input: SaveProductInput): Promise<ProductActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    const name = input.name.trim();
    if (name.length < 2) {
      return { ok: false, error: "Informe o nome do produto (mínimo 2 caracteres)." };
    }

    const slug = sanitizeSlug(input.slug || name);
    if (!slug) {
      return { ok: false, error: "Informe um slug válido para o produto." };
    }

    if (!UUID_REGEX.test(input.categoryId)) {
      return { ok: false, error: "Selecione uma categoria válida." };
    }

    const productionDays = Number.isFinite(input.productionDays)
      ? Math.max(0, Math.trunc(input.productionDays))
      : 0;

    const payload = {
      category_id: input.categoryId,
      name,
      slug,
      description: input.description.trim() || null,
      usage_instructions: input.usageInstructions.trim() || null,
      care_instructions: input.careInstructions.trim() || null,
      production_days: productionDays,
      is_active: Boolean(input.isActive),
      is_featured: Boolean(input.isFeatured),
    };

    if (input.id) {
      if (!UUID_REGEX.test(input.id)) {
        return { ok: false, error: "Identificador do produto inválido." };
      }

      const previousSlug = await getProductSlugById(input.id);

      const { error } = await db.from("products").update(payload).eq("id", input.id);

      if (error) {
        if (error.code === "23505") {
          return {
            ok: false,
            error: `Já existe outro produto com o slug "${slug}". Escolha um identificador diferente.`,
          };
        }
        return { ok: false, error: "Não foi possível salvar as informações do produto." };
      }

      revalidateCatalogPaths(slug, previousSlug);
      return {
        ok: true,
        productId: input.id,
        slug,
        message: "Informações do produto atualizadas com sucesso.",
      };
    }

    const { data: created, error } = await db
      .from("products")
      .insert(payload)
      .select("id, slug")
      .single();

    if (error || !created) {
      if (error?.code === "23505") {
        return {
          ok: false,
          error: `Já existe um produto com o slug "${slug}". Escolha um identificador diferente.`,
        };
      }
      return { ok: false, error: "Não foi possível criar o produto." };
    }

    revalidateCatalogPaths(created.slug);
    return {
      ok: true,
      productId: created.id,
      slug: created.slug,
      message: "Produto criado! Agora adicione as fotos e variações abaixo.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao salvar o produto.");
  }
}

export async function toggleProductActiveAction(
  productId: string,
  nextIsActive: boolean,
): Promise<ProductActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!UUID_REGEX.test(productId)) {
      return { ok: false, error: "Produto inválido." };
    }

    const { data: updated, error } = await db
      .from("products")
      .update({ is_active: Boolean(nextIsActive) })
      .eq("id", productId)
      .select("slug")
      .maybeSingle();

    if (error || !updated) {
      return { ok: false, error: "Não foi possível alterar o status do produto." };
    }

    revalidateCatalogPaths(updated.slug);
    return {
      ok: true,
      message: nextIsActive ? "Produto publicado na vitrine." : "Produto movido para rascunho.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao alterar o status do produto.");
  }
}

export async function deleteProductAction(productId: string): Promise<ProductActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!UUID_REGEX.test(productId)) {
      return { ok: false, error: "Produto inválido." };
    }

    const { data: product } = await db
      .from("products")
      .select("id, slug, name")
      .eq("id", productId)
      .maybeSingle();

    if (!product) {
      return { ok: false, error: "Produto não encontrado." };
    }

    // Verifica se alguma variante já esteve em pedidos para recomendar arquivamento seguro
    const { data: variants } = await db
      .from("product_variants")
      .select("id")
      .eq("product_id", productId);

    const variantIds = (variants ?? []).map((v) => v.id);
    if (variantIds.length > 0) {
      const { count } = await db
        .from("order_items")
        .select("id", { count: "exact", head: true })
        .in("variant_id", variantIds);

      if ((count ?? 0) > 0) {
        return {
          ok: false,
          error: `O produto "${product.name}" já possui pedidos registrados. Para preservar o histórico, desmarque "Produto ativo na loja" (modo Rascunho) em vez de excluí-lo.`,
        };
      }
    }

    const { data: images } = await db
      .from("product_images")
      .select("url")
      .eq("product_id", productId);

    const urls = (images ?? []).map((img) => img.url);

    const { error: deleteError } = await db.from("products").delete().eq("id", productId);
    if (deleteError) {
      return { ok: false, error: "Não foi possível excluir o produto." };
    }

    if (urls.length > 0) {
      await removeProductImagesFromStorage(db, urls);
    }

    revalidateCatalogPaths(product.slug);
    return { ok: true, message: "Produto e imagens excluídos com sucesso." };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao excluir o produto.");
  }
}

export async function setPrimaryProductImageAction(
  productId: string,
  imageId: string,
): Promise<ProductActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!UUID_REGEX.test(productId) || !UUID_REGEX.test(imageId)) {
      return { ok: false, error: "Identificadores inválidos." };
    }

    const { data: targetImage } = await db
      .from("product_images")
      .select("id")
      .eq("id", imageId)
      .eq("product_id", productId)
      .maybeSingle();

    if (!targetImage) {
      return { ok: false, error: "Foto não encontrada neste produto." };
    }

    await db
      .from("product_images")
      .update({ is_primary: false })
      .eq("product_id", productId);

    const { error } = await db
      .from("product_images")
      .update({ is_primary: true })
      .eq("id", imageId)
      .eq("product_id", productId);

    if (error) {
      return { ok: false, error: "Não foi possível definir a foto principal." };
    }

    const slug = await getProductSlugById(productId);
    revalidateCatalogPaths(slug);
    return { ok: true, message: "Foto principal atualizada." };
  } catch (err) {
    return handleActionError(err, "Erro ao definir foto principal.");
  }
}

export async function updateProductImageAltAction(
  productId: string,
  imageId: string,
  altText: string,
): Promise<ProductActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!UUID_REGEX.test(productId) || !UUID_REGEX.test(imageId)) {
      return { ok: false, error: "Identificadores inválidos." };
    }

    const cleanedAlt = altText.trim().slice(0, 200) || null;

    const { error } = await db
      .from("product_images")
      .update({ alt_text: cleanedAlt })
      .eq("id", imageId)
      .eq("product_id", productId);

    if (error) {
      return { ok: false, error: "Não foi possível salvar o texto alternativo." };
    }

    const slug = await getProductSlugById(productId);
    revalidateCatalogPaths(slug);
    return { ok: true, message: "Descrição da foto salva." };
  } catch (err) {
    return handleActionError(err, "Erro ao atualizar texto alternativo.");
  }
}

export async function reorderProductImagesAction(
  productId: string,
  orderedImageIds: string[],
): Promise<ProductActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!UUID_REGEX.test(productId)) {
      return { ok: false, error: "Produto inválido." };
    }

    const validIds = orderedImageIds.filter((id) => UUID_REGEX.test(id));
    await Promise.all(
      validIds.map((id, idx) =>
        db
          .from("product_images")
          .update({ display_order: idx })
          .eq("id", id)
          .eq("product_id", productId),
      ),
    );

    const slug = await getProductSlugById(productId);
    revalidateCatalogPaths(slug);
    return { ok: true, message: "Ordem das fotos atualizada." };
  } catch (err) {
    return handleActionError(err, "Erro ao reordenar as fotos.");
  }
}

export async function saveProductVariantAction(
  input: SaveVariantInput,
): Promise<ProductActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!UUID_REGEX.test(input.productId)) {
      return { ok: false, error: "Produto inválido." };
    }

    const fragranceId = input.fragranceId?.trim() ? input.fragranceId.trim() : null;
    if (fragranceId !== null && !UUID_REGEX.test(fragranceId)) {
      return { ok: false, error: "Fragrância selecionada é inválida." };
    }

    const volumeLabel = input.volumeLabel.trim();
    if (!volumeLabel || volumeLabel.length > 40) {
      return { ok: false, error: "Informe o rótulo de volume (ex.: 250 ml, 500 ml, 10 ml)." };
    }

    let volumeMl: number | null = null;
    if (input.volumeMl !== null && Number.isFinite(input.volumeMl)) {
      const truncated = Math.trunc(input.volumeMl);
      if (truncated <= 0) {
        return { ok: false, error: "O volume em ml deve ser maior que zero (ou deixe em branco)." };
      }
      volumeMl = truncated;
    }

    const sku = input.sku.trim().toUpperCase();
    if (sku.length < 2 || sku.length > 64) {
      return { ok: false, error: "Informe um código SKU válido (entre 2 e 64 caracteres)." };
    }

    const priceCents = parseBRLToCents(input.priceBRL);
    if (priceCents === null) {
      return { ok: false, error: "Informe um preço válido em reais (ex.: 79,90)." };
    }

    let compareAtPriceCents: number | null = null;
    if (input.compareAtPriceBRL.trim()) {
      const parsedCompare = parseBRLToCents(input.compareAtPriceBRL);
      if (parsedCompare === null) {
        return {
          ok: false,
          error: "Preço promocional 'De' inválido. Use o formato 94,90 ou deixe em branco.",
        };
      }
      if (parsedCompare > 0 && parsedCompare <= priceCents) {
        return {
          ok: false,
          error: "O preço 'De' (comparativo) deve ser maior que o preço de venda atual, ou ficar em branco.",
        };
      }
      compareAtPriceCents = parsedCompare > 0 ? parsedCompare : null;
    }

    const stockQuantity = Number.isFinite(input.stockQuantity)
      ? Math.max(0, Math.trunc(input.stockQuantity))
      : 0;
    const weightGrams = Number.isFinite(input.weightGrams)
      ? Math.max(0, Math.trunc(input.weightGrams))
      : 0;
    const lengthCm = Number.isFinite(input.lengthCm)
      ? Math.max(0, Math.round(input.lengthCm * 100) / 100)
      : 0;
    const widthCm = Number.isFinite(input.widthCm)
      ? Math.max(0, Math.round(input.widthCm * 100) / 100)
      : 0;
    const heightCm = Number.isFinite(input.heightCm)
      ? Math.max(0, Math.round(input.heightCm * 100) / 100)
      : 0;

    const imageUrl = input.imageUrl?.trim() ? input.imageUrl.trim() : null;

    const payload = {
      product_id: input.productId,
      fragrance_id: fragranceId,
      volume_label: volumeLabel,
      volume_ml: volumeMl,
      sku,
      price_cents: priceCents,
      compare_at_price_cents: compareAtPriceCents,
      stock_quantity: stockQuantity,
      weight_grams: weightGrams,
      length_cm: lengthCm,
      width_cm: widthCm,
      height_cm: heightCm,
      image_url: imageUrl,
      is_active: Boolean(input.isActive),
    };

    if (input.id) {
      if (!UUID_REGEX.test(input.id)) {
        return { ok: false, error: "Identificador da variação inválido." };
      }

      const { error } = await db
        .from("product_variants")
        .update(payload)
        .eq("id", input.id)
        .eq("product_id", input.productId);

      if (error) {
        return { ok: false, error: translateVariantDbError(error) };
      }

      const slug = await getProductSlugById(input.productId);
      revalidateCatalogPaths(slug);
      return { ok: true, message: "Variação atualizada com sucesso." };
    }

    const { error } = await db.from("product_variants").insert(payload);

    if (error) {
      return { ok: false, error: translateVariantDbError(error) };
    }

    const slug = await getProductSlugById(input.productId);
    revalidateCatalogPaths(slug);
    return { ok: true, message: "Variação adicionada com sucesso." };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao salvar a variação.");
  }
}

function translateVariantDbError(error: { code?: string; message?: string; details?: string }): string {
  if (error.code === "23505") {
    const combined = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
    if (combined.includes("product_variants_unique_combination")) {
      return "Já existe uma variação cadastrada com esta mesma combinação de fragrância e volume para este produto.";
    }
    if (combined.includes("sku")) {
      return "Este código SKU já está sendo usado por outra variação. Informe um SKU diferente.";
    }
    return "Já existe uma variação com a mesma combinação (produto, fragrância e volume) ou mesmo SKU.";
  }
  return "Não foi possível salvar a variação. Verifique os dados informados.";
}

export async function adjustVariantStockAction(
  variantId: string,
  nextStockQuantity: number,
): Promise<ProductActionResult & { stockQuantity?: number }> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!UUID_REGEX.test(variantId)) {
      return { ok: false, error: "Variação inválida." };
    }

    if (!Number.isFinite(nextStockQuantity) || nextStockQuantity < 0) {
      return { ok: false, error: "O estoque não pode ser negativo." };
    }

    const safeStock = Math.trunc(nextStockQuantity);

    const { data: updated, error } = await db
      .from("product_variants")
      .update({ stock_quantity: safeStock })
      .eq("id", variantId)
      .select("product_id, stock_quantity")
      .maybeSingle();

    if (error || !updated) {
      return { ok: false, error: "Não foi possível atualizar o estoque." };
    }

    const slug = await getProductSlugById(updated.product_id);
    revalidateCatalogPaths(slug);
    return {
      ok: true,
      stockQuantity: updated.stock_quantity,
      message: "Estoque atualizado.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao ajustar o estoque.");
  }
}

export async function deleteProductVariantAction(variantId: string): Promise<ProductActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!UUID_REGEX.test(variantId)) {
      return { ok: false, error: "Variação inválida." };
    }

    const { data: variant } = await db
      .from("product_variants")
      .select("id, product_id, sku")
      .eq("id", variantId)
      .maybeSingle();

    if (!variant) {
      return { ok: false, error: "Variação não encontrada." };
    }

    const { count } = await db
      .from("order_items")
      .select("id", { count: "exact", head: true })
      .eq("variant_id", variantId);

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        error: `A variação "${variant.sku}" já consta em pedidos realizados. Desative a variação em vez de excluí-la.`,
      };
    }

    const { error } = await db.from("product_variants").delete().eq("id", variantId);
    if (error) {
      return { ok: false, error: "Não foi possível excluir a variação." };
    }

    const slug = await getProductSlugById(variant.product_id);
    revalidateCatalogPaths(slug);
    return { ok: true, message: "Variação excluída com sucesso." };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao excluir a variação.");
  }
}
