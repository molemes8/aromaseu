"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Edit2, Info, Loader2, Plus, Power, Trash2, X } from "lucide-react";
import { SITE_URL } from "@/lib/constants";
import { sanitizeSlug } from "@/lib/format";
import {
  deleteFragranceAction,
  saveFragranceAction,
  toggleFragranceActiveAction,
} from "./actions";

export interface AdminFragranceItem {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  olfactory_notes: string | null;
  display_order: number;
  is_active: boolean;
  variantsCount: number;
}

interface FragrancesManagerProps {
  fragrances: AdminFragranceItem[];
}

function buildQuizUrl(slug: string): string {
  const base = SITE_URL.replace(/\/+$/, "");
  return `${base}/loja?fragrancia=${encodeURIComponent(slug)}&origem=quiz`;
}

export function FragrancesManager({ fragrances }: FragrancesManagerProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [shortDescription, setShortDescription] = useState("");
  const [olfactoryNotes, setOlfactoryNotes] = useState("");
  const [displayOrder, setDisplayOrder] = useState("1");
  const [isActive, setIsActive] = useState(true);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  function openCreateForm() {
    const nextOrder =
      fragrances.length > 0 ? Math.max(...fragrances.map((f) => f.display_order)) + 1 : 1;
    setEditingId(null);
    setName("");
    setSlug("");
    setSlugTouched(false);
    setShortDescription("");
    setOlfactoryNotes("");
    setDisplayOrder(String(nextOrder));
    setIsActive(true);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }

  function openEditForm(item: AdminFragranceItem) {
    setEditingId(item.id);
    setName(item.name);
    setSlug(item.slug);
    setSlugTouched(true);
    setShortDescription(item.short_description ?? "");
    setOlfactoryNotes(item.olfactory_notes ?? "");
    setDisplayOrder(String(item.display_order));
    setIsActive(item.is_active);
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

  async function handleCopyQuizLink(item: AdminFragranceItem) {
    const url = buildQuizUrl(item.slug);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 2200);
    } catch {
      setFeedback({
        type: "error",
        text: `Não foi possível copiar automaticamente. Link do quiz: ${url}`,
      });
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveFragranceAction({
        id: editingId ?? undefined,
        name,
        slug,
        shortDescription,
        olfactoryNotes,
        displayOrder: Number.parseInt(displayOrder || "0", 10) || 0,
        isActive,
      });

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao salvar fragrância." });
        return;
      }

      setFeedback({ type: "success", text: res.message ?? "Fragrância salva." });
      setFormOpen(false);
      setEditingId(null);
      router.refresh();
    });
  }

  function handleToggleActive(item: AdminFragranceItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleFragranceActiveAction(item.id, !item.is_active);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao alterar status." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Status atualizado." });
      router.refresh();
    });
  }

  function handleDelete(item: AdminFragranceItem) {
    if (item.variantsCount > 0) {
      const label =
        item.variantsCount === 1
          ? "1 variação vinculada"
          : `${item.variantsCount} variações vinculadas`;
      setFeedback({
        type: "error",
        text: `A fragrância "${item.name}" possui ${label} e não pode ser excluída. Sugerimos desativá-la.`,
      });
      setConfirmDeleteId(null);
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteFragranceAction(item.id);
      setConfirmDeleteId(null);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao excluir fragrância." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Fragrância excluída." });
      if (editingId === item.id) {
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
            Catálogo · Integração Quiz
          </p>
          <h1 className="mt-1 font-serif text-2xl text-cafe sm:text-3xl">Fragrâncias</h1>
          <p className="mt-1 text-sm text-cafe-suave">
            Cadastre os aromas oficiais e copie em 1 clique o link exato para conectar o resultado
            do quiz externo.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex min-h-11 items-center justify-center gap-2 bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
        >
          <Plus size={18} />
          Nova fragrância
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
          <span className="break-words">{feedback.text}</span>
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
              {editingId ? "Editar fragrância" : "Nova fragrância"}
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
              <label htmlFor="frag-name" className="mb-1.5 block text-sm font-medium text-cafe">
                Nome da fragrância *
              </label>
              <input
                id="frag-name"
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ex.: Lavanda Provençal"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="frag-slug" className="text-sm font-medium text-cafe">
                  Slug (identificador do quiz) *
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
                id="frag-slug"
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(sanitizeSlug(e.target.value));
                }}
                placeholder="lavanda-provencal"
                className="h-11 w-full border border-areia bg-marfim px-3.5 font-mono text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              />
              <p className="mt-1.5 flex items-start gap-1.5 text-xs text-cafe-suave">
                <Info size={14} className="mt-0.5 shrink-0 text-oliva-profundo" />
                <span>
                  Este slug deve ser idêntico ao enviado pelo resultado do quiz (
                  <code className="font-mono">
                    /loja?fragrancia={slug || "slug"}&amp;origem=quiz
                  </code>
                  ).
                </span>
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="frag-desc" className="mb-1.5 block text-sm font-medium text-cafe">
                Descrição curta (opcional)
              </label>
              <textarea
                id="frag-desc"
                rows={3}
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="Sensação ou perfil da fragrância (preencha apenas se desejar exibir)."
                className="w-full border border-areia bg-marfim p-3 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="frag-notes" className="mb-1.5 block text-sm font-medium text-cafe">
                Notas olfativas (opcional)
              </label>
              <textarea
                id="frag-notes"
                rows={3}
                value={olfactoryNotes}
                onChange={(e) => setOlfactoryNotes(e.target.value)}
                placeholder="Ex.: Topo: bergamota · Corpo: lavanda · Fundo: cedro (opcional)."
                className="w-full border border-areia bg-marfim p-3 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 sm:items-center">
            <div>
              <label htmlFor="frag-order" className="mb-1.5 block text-sm font-medium text-cafe">
                Ordem de exibição
              </label>
              <input
                id="frag-order"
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
              <span className="text-sm font-medium text-cafe">Fragrância ativa na loja</span>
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
              {editingId ? "Salvar alterações" : "Criar fragrância"}
            </button>
          </div>
        </form>
      )}

      {fragrances.length === 0 ? (
        <div className="border border-areia bg-marfim-claro p-8 text-center text-sm text-cafe-suave">
          Nenhuma fragrância cadastrada ainda. Clique em <strong>Nova fragrância</strong> para
          cadastrar seus aromas.
        </div>
      ) : (
        <>
          {/* Cards mobile */}
          <div className="space-y-3 md:hidden">
            {fragrances.map((item) => {
              const isCopied = copiedId === item.id;
              return (
                <article
                  key={item.id}
                  className="space-y-3 border border-areia bg-marfim-claro p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-medium text-cafe">{item.name}</h3>
                      <p className="truncate font-mono text-xs text-cafe-suave">{item.slug}</p>
                    </div>
                    <span
                      className={`shrink-0 border px-2 py-0.5 text-xs font-medium ${
                        item.is_active
                          ? "border-oliva-profundo/30 bg-oliva-claro/25 text-oliva-profundo"
                          : "border-areia bg-marfim text-cafe-suave"
                      }`}
                    >
                      {item.is_active ? "Ativa" : "Inativa"}
                    </span>
                  </div>

                  {item.olfactory_notes && (
                    <p className="text-xs text-cafe-suave line-clamp-2">{item.olfactory_notes}</p>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopyQuizLink(item)}
                    className="flex min-h-10 w-full items-center justify-center gap-2 border border-oliva-profundo/40 bg-marfim px-3 text-xs font-medium text-oliva-profundo transition-colors hover:bg-oliva-profundo hover:text-marfim-claro"
                  >
                    {isCopied ? <Check size={14} /> : <Copy size={14} />}
                    {isCopied ? "Link do quiz copiado!" : "Copiar link do quiz"}
                  </button>

                  <div className="flex items-center justify-between border-t border-areia pt-3 text-xs text-cafe-suave">
                    <span>
                      Ordem: <strong className="text-cafe">{item.display_order}</strong> ·{" "}
                      <strong className="text-cafe">{item.variantsCount}</strong>{" "}
                      {item.variantsCount === 1 ? "variação" : "variações"}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleActive(item)}
                        title={item.is_active ? "Desativar" : "Ativar"}
                        className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                      >
                        <Power size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        title="Editar"
                        className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                      >
                        <Edit2 size={15} />
                      </button>
                      {confirmDeleteId === item.id ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDelete(item)}
                          className="h-9 bg-terracota px-2.5 text-xs font-medium text-marfim-claro"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            item.variantsCount > 0 ? handleDelete(item) : setConfirmDeleteId(item.id)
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
              );
            })}
          </div>

          {/* Tabela desktop */}
          <div className="hidden overflow-x-auto border border-areia bg-marfim-claro md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-areia bg-papel text-xs uppercase tracking-wider text-cafe-suave">
                  <th className="px-4 py-3 font-semibold">Ordem</th>
                  <th className="px-4 py-3 font-semibold">Fragrância</th>
                  <th className="px-4 py-3 font-semibold">Slug</th>
                  <th className="px-4 py-3 font-semibold">Variações</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Quiz</th>
                  <th className="px-4 py-3 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-areia">
                {fragrances.map((item) => {
                  const isCopied = copiedId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-marfim/50">
                      <td className="px-4 py-3.5 font-medium text-cafe">{item.display_order}</td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-cafe">{item.name}</p>
                        {item.olfactory_notes && (
                          <p className="mt-0.5 max-w-xs truncate text-xs text-cafe-suave">
                            {item.olfactory_notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-cafe-suave">{item.slug}</td>
                      <td className="px-4 py-3.5 text-cafe">{item.variantsCount}</td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleActive(item)}
                          className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                            item.is_active
                              ? "border-oliva-profundo/30 bg-oliva-claro/25 text-oliva-profundo hover:bg-oliva-claro/40"
                              : "border-areia bg-marfim text-cafe-suave hover:border-cafe"
                          }`}
                        >
                          <Power size={12} />
                          {item.is_active ? "Ativa" : "Inativa"}
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleCopyQuizLink(item)}
                          className="inline-flex h-8 items-center gap-1.5 border border-oliva-profundo/40 bg-marfim px-2.5 text-xs font-medium text-oliva-profundo transition-colors hover:bg-oliva-profundo hover:text-marfim-claro"
                        >
                          {isCopied ? <Check size={13} /> : <Copy size={13} />}
                          {isCopied ? "Copiado!" : "Copiar link do quiz"}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            className="inline-flex h-8 items-center gap-1 border border-areia bg-marfim px-2.5 text-xs font-medium text-cafe hover:border-oliva-profundo"
                          >
                            <Edit2 size={13} />
                            Editar
                          </button>

                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleDelete(item)}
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
                                item.variantsCount > 0
                                  ? handleDelete(item)
                                  : setConfirmDeleteId(item.id)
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
