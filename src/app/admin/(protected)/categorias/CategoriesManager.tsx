"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Edit2, Loader2, Plus, Power, Trash2, X } from "lucide-react";
import { sanitizeSlug } from "@/lib/format";
import {
  deleteCategoryAction,
  saveCategoryAction,
  toggleCategoryActiveAction,
} from "./actions";

export interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  display_order: number;
  is_active: boolean;
  productsCount: number;
}

interface CategoriesManagerProps {
  categories: AdminCategoryItem[];
}

export function CategoriesManager({ categories }: CategoriesManagerProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [displayOrder, setDisplayOrder] = useState("1");
  const [isActive, setIsActive] = useState(true);

  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  function openCreateForm() {
    const nextOrder =
      categories.length > 0 ? Math.max(...categories.map((c) => c.display_order)) + 1 : 1;
    setEditingId(null);
    setName("");
    setSlug("");
    setSlugTouched(false);
    setDescription("");
    setDisplayOrder(String(nextOrder));
    setIsActive(true);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }

  function openEditForm(cat: AdminCategoryItem) {
    setEditingId(cat.id);
    setName(cat.name);
    setSlug(cat.slug);
    setSlugTouched(true);
    setDescription(cat.description ?? "");
    setDisplayOrder(String(cat.display_order));
    setIsActive(cat.is_active);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
  }

  function handleNameChange(nextName: string) {
    setName(nextName);
    if (!slugTouched) {
      setSlug(sanitizeSlug(nextName));
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveCategoryAction({
        id: editingId ?? undefined,
        name,
        slug,
        description,
        displayOrder: Number.parseInt(displayOrder || "0", 10) || 0,
        isActive,
      });

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao salvar categoria." });
        return;
      }

      setFeedback({ type: "success", text: res.message ?? "Categoria salva." });
      setFormOpen(false);
      setEditingId(null);
      router.refresh();
    });
  }

  function handleToggleActive(cat: AdminCategoryItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleCategoryActiveAction(cat.id, !cat.is_active);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao alterar status." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Status atualizado." });
      router.refresh();
    });
  }

  function handleDelete(cat: AdminCategoryItem) {
    if (cat.productsCount > 0) {
      const label =
        cat.productsCount === 1
          ? "1 produto vinculado"
          : `${cat.productsCount} produtos vinculados`;
      setFeedback({
        type: "error",
        text: `A categoria "${cat.name}" possui ${label} e não pode ser excluída. Sugerimos desativá-la para ocultá-la da vitrine.`,
      });
      setConfirmDeleteId(null);
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteCategoryAction(cat.id);
      setConfirmDeleteId(null);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao excluir categoria." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Categoria excluída." });
      if (editingId === cat.id) {
        closeForm();
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
            Catálogo
          </p>
          <h1 className="mt-1 font-serif text-2xl text-cafe sm:text-3xl">Categorias e Linhas</h1>
          <p className="mt-1 text-sm text-cafe-suave">
            Gerencie as linhas atuais e crie novas categorias ou kits sempre que lançar produtos.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex min-h-11 items-center justify-center gap-2 bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
        >
          <Plus size={18} />
          Nova categoria
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-oliva-profundo/40 bg-oliva-claro/20 text-cafe"
              : "border-terracota/50 bg-terracota/10 text-cafe"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="shrink-0 text-cafe-suave hover:text-cafe"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {formOpen && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-5 border border-areia bg-marfim-claro p-5 sm:p-6"
        >
          <div className="flex items-center justify-between border-b border-areia pb-3">
            <h2 className="font-serif text-xl text-cafe">
              {editingId ? "Editar categoria" : "Nova categoria"}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Fechar formulário"
              className="flex h-9 w-9 items-center justify-center text-cafe-suave hover:text-cafe"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cat-name" className="mb-1.5 block text-sm font-medium text-cafe">
                Nome da categoria *
              </label>
              <input
                id="cat-name"
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ex.: Kits Presenteáveis"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="cat-slug" className="text-sm font-medium text-cafe">
                  Slug (URL) *
                </label>
                {slugTouched && (
                  <button
                    type="button"
                    onClick={() => {
                      setSlug(sanitizeSlug(name));
                      setSlugTouched(false);
                    }}
                    className="text-xs text-oliva-profundo underline underline-offset-2"
                  >
                    Gerar do nome
                  </button>
                )}
              </div>
              <input
                id="cat-slug"
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(sanitizeSlug(e.target.value));
                }}
                placeholder="kits-presenteaveis"
                className="h-11 w-full border border-areia bg-marfim px-3.5 font-mono text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cat-desc" className="mb-1.5 block text-sm font-medium text-cafe">
              Descrição curta (opcional)
            </label>
            <textarea
              id="cat-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Texto breve exibido no topo da página da categoria na loja."
              className="w-full border border-areia bg-marfim p-3 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 sm:items-center">
            <div>
              <label htmlFor="cat-order" className="mb-1.5 block text-sm font-medium text-cafe">
                Ordem de exibição
              </label>
              <input
                id="cat-order"
                type="number"
                min={0}
                inputMode="numeric"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="h-11 w-32 border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-3 pt-2 sm:pt-6">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-5 w-5 accent-oliva-profundo"
              />
              <span className="text-sm font-medium text-cafe">Categoria ativa na loja</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-areia pt-4">
            <button
              type="button"
              onClick={closeForm}
              className="min-h-11 border border-areia bg-marfim px-4 text-sm font-medium text-cafe hover:border-cafe"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-11 items-center gap-2 bg-oliva-profundo px-6 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe disabled:opacity-60"
            >
              {isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {editingId ? "Salvar alterações" : "Criar categoria"}
            </button>
          </div>
        </form>
      )}

      {/* Lista responsiva: cards no celular, tabela limpa no desktop */}
      {categories.length === 0 ? (
        <div className="border border-areia bg-marfim-claro p-8 text-center text-sm text-cafe-suave">
          Nenhuma categoria cadastrada ainda. Clique em <strong>Nova categoria</strong> para começar.
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {categories.map((cat) => (
              <article
                key={cat.id}
                className="space-y-3 border border-areia bg-marfim-claro p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-medium text-cafe">{cat.name}</h3>
                    <p className="truncate font-mono text-xs text-cafe-suave">/{cat.slug}</p>
                  </div>
                  <span
                    className={`shrink-0 border px-2 py-0.5 text-xs font-medium ${
                      cat.is_active
                        ? "border-oliva-profundo/30 bg-oliva-claro/25 text-oliva-profundo"
                        : "border-areia bg-marfim text-cafe-suave"
                    }`}
                  >
                    {cat.is_active ? "Ativa" : "Inativa"}
                  </span>
                </div>

                {cat.description && (
                  <p className="text-xs text-cafe-suave line-clamp-2">{cat.description}</p>
                )}

                <div className="flex items-center justify-between border-t border-areia pt-3 text-xs text-cafe-suave">
                  <span>
                    Ordem: <strong className="text-cafe">{cat.display_order}</strong> ·{" "}
                    <strong className="text-cafe">{cat.productsCount}</strong>{" "}
                    {cat.productsCount === 1 ? "produto" : "produtos"}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleToggleActive(cat)}
                      title={cat.is_active ? "Desativar" : "Ativar"}
                      className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                    >
                      <Power size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(cat)}
                      title="Editar"
                      className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                    >
                      <Edit2 size={15} />
                    </button>
                    {confirmDeleteId === cat.id ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDelete(cat)}
                        className="h-9 bg-terracota px-2.5 text-xs font-medium text-marfim-claro"
                      >
                        Confirmar
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          cat.productsCount > 0 ? handleDelete(cat) : setConfirmDeleteId(cat.id)
                        }
                        title="Excluir"
                        className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe-suave hover:border-terracota hover:text-terracota"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="hidden overflow-x-auto border border-areia bg-marfim-claro md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-areia bg-papel text-xs uppercase tracking-wider text-cafe-suave">
                  <th className="px-4 py-3 font-semibold">Ordem</th>
                  <th className="px-4 py-3 font-semibold">Categoria</th>
                  <th className="px-4 py-3 font-semibold">Slug</th>
                  <th className="px-4 py-3 font-semibold">Produtos</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-areia">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-marfim/50">
                    <td className="px-4 py-3.5 font-medium text-cafe">{cat.display_order}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-cafe">{cat.name}</p>
                      {cat.description && (
                        <p className="mt-0.5 max-w-md truncate text-xs text-cafe-suave">
                          {cat.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-cafe-suave">{cat.slug}</td>
                    <td className="px-4 py-3.5 text-cafe">{cat.productsCount}</td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleActive(cat)}
                        className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                          cat.is_active
                            ? "border-oliva-profundo/30 bg-oliva-claro/25 text-oliva-profundo hover:bg-oliva-claro/40"
                            : "border-areia bg-marfim text-cafe-suave hover:border-cafe"
                        }`}
                      >
                        <Power size={12} />
                        {cat.is_active ? "Ativa" : "Inativa"}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditForm(cat)}
                          className="inline-flex h-8 items-center gap-1 border border-areia bg-marfim px-2.5 text-xs font-medium text-cafe hover:border-oliva-profundo"
                        >
                          <Edit2 size={13} />
                          Editar
                        </button>

                        {confirmDeleteId === cat.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDelete(cat)}
                              className="h-8 bg-terracota px-2.5 text-xs font-medium text-marfim-claro"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 border border-areia bg-marfim px-2 text-xs text-cafe"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              cat.productsCount > 0 ? handleDelete(cat) : setConfirmDeleteId(cat.id)
                            }
                            className="inline-flex h-8 items-center gap-1 border border-areia bg-marfim px-2.5 text-xs text-cafe-suave hover:border-terracota hover:text-terracota"
                          >
                            <Trash2 size={13} />
                            Excluir
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
