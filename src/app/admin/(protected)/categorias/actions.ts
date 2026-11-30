"use server";

import { revalidateCatalogPaths } from "@/lib/admin/revalidate";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { sanitizeSlug } from "@/lib/format";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";

export interface ActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export interface SaveCategoryInput {
  id?: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
}

function handleActionError(err: unknown, fallback: string): ActionResult {
  if (err instanceof AdminAuthError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: fallback };
}

export async function saveCategoryAction(input: SaveCategoryInput): Promise<ActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    const name = input.name.trim();
    if (name.length < 2) {
      return { ok: false, error: "Informe um nome válido para a categoria (mínimo 2 caracteres)." };
    }

    const slug = sanitizeSlug(input.slug || name);
    if (!slug) {
      return { ok: false, error: "Informe um slug válido (apenas letras, números e hífens)." };
    }

    const description = input.description.trim() || null;
    const displayOrder = Number.isFinite(input.displayOrder)
      ? Math.max(0, Math.trunc(input.displayOrder))
      : 0;
    const isActive = Boolean(input.isActive);

    if (input.id) {
      const { error } = await db
        .from("categories")
        .update({
          name,
          slug,
          description,
          display_order: displayOrder,
          is_active: isActive,
        })
        .eq("id", input.id);

      if (error) {
        if (error.code === "23505") {
          return {
            ok: false,
            error: `Já existe outra categoria usando o slug "${slug}". Escolha um identificador diferente.`,
          };
        }
        return { ok: false, error: "Não foi possível atualizar a categoria." };
      }

      revalidateCatalogPaths();
      return { ok: true, message: `Categoria "${name}" atualizada com sucesso.` };
    }

    const { error } = await db.from("categories").insert({
      name,
      slug,
      description,
      display_order: displayOrder,
      is_active: isActive,
    });

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          error: `Já existe uma categoria usando o slug "${slug}". Escolha um identificador diferente.`,
        };
      }
      return { ok: false, error: "Não foi possível criar a categoria." };
    }

    revalidateCatalogPaths();
    return { ok: true, message: `Categoria "${name}" criada com sucesso.` };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao salvar a categoria.");
  }
}

export async function toggleCategoryActiveAction(
  id: string,
  nextIsActive: boolean,
): Promise<ActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!id) {
      return { ok: false, error: "Categoria inválida." };
    }

    const { error } = await db
      .from("categories")
      .update({ is_active: Boolean(nextIsActive) })
      .eq("id", id);

    if (error) {
      return { ok: false, error: "Não foi possível alterar o status da categoria." };
    }

    revalidateCatalogPaths();
    return {
      ok: true,
      message: nextIsActive
        ? "Categoria ativada e visível na loja."
        : "Categoria desativada na vitrine.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao atualizar o status.");
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!id) {
      return { ok: false, error: "Categoria inválida." };
    }

    const { count, error: countError } = await db
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("category_id", id);

    if (countError) {
      return { ok: false, error: "Não foi possível verificar os produtos vinculados." };
    }

    if ((count ?? 0) > 0) {
      const label = count === 1 ? "1 produto vinculado" : `${count} produtos vinculados`;
      return {
        ok: false,
        error: `Esta categoria possui ${label} e não pode ser excluída. Sugerimos desativá-la para ocultá-la da vitrine sem perder o histórico.`,
      };
    }

    const { error } = await db.from("categories").delete().eq("id", id);

    if (error) {
      if (error.code === "23503") {
        return {
          ok: false,
          error:
            "Esta categoria possui produtos vinculados e não pode ser excluída. Desative-a caso queira ocultá-la da loja.",
        };
      }
      return { ok: false, error: "Não foi possível excluir a categoria." };
    }

    revalidateCatalogPaths();
    return { ok: true, message: "Categoria excluída com sucesso." };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao excluir a categoria.");
  }
}
