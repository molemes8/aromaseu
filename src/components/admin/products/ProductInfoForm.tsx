"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Trash2, X } from "lucide-react";
import {
  deleteProductAction,
  saveProductAction,
} from "@/app/admin/(protected)/produtos/actions";
import { sanitizeSlug } from "@/lib/format";

export interface AdminCategoryOption {
  id: string;
  name: string;
  is_active: boolean;
}

export interface ProductInfoInitialData {
  id: string;
  name: string;
  slug: string;
  category_id: string;
  description: string | null;
  usage_instructions: string | null;
  care_instructions: string | null;
  production_days: number;
  is_active: boolean;
  is_featured: boolean;
}

interface ProductInfoFormProps {
  categories: AdminCategoryOption[];
  initialData?: ProductInfoInitialData;
  justCreated?: boolean;
}

export function ProductInfoForm({
  categories,
  initialData,
  justCreated = false,
}: ProductInfoFormProps) {
  const router = useRouter();
  const isEdit = Boolean(initialData?.id);
  const [isPending, startTransition] = useTransition();

  const [name, setName] = useState(initialData?.name ?? "");
  const [slug, setSlug] = useState(initialData?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initialData?.slug));
  const [categoryId, setCategoryId] = useState(
    initialData?.category_id ?? categories[0]?.id ?? "",
  );
  const [description, setDescription] = useState(initialData?.description ?? "");
  const [usageInstructions, setUsageInstructions] = useState(
    initialData?.usage_instructions ?? "",
  );
  const [careInstructions, setCareInstructions] = useState(
    initialData?.care_instructions ?? "",
  );
  const [productionDays, setProductionDays] = useState(
    String(initialData?.production_days ?? 0),
  );
  const [isActive, setIsActive] = useState(initialData?.is_active ?? true);
  const [isFeatured, setIsFeatured] = useState(initialData?.is_featured ?? false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    justCreated
      ? {
          type: "success",
          text: "Produto salvo! Agora você já pode enviar as fotos e cadastrar as variações abaixo.",
        }
      : null,
  );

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
      const res = await saveProductAction({
        id: initialData?.id,
        name,
        slug,
        categoryId,
        description,
        usageInstructions,
        careInstructions,
        productionDays: Number.parseInt(productionDays || "0", 10) || 0,
        isActive,
        isFeatured,
      });

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao salvar produto." });
        return;
      }

      if (!isEdit && res.productId) {
        router.push(`/admin/produtos/${res.productId}?criado=1`);
        return;
      }

      if (res.slug) {
        setSlug(res.slug);
      }
      setFeedback({ type: "success", text: res.message ?? "Produto atualizado." });
      router.refresh();
    });
  }

  function handleDeleteProduct() {
    if (!initialData?.id) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await deleteProductAction(initialData.id);
      if (!res.ok) {
        setConfirmDelete(false);
        setFeedback({ type: "error", text: res.error ?? "Erro ao excluir produto." });
        return;
      }
      router.push("/admin/produtos");
      router.refresh();
    });
  }

  return (
    <section
      aria-labelledby="bloco-info-heading"
      className="border border-areia bg-marfim-claro p-5 sm:p-6"
    >
      <div className="mb-5 border-b border-areia pb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-oliva-profundo">
          Bloco 1
        </span>
        <h2 id="bloco-info-heading" className="mt-0.5 font-serif text-xl text-cafe">
          Informações do Produto
        </h2>
      </div>

      {feedback && (
        <div
          role="status"
          className={`mb-5 flex items-start justify-between gap-3 border px-4 py-3 text-sm ${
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

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-name" className="mb-1.5 block text-sm font-medium text-cafe">
              Nome do produto *
            </label>
            <input
              id="prod-name"
              type="text"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Ex.: Difusor de Varetas Clássico"
              className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="prod-slug" className="text-sm font-medium text-cafe">
                Slug (endereço na loja) *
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
              id="prod-slug"
              type="text"
              required
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(sanitizeSlug(e.target.value));
              }}
              placeholder="difusor-de-varetas-classico"
              className="h-11 w-full border border-areia bg-marfim px-3.5 font-mono text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-category" className="mb-1.5 block text-sm font-medium text-cafe">
              Categoria *
            </label>
            <select
              id="prod-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
            >
              <option value="" disabled>
                Selecione uma categoria
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                  {!cat.is_active ? " (inativa)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="prod-days"
              className="mb-1.5 block text-sm font-medium text-cafe"
            >
              Prazo de produção (dias úteis)
            </label>
            <input
              id="prod-days"
              type="number"
              min={0}
              max={60}
              inputMode="numeric"
              value={productionDays}
              onChange={(e) => setProductionDays(e.target.value)}
              className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
            />
            <p className="mt-1 text-xs text-cafe-suave">
              Use <strong>0</strong> para pronta entrega, ou informe os dias úteis adicionais de preparo.
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="prod-desc" className="mb-1.5 block text-sm font-medium text-cafe">
            Descrição objetiva
          </label>
          <textarea
            id="prod-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Apresentação clara e direta do produto, embalagem e proposta."
            className="w-full border border-areia bg-marfim p-3 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-usage" className="mb-1.5 block text-sm font-medium text-cafe">
              Modo de uso
            </label>
            <textarea
              id="prod-usage"
              rows={3}
              value={usageInstructions}
              onChange={(e) => setUsageInstructions(e.target.value)}
              placeholder="Ex.: Retire o lacre, insira as varetas e vire-as sempre que desejar renovar o aroma."
              className="w-full border border-areia bg-marfim p-3 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prod-care" className="mb-1.5 block text-sm font-medium text-cafe">
              Cuidados e conservação
            </label>
            <textarea
              id="prod-care"
              rows={3}
              value={careInstructions}
              onChange={(e) => setCareInstructions(e.target.value)}
              placeholder="Ex.: Manter longe do alcance de crianças, animais e fontes de calor."
              className="w-full border border-areia bg-marfim p-3 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-areia pt-4 sm:flex-row sm:items-center sm:gap-8">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-5 w-5 accent-oliva-profundo"
            />
            <span className="text-sm font-medium text-cafe">
              Produto ativo na loja{" "}
              <span className="font-normal text-cafe-suave">(desmarque para salvar como Rascunho)</span>
            </span>
          </label>

          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="h-5 w-5 accent-oliva-profundo"
            />
            <span className="text-sm font-medium text-cafe">Destacar na vitrine</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-areia pt-4">
          {isEdit ? (
            <div>
              {confirmDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-terracota">
                    Excluir produto e todas as fotos?
                  </span>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleDeleteProduct}
                    className="h-9 bg-terracota px-3 text-xs font-medium text-marfim-claro"
                  >
                    Sim, excluir
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="h-9 border border-areia bg-marfim px-3 text-xs text-cafe"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-10 items-center gap-1.5 border border-areia bg-marfim px-3.5 text-xs font-medium text-cafe-suave transition-colors hover:border-terracota hover:text-terracota"
                >
                  <Trash2 size={14} />
                  Excluir produto
                </button>
              )}
            </div>
          ) : (
            <span className="text-xs text-cafe-suave">
              Após salvar, você poderá enviar as fotos e cadastrar as variações.
            </span>
          )}

          <button
            type="submit"
            disabled={isPending || categories.length === 0}
            className="inline-flex min-h-11 items-center justify-center gap-2 bg-oliva-profundo px-6 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe disabled:opacity-60"
          >
            {isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {isEdit ? "Salvar informações" : "Criar produto e continuar"}
          </button>
        </div>
      </form>
    </section>
  );
}
