"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Edit2,
  Loader2,
  Minus,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  adjustVariantStockAction,
  deleteProductVariantAction,
  saveProductVariantAction,
} from "@/app/admin/(protected)/produtos/actions";
import { shouldBypassOptimizer } from "@/lib/catalog-utils";
import { centsToInputValue, formatBRL, sanitizeSlug } from "@/lib/format";
import type { ProductImageRow, ProductVariantRow } from "@/types/database";

export interface AdminFragranceOption {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
}

interface ProductVariantsManagerProps {
  productId: string;
  productSlug: string;
  fragrances: AdminFragranceOption[];
  images: ProductImageRow[];
  initialVariants: ProductVariantRow[];
}

const VOLUME_SUGGESTIONS = [
  { label: "250 ml", ml: 250 },
  { label: "500 ml", ml: 500 },
  { label: "10 ml", ml: 10 },
] as const;

function buildSuggestedSku(
  productSlug: string,
  fragranceSlug: string | null,
  volumeLabel: string,
): string {
  const prodPart = sanitizeSlug(productSlug)
    .split("-")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.slice(0, 4))
    .join("-");
  const fragPart = fragranceSlug
    ? sanitizeSlug(fragranceSlug)
        .split("-")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p.slice(0, 4))
        .join("-")
    : "UNICO";
  const volPart = volumeLabel.replace(/\s+/g, "").toUpperCase() || "VOL";
  return `${prodPart || "PROD"}-${fragPart}-${volPart}`.toUpperCase().slice(0, 48);
}

function inferMlFromLabel(label: string): string {
  const match = label.trim().match(/^(\d{1,5})\s*ml$/i);
  return match ? match[1] : "";
}

function QuickStockRowControl({
  variantId,
  initialStock,
  onSaved,
}: {
  variantId: string;
  initialStock: number;
  onSaved: (newStock: number) => void;
}) {
  const router = useRouter();
  const [stockText, setStockText] = useState(String(initialStock));
  const [savedStock, setSavedStock] = useState(initialStock);
  const [justSaved, setJustSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const parsed = Number.parseInt(stockText, 10);
  const currentNumeric = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  const dirty = currentNumeric !== savedStock;

  function step(delta: number) {
    const next = Math.max(0, currentNumeric + delta);
    setStockText(String(next));
    setJustSaved(false);
  }

  function saveStock(targetValue: number) {
    setError(null);
    startTransition(async () => {
      const res = await adjustVariantStockAction(variantId, targetValue);
      if (!res.ok) {
        setError(res.error ?? "Erro");
        return;
      }
      const confirmed = res.stockQuantity ?? targetValue;
      setSavedStock(confirmed);
      setStockText(String(confirmed));
      onSaved(confirmed);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 1800);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          disabled={isPending || currentNumeric <= 0}
          onClick={() => step(-1)}
          aria-label="Diminuir estoque"
          className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim-claro text-cafe hover:border-oliva-profundo disabled:opacity-40"
        >
          <Minus size={14} />
        </button>

        <input
          type="number"
          min={0}
          inputMode="numeric"
          aria-label="Quantidade em estoque"
          value={stockText}
          onChange={(e) => {
            setStockText(e.target.value);
            setJustSaved(false);
          }}
          className="h-9 w-16 border border-areia bg-marfim-claro px-1.5 text-center text-sm font-medium text-cafe focus:border-oliva-profundo focus:outline-none"
        />

        <button
          type="button"
          disabled={isPending}
          onClick={() => step(1)}
          aria-label="Aumentar estoque"
          className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim-claro text-cafe hover:border-oliva-profundo disabled:opacity-40"
        >
          <Plus size={14} />
        </button>

        {dirty ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => saveStock(currentNumeric)}
            className="inline-flex h-9 items-center gap-1 bg-oliva-profundo px-3 text-xs font-medium text-marfim-claro hover:bg-cafe disabled:opacity-60"
          >
            {isPending ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
            Salvar
          </button>
        ) : justSaved ? (
          <span className="inline-flex h-9 items-center gap-1 px-2 text-xs font-medium text-oliva-profundo">
            <Check size={13} />
            Salvo
          </span>
        ) : null}
      </div>
      {error && <span className="text-[11px] text-terracota">{error}</span>}
    </div>
  );
}

export function ProductVariantsManager({
  productId,
  productSlug,
  fragrances,
  images,
  initialVariants,
}: ProductVariantsManagerProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const [variants, setVariants] = useState<ProductVariantRow[]>(initialVariants);
  const [formOpen, setFormOpen] = useState(initialVariants.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [fragranceId, setFragranceId] = useState<string>("");
  const [volumeLabel, setVolumeLabel] = useState("250 ml");
  const [volumeMl, setVolumeMl] = useState("250");
  const [sku, setSku] = useState(() => buildSuggestedSku(productSlug, null, "250 ml"));
  const [skuTouched, setSkuTouched] = useState(false);
  const [priceBRL, setPriceBRL] = useState("");
  const [compareAtPriceBRL, setCompareAtPriceBRL] = useState("");
  const [stockQuantity, setStockQuantity] = useState("5");
  const [weightGrams, setWeightGrams] = useState("450");
  const [lengthCm, setLengthCm] = useState("8");
  const [widthCm, setWidthCm] = useState("8");
  const [heightCm, setHeightCm] = useState("16");
  const [imageUrl, setImageUrl] = useState<string>("");
  const [isActive, setIsActive] = useState(true);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  // Sincroniza quando o servidor envia novas props após router.refresh()
  const [prevInitial, setPrevInitial] = useState(initialVariants);
  if (initialVariants !== prevInitial) {
    setPrevInitial(initialVariants);
    setVariants(initialVariants);
  }

  const fragranceMap = new Map(fragrances.map((f) => [f.id, f]));

  function refreshAutoSku(nextFragId: string, nextVolLabel: string, force = false) {
    if (!force && skuTouched) return;
    const fragSlug = nextFragId ? (fragranceMap.get(nextFragId)?.slug ?? null) : null;
    setSku(buildSuggestedSku(productSlug, fragSlug, nextVolLabel));
  }

  function openCreateForm() {
    const defaultFragId = fragrances.find((f) => f.is_active)?.id ?? "";
    const defaultVol = "250 ml";
    const fragSlug = defaultFragId ? (fragranceMap.get(defaultFragId)?.slug ?? null) : null;

    setEditingId(null);
    setFragranceId(defaultFragId);
    setVolumeLabel(defaultVol);
    setVolumeMl("250");
    setSku(buildSuggestedSku(productSlug, fragSlug, defaultVol));
    setSkuTouched(false);
    setPriceBRL("");
    setCompareAtPriceBRL("");
    setStockQuantity("5");
    setWeightGrams("450");
    setLengthCm("8");
    setWidthCm("8");
    setHeightCm("16");
    setImageUrl("");
    setIsActive(true);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }

  function openEditForm(variant: ProductVariantRow) {
    setEditingId(variant.id);
    setFragranceId(variant.fragrance_id ?? "");
    setVolumeLabel(variant.volume_label);
    setVolumeMl(variant.volume_ml !== null ? String(variant.volume_ml) : "");
    setSku(variant.sku);
    setSkuTouched(true);
    setPriceBRL(centsToInputValue(variant.price_cents));
    setCompareAtPriceBRL(
      variant.compare_at_price_cents !== null
        ? centsToInputValue(variant.compare_at_price_cents)
        : "",
    );
    setStockQuantity(String(variant.stock_quantity));
    setWeightGrams(String(variant.weight_grams));
    setLengthCm(String(variant.length_cm));
    setWidthCm(String(variant.width_cm));
    setHeightCm(String(variant.height_cm));
    setImageUrl(variant.image_url ?? "");
    setIsActive(variant.is_active);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  function handleSelectVolumeChip(chipLabel: string, chipMl: number) {
    setVolumeLabel(chipLabel);
    setVolumeMl(String(chipMl));
    refreshAutoSku(fragranceId, chipLabel);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    const parsedVolumeMl = volumeMl.trim() ? Number.parseInt(volumeMl.trim(), 10) : null;

    startTransition(async () => {
      const res = await saveProductVariantAction({
        id: editingId ?? undefined,
        productId,
        fragranceId: fragranceId || null,
        volumeLabel,
        volumeMl: parsedVolumeMl !== null && Number.isFinite(parsedVolumeMl) ? parsedVolumeMl : null,
        sku,
        priceBRL,
        compareAtPriceBRL,
        stockQuantity: Number.parseInt(stockQuantity || "0", 10) || 0,
        weightGrams: Number.parseInt(weightGrams || "0", 10) || 0,
        lengthCm: Number.parseFloat(lengthCm.replace(",", ".") || "0") || 0,
        widthCm: Number.parseFloat(widthCm.replace(",", ".") || "0") || 0,
        heightCm: Number.parseFloat(heightCm.replace(",", ".") || "0") || 0,
        imageUrl: imageUrl || null,
        isActive,
      });

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao salvar variação." });
        return;
      }

      setFeedback({ type: "success", text: res.message ?? "Variação salva." });
      setFormOpen(false);
      setEditingId(null);
      router.refresh();
    });
  }

  function handleDeleteVariant(variantId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteProductVariantAction(variantId);
      setConfirmDeleteId(null);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao excluir variação." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Variação excluída." });
      if (editingId === variantId) {
        setFormOpen(false);
        setEditingId(null);
      }
      router.refresh();
    });
  }

  return (
    <section
      id="variacoes"
      aria-labelledby="bloco-variacoes-heading"
      className="border border-areia bg-marfim-claro p-5 sm:p-6"
    >
      <div className="mb-5 flex flex-col gap-3 border-b border-areia pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-oliva-profundo">
            Bloco 3
          </span>
          <h2 id="bloco-variacoes-heading" className="mt-0.5 font-serif text-xl text-cafe">
            Variações (Fragrância × Volume, Preço e Estoque)
          </h2>
          <p className="mt-0.5 text-xs text-cafe-suave">
            Cadastre apenas as combinações disponíveis para este produto e ajuste o estoque em 1 toque.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex min-h-11 items-center justify-center gap-2 bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
        >
          <Plus size={17} />
          Nova variação
        </button>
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

      {/* Formulário de criação/edição da variação */}
      {formOpen && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="mb-6 space-y-5 border border-areia bg-marfim p-4 sm:p-5"
        >
          <div className="flex items-center justify-between border-b border-areia pb-3">
            <h3 className="font-serif text-lg text-cafe">
              {editingId ? "Editar variação" : "Adicionar variação"}
            </h3>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              aria-label="Fechar formulário de variação"
              className="flex h-8 w-8 items-center justify-center text-cafe-suave hover:text-cafe"
            >
              <X size={17} />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="var-frag" className="mb-1.5 block text-sm font-medium text-cafe">
                Fragrância
              </label>
              <select
                id="var-frag"
                value={fragranceId}
                onChange={(e) => {
                  const nextFrag = e.target.value;
                  setFragranceId(nextFrag);
                  refreshAutoSku(nextFrag, volumeLabel);
                }}
                className="h-11 w-full border border-areia bg-marfim-claro px-3 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              >
                <option value="">Sem fragrância específica (ex: kit/acessório)</option>
                {fragrances.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                    {!f.is_active ? " (inativa)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="var-vol-label" className="mb-1.5 block text-sm font-medium text-cafe">
                Rótulo de volume / tamanho *
              </label>
              <input
                id="var-vol-label"
                type="text"
                required
                value={volumeLabel}
                onChange={(e) => {
                  const val = e.target.value;
                  setVolumeLabel(val);
                  const inferred = inferMlFromLabel(val);
                  if (inferred) {
                    setVolumeMl(inferred);
                  }
                  refreshAutoSku(fragranceId, val);
                }}
                placeholder="Ex.: 250 ml"
                className="h-11 w-full border border-areia bg-marfim-claro px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-cafe-suave">Sugestões rápidas:</span>
                {VOLUME_SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => handleSelectVolumeChip(s.label, s.ml)}
                    className={`border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                      volumeLabel.trim().toLowerCase() === s.label.toLowerCase()
                        ? "border-oliva-profundo bg-oliva-profundo text-marfim-claro"
                        : "border-areia bg-marfim-claro text-cafe hover:border-oliva-profundo"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="var-vol-ml" className="mb-1.5 block text-sm font-medium text-cafe">
                Volume numérico (ml)
              </label>
              <input
                id="var-vol-ml"
                type="number"
                min={1}
                inputMode="numeric"
                value={volumeMl}
                onChange={(e) => setVolumeMl(e.target.value)}
                placeholder="Ex.: 250"
                className="h-11 w-full border border-areia bg-marfim-claro px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="var-sku" className="text-sm font-medium text-cafe">
                  Código SKU *
                </label>
                {skuTouched && (
                  <button
                    type="button"
                    onClick={() => {
                      setSkuTouched(false);
                      refreshAutoSku(fragranceId, volumeLabel, true);
                    }}
                    className="text-xs text-oliva-profundo underline underline-offset-2"
                  >
                    Sugerir SKU
                  </button>
                )}
              </div>
              <input
                id="var-sku"
                type="text"
                required
                value={sku}
                onChange={(e) => {
                  setSkuTouched(true);
                  setSku(e.target.value.toUpperCase());
                }}
                placeholder="DIF-LAV-250ML"
                className="h-11 w-full border border-areia bg-marfim-claro px-3.5 font-mono text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="var-price" className="mb-1.5 block text-sm font-medium text-cafe">
                Preço de venda (R$) *
              </label>
              <input
                id="var-price"
                type="text"
                inputMode="decimal"
                required
                value={priceBRL}
                onChange={(e) => setPriceBRL(e.target.value)}
                placeholder="79,90"
                className="h-11 w-full border border-areia bg-marfim-claro px-3.5 text-base font-medium text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="var-compare" className="mb-1.5 block text-sm font-medium text-cafe">
                Preço &ldquo;De&rdquo; opcional (R$)
              </label>
              <input
                id="var-compare"
                type="text"
                inputMode="decimal"
                value={compareAtPriceBRL}
                onChange={(e) => setCompareAtPriceBRL(e.target.value)}
                placeholder="94,90"
                className="h-11 w-full border border-areia bg-marfim-claro px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="var-stock" className="mb-1.5 block text-sm font-medium text-cafe">
                Estoque disponível *
              </label>
              <input
                id="var-stock"
                type="number"
                min={0}
                inputMode="numeric"
                required
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                className="h-11 w-full border border-areia bg-marfim-claro px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>
          </div>

          {/* Peso e dimensões para cálculo de frete */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-cafe-suave">
              Peso e medidas da embalagem (para cálculo de frete)
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="var-weight" className="mb-1 block text-xs font-medium text-cafe">
                  Peso (gramas)
                </label>
                <input
                  id="var-weight"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(e.target.value)}
                  className="h-10 w-full border border-areia bg-marfim-claro px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="var-length" className="mb-1 block text-xs font-medium text-cafe">
                  Comprimento (cm)
                </label>
                <input
                  id="var-length"
                  type="text"
                  inputMode="decimal"
                  value={lengthCm}
                  onChange={(e) => setLengthCm(e.target.value)}
                  className="h-10 w-full border border-areia bg-marfim-claro px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="var-width" className="mb-1 block text-xs font-medium text-cafe">
                  Largura (cm)
                </label>
                <input
                  id="var-width"
                  type="text"
                  inputMode="decimal"
                  value={widthCm}
                  onChange={(e) => setWidthCm(e.target.value)}
                  className="h-10 w-full border border-areia bg-marfim-claro px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="var-height" className="mb-1 block text-xs font-medium text-cafe">
                  Altura (cm)
                </label>
                <input
                  id="var-height"
                  type="text"
                  inputMode="decimal"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="h-10 w-full border border-areia bg-marfim-claro px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Seletor visual de foto específica da variação */}
          <div>
            <p className="mb-2 text-sm font-medium text-cafe">
              Foto específica desta variação (opcional)
            </p>
            {images.length === 0 ? (
              <p className="text-xs text-cafe-suave">
                Envie fotos no <strong>Bloco 2</strong> acima caso queira associar uma foto específica a esta variação.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  className={`flex h-16 items-center justify-center border px-3 text-xs font-medium transition-colors ${
                    imageUrl === ""
                      ? "border-oliva-profundo bg-oliva-profundo text-marfim-claro"
                      : "border-areia bg-marfim-claro text-cafe hover:border-oliva-profundo"
                  }`}
                >
                  Usar foto padrão
                </button>

                {images.map((img, i) => {
                  const selected = imageUrl === img.url;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setImageUrl(img.url)}
                      title={img.alt_text ?? `Foto ${i + 1}`}
                      className={`relative h-16 w-16 overflow-hidden border-2 transition-all ${
                        selected ? "border-oliva-profundo ring-2 ring-oliva-profundo/30" : "border-areia"
                      }`}
                    >
                      <Image
                        src={img.url}
                        alt={img.alt_text ?? `Foto ${i + 1}`}
                        fill
                        sizes="64px"
                        unoptimized={shouldBypassOptimizer(img.url)}
                        className="object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-3 pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-5 w-5 accent-oliva-profundo"
            />
            <span className="text-sm font-medium text-cafe">Variação disponível na loja</span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-areia pt-4">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="min-h-11 border border-areia bg-marfim-claro px-4 text-sm font-medium text-cafe"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-11 items-center gap-2 bg-oliva-profundo px-6 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe disabled:opacity-60"
            >
              {isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {editingId ? "Salvar variação" : "Adicionar variação"}
            </button>
          </div>
        </form>
      )}

      {/* Lista de variações cadastradas */}
      {variants.length === 0 ? (
        <div className="border border-dashed border-areia bg-marfim/60 p-8 text-center">
          <p className="text-sm font-medium text-cafe">Nenhuma variação cadastrada</p>
          <p className="mt-1 text-xs text-cafe-suave">
            Um produto precisa de pelo menos uma variação ativa para ser comprado na loja.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-areia border border-areia bg-marfim">
          {variants.map((v) => {
            const frag = v.fragrance_id ? fragranceMap.get(v.fragrance_id) : null;
            const lowStock = v.is_active && v.stock_quantity <= 3;

            return (
              <li
                key={v.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  {v.image_url && (
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden border border-areia bg-papel">
                      <Image
                        src={v.image_url}
                        alt={v.volume_label}
                        fill
                        sizes="48px"
                        unoptimized={shouldBypassOptimizer(v.image_url)}
                        className="object-cover"
                      />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-cafe">
                        {frag ? frag.name : "Sem fragrância específica"}
                      </span>
                      <span className="border border-areia bg-marfim-claro px-2 py-0.5 text-xs font-medium text-cafe">
                        {v.volume_label}
                      </span>
                      {!v.is_active && (
                        <span className="border border-areia bg-marfim-claro px-2 py-0.5 text-[11px] text-cafe-suave">
                          Inativa
                        </span>
                      )}
                      {lowStock && (
                        <span className="inline-flex items-center gap-1 border border-terracota/40 bg-terracota/10 px-2 py-0.5 text-[11px] font-medium text-terracota">
                          <AlertTriangle size={11} />
                          {v.stock_quantity === 0 ? "Sem estoque" : "Estoque baixo"}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-cafe-suave">
                      <span className="font-semibold text-cafe">{formatBRL(v.price_cents)}</span>
                      {v.compare_at_price_cents !== null && (
                        <span className="line-through">
                          {formatBRL(v.compare_at_price_cents)}
                        </span>
                      )}
                      <span className="font-mono">SKU: {v.sku}</span>
                      <span>
                        {v.weight_grams}g · {v.length_cm}×{v.width_cm}×{v.height_cm}cm
                      </span>
                    </div>
                  </div>
                </div>

                {/* Atalho rápido de estoque + ações */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-areia/70 pt-3 sm:justify-end sm:border-0 sm:pt-0">
                  <QuickStockRowControl
                    variantId={v.id}
                    initialStock={v.stock_quantity}
                    onSaved={(nextQty) => {
                      setVariants((prev) =>
                        prev.map((row) =>
                          row.id === v.id ? { ...row, stock_quantity: nextQty } : row,
                        ),
                      );
                    }}
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(v)}
                      title="Editar variação"
                      className="inline-flex h-9 items-center gap-1 border border-areia bg-marfim-claro px-2.5 text-xs font-medium text-cafe hover:border-oliva-profundo"
                    >
                      <Edit2 size={13} />
                      Editar
                    </button>

                    {confirmDeleteId === v.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteVariant(v.id)}
                          className="h-9 bg-terracota px-2.5 text-xs font-medium text-marfim-claro"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-9 border border-areia bg-marfim-claro px-2 text-xs text-cafe"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setConfirmDeleteId(v.id)}
                        title="Excluir variação"
                        className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim-claro text-cafe-suave hover:border-terracota hover:text-terracota"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
