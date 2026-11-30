"use server";

import { revalidateCatalogPaths } from "@/lib/admin/revalidate";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { sanitizeSlug } from "@/lib/format";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";

export interface FragranceActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export interface SaveFragranceInput {
  id?: string;
  name: string;
  slug: string;
  shortDescription: string;
  olfactoryNotes: string;
  displayOrder: number;
  isActive: boolean;
}

function handleActionError(err: unknown, fallback: string): FragranceActionResult {
  if (err instanceof AdminAuthError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: fallback };
}

export async function saveFragranceAction(
  input: SaveFragranceInput,
): Promise<FragranceActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    const name = input.name.trim();
    if (name.length < 2) {
      return { ok: false, error: "Informe um nome válido para a fragrância (mínimo 2 caracteres)." };
    }

    const slug = sanitizeSlug(input.slug || name);
    if (!slug) {
      return { ok: false, error: "Informe um slug válido (apenas letras, números e hífens)." };
    }

    // Nunca preencher notas olfativas ou descrição automaticamente
    const shortDescription = input.shortDescription.trim() || null;
    const olfactoryNotes = input.olfactoryNotes.trim() || null;
    const displayOrder = Number.isFinite(input.displayOrder)
      ? Math.max(0, Math.trunc(input.displayOrder))
      : 0;
    const isActive = Boolean(input.isActive);

    if (input.id) {
      const { error } = await db
        .from("fragrances")
        .update({
          name,
          slug,
          short_description: shortDescription,
          olfactory_notes: olfactoryNotes,
          display_order: displayOrder,
          is_active: isActive,
        })
        .eq("id", input.id);

      if (error) {
        if (error.code === "23505") {
          return {
            ok: false,
            error: `Já existe outra fragrância usando o slug "${slug}". Escolha um identificador diferente.`,
          };
        }
        return { ok: false, error: "Não foi possível atualizar a fragrância." };
      }

      revalidateCatalogPaths();
      return { ok: true, message: `Fragrância "${name}" atualizada com sucesso.` };
    }

    const { error } = await db.from("fragrances").insert({
      name,
      slug,
      short_description: shortDescription,
      olfactory_notes: olfactoryNotes,
      display_order: displayOrder,
      is_active: isActive,
    });

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          error: `Já existe uma fragrância usando o slug "${slug}". Escolha um identificador diferente.`,
        };
      }
      return { ok: false, error: "Não foi possível criar a fragrância." };
    }

    revalidateCatalogPaths();
    return { ok: true, message: `Fragrância "${name}" cadastrada com sucesso.` };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao salvar a fragrância.");
  }
}

export async function toggleFragranceActiveAction(
  id: string,
  nextIsActive: boolean,
): Promise<FragranceActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!id) {
      return { ok: false, error: "Fragrância inválida." };
    }

    const { error } = await db
      .from("fragrances")
      .update({ is_active: Boolean(nextIsActive) })
      .eq("id", id);

    if (error) {
      return { ok: false, error: "Não foi possível atualizar o status da fragrância." };
    }

    revalidateCatalogPaths();
    return {
      ok: true,
      message: nextIsActive
        ? "Fragrância ativada na vitrine e no filtro do quiz."
        : "Fragrância desativada na vitrine.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao atualizar o status.");
  }
}

export async function deleteFragranceAction(id: string): Promise<FragranceActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    if (!id) {
      return { ok: false, error: "Fragrância inválida." };
    }

    const { count, error: countError } = await db
      .from("product_variants")
      .select("id", { count: "exact", head: true })
      .eq("fragrance_id", id);

    if (countError) {
      return { ok: false, error: "Não foi possível verificar as variações vinculadas." };
    }

    if ((count ?? 0) > 0) {
      const label = count === 1 ? "1 variação vinculada" : `${count} variações vinculadas`;
      return {
        ok: false,
        error: `Esta fragrância possui ${label} em produtos e não pode ser excluída. Sugerimos desativá-la para tirá-la da vitrine sem quebrar o histórico.`,
      };
    }

    const { error } = await db.from("fragrances").delete().eq("id", id);

    if (error) {
      if (error.code === "23503") {
        return {
          ok: false,
          error:
            "Esta fragrância possui variações vinculadas e não pode ser excluída. Sugerimos apenas desativá-la.",
        };
      }
      return { ok: false, error: "Não foi possível excluir a fragrância." };
    }

    revalidateCatalogPaths();
    return { ok: true, message: "Fragrância excluída com sucesso." };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao excluir a fragrância.");
  }
}
