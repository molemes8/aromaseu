"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Loader2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  reorderProductImagesAction,
  setPrimaryProductImageAction,
  updateProductImageAltAction,
} from "@/app/admin/(protected)/produtos/actions";
import { shouldBypassOptimizer } from "@/lib/catalog-utils";
import { compressImageToWebP } from "@/lib/images/compress";
import type { ProductImageRow } from "@/types/database";

interface ProductImagesManagerProps {
  productId: string;
  productName: string;
  images: ProductImageRow[];
  onImagesChange: (nextImages: ProductImageRow[]) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function ProductImagesManager({
  productId,
  productName,
  images,
  onImagesChange,
}: ProductImagesManagerProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const [uploadingState, setUploadingState] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) {
      return;
    }

    const files = Array.from(fileList);
    e.target.value = "";
    setFeedback(null);

    let totalOriginalBytes = 0;
    let totalCompressedBytes = 0;
    const uploadedRows: ProductImageRow[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const originalFile = files[i];
      totalOriginalBytes += originalFile.size;
      setUploadingState(
        `Comprimindo e enviando foto ${i + 1} de ${files.length} (${originalFile.name})...`,
      );

      try {
        const compressedFile = await compressImageToWebP(originalFile, {
          maxWidth: 1200,
          quality: 0.82,
        });
        totalCompressedBytes += compressedFile.size;

        const formData = new FormData();
        formData.set("productId", productId);
        formData.set("altText", productName);
        formData.set("file", compressedFile);

        const response = await fetch("/api/admin/upload", {
          method: "POST",
          body: formData,
        });

        const payload = (await response.json().catch(() => null)) as {
          ok?: boolean;
          image?: ProductImageRow;
          error?: string;
        } | null;

        if (!response.ok || !payload?.ok || !payload.image) {
          errors.push(`${originalFile.name}: ${payload?.error ?? "Falha no envio."}`);
        } else {
          uploadedRows.push(payload.image);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro ao comprimir imagem.";
        errors.push(`${originalFile.name}: ${msg}`);
      }
    }

    setUploadingState(null);

    if (uploadedRows.length > 0) {
      const merged = [...images, ...uploadedRows].sort((a, b) => {
        if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
        return a.display_order - b.display_order;
      });
      onImagesChange(merged);
      router.refresh();
    }

    if (errors.length > 0) {
      setFeedback({
        type: "error",
        text: errors.join(" · "),
      });
    } else if (uploadedRows.length > 0) {
      const reduction =
        totalOriginalBytes > 0
          ? Math.max(0, Math.round((1 - totalCompressedBytes / totalOriginalBytes) * 100))
          : 0;
      const countLabel = uploadedRows.length === 1 ? "1 foto enviada" : `${uploadedRows.length} fotos enviadas`;
      setFeedback({
        type: "success",
        text: `${countLabel} em WebP (${formatFileSize(totalOriginalBytes)} → ${formatFileSize(totalCompressedBytes)}${
          reduction > 0 ? `, -${reduction}%` : ""
        }).`,
      });
    }
  }

  function handleSetPrimary(imageId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await setPrimaryProductImageAction(productId, imageId);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao definir foto principal." });
        return;
      }
      const next = images
        .map((img) => ({ ...img, is_primary: img.id === imageId }))
        .sort((a, b) => {
          if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
          return a.display_order - b.display_order;
        });
      onImagesChange(next);
      setFeedback({ type: "success", text: "Foto principal atualizada." });
      router.refresh();
    });
  }

  function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) return;

    const reordered = [...images];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const updatedWithOrder = reordered.map((img, idx) => ({
      ...img,
      display_order: idx,
    }));

    onImagesChange(updatedWithOrder);
    setFeedback(null);

    startTransition(async () => {
      const res = await reorderProductImagesAction(
        productId,
        updatedWithOrder.map((img) => img.id),
      );
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao reordenar fotos." });
      }
      router.refresh();
    });
  }

  function handleSaveAlt(image: ProductImageRow) {
    const nextAlt = altDrafts[image.id] ?? image.alt_text ?? "";
    setFeedback(null);

    startTransition(async () => {
      const res = await updateProductImageAltAction(productId, image.id, nextAlt);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao salvar descrição." });
        return;
      }
      onImagesChange(
        images.map((img) => (img.id === image.id ? { ...img, alt_text: nextAlt.trim() || null } : img)),
      );
      setFeedback({ type: "success", text: "Texto alternativo da foto salvo." });
      router.refresh();
    });
  }

  function handleDeleteImage(image: ProductImageRow) {
    setFeedback(null);
    startTransition(async () => {
      const response = await fetch("/api/admin/upload", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageId: image.id }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      setConfirmDeleteId(null);

      if (!response.ok || !payload?.ok) {
        setFeedback({
          type: "error",
          text: payload?.error ?? "Não foi possível excluir a imagem.",
        });
        return;
      }

      const remaining = images.filter((img) => img.id !== image.id);
      if (image.is_primary && remaining.length > 0) {
        remaining[0] = { ...remaining[0], is_primary: true };
      }
      onImagesChange(remaining);
      setFeedback({ type: "success", text: "Foto removida do produto e do Storage." });
      router.refresh();
    });
  }

  const isBusy = Boolean(uploadingState) || isPending;

  return (
    <section
      id="fotos"
      aria-labelledby="bloco-fotos-heading"
      className="border border-areia bg-marfim-claro p-5 sm:p-6"
    >
      <div className="mb-5 flex flex-col gap-3 border-b border-areia pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-oliva-profundo">
            Bloco 2
          </span>
          <h2 id="bloco-fotos-heading" className="mt-0.5 font-serif text-xl text-cafe">
            Fotos do Produto
          </h2>
          <p className="mt-0.5 text-xs text-cafe-suave">
            As imagens são redimensionadas (máx. 1200px) e comprimidas em WebP no seu aparelho antes do envio.
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            multiple
            onChange={handleFilesSelected}
            className="sr-only"
            id="upload-product-photos"
            disabled={isBusy}
          />
          <label
            htmlFor="upload-product-photos"
            className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe ${
              isBusy ? "pointer-events-none opacity-60" : ""
            }`}
          >
            {uploadingState ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Camera size={17} />
            )}
            <span>{uploadingState ? "Enviando..." : "Adicionar fotos"}</span>
          </label>
        </div>
      </div>

      {uploadingState && (
        <div className="mb-4 flex items-center gap-2.5 border border-oliva-profundo/30 bg-marfim px-4 py-3 text-sm text-cafe">
          <Loader2 size={16} className=" shrink-0 animate-spin text-oliva-profundo" />
          <span>{uploadingState}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`mb-4 flex items-start justify-between gap-3 border px-4 py-3 text-sm ${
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

      {images.length === 0 ? (
        <div className="border border-dashed border-areia bg-marfim/60 p-8 text-center">
          <p className="text-sm font-medium text-cafe">Nenhuma foto enviada para este produto</p>
          <p className="mt-1 text-xs text-cafe-suave">
            Toque em <strong>Adicionar fotos</strong> acima para escolher da galeria ou tirar foto com o celular.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((img, index) => {
            const currentAlt = altDrafts[img.id] ?? img.alt_text ?? "";
            const altChanged =
              altDrafts[img.id] !== undefined && altDrafts[img.id] !== (img.alt_text ?? "");

            return (
              <li
                key={img.id}
                className="flex flex-col border border-areia bg-marfim p-3"
              >
                <div className="relative aspect-square w-full overflow-hidden border border-areia bg-papel">
                  <Image
                    src={img.url}
                    alt={img.alt_text ?? productName}
                    fill
                    sizes="(max-width: 640px) 100vw, 320px"
                    unoptimized={shouldBypassOptimizer(img.url)}
                    className="object-cover"
                  />
                  {img.is_primary && (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 bg-oliva-profundo px-2.5 py-1 text-[11px] font-medium text-marfim-claro">
                      <Star size={11} className="fill-current" />
                      Foto principal
                    </span>
                  )}
                </div>

                {/* Edição de alt_text */}
                <div className="mt-3">
                  <label
                    htmlFor={`alt-${img.id}`}
                    className="mb-1 block text-xs font-medium text-cafe-suave"
                  >
                    Descrição da imagem (acessibilidade/SEO)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id={`alt-${img.id}`}
                      type="text"
                      value={currentAlt}
                      onChange={(e) =>
                        setAltDrafts((prev) => ({ ...prev, [img.id]: e.target.value }))
                      }
                      placeholder={productName}
                      className="h-9 min-w-0 flex-1 border border-areia bg-marfim-claro px-2.5 text-xs text-cafe focus:border-oliva-profundo focus:outline-none"
                    />
                    {altChanged && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSaveAlt(img)}
                        className="inline-flex h-9 shrink-0 items-center gap-1 bg-oliva-profundo px-2.5 text-xs font-medium text-marfim-claro"
                      >
                        <Check size={13} />
                        Salvar
                      </button>
                    )}
                  </div>
                </div>

                {/* Controles: Principal, Ordem, Excluir */}
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-areia pt-2.5">
                  <div className="flex items-center gap-1">
                    {!img.is_primary && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetPrimary(img.id)}
                        className="inline-flex h-8 items-center gap-1 border border-areia bg-marfim-claro px-2.5 text-xs font-medium text-cafe hover:border-oliva-profundo hover:text-oliva-profundo"
                      >
                        <Star size={12} />
                        Principal
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy || index === 0}
                      onClick={() => handleMove(index, -1)}
                      title="Mover para trás"
                      aria-label="Subir ordem da foto"
                      className="flex h-8 w-8 items-center justify-center border border-areia bg-marfim-claro text-cafe disabled:opacity-35"
                    >
                      <ArrowUp size={14} />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || index === images.length - 1}
                      onClick={() => handleMove(index, 1)}
                      title="Mover para frente"
                      aria-label="Descer ordem da foto"
                      className="flex h-8 w-8 items-center justify-center border border-areia bg-marfim-claro text-cafe disabled:opacity-35"
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>

                  {confirmDeleteId === img.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteImage(img)}
                        className="h-8 bg-terracota px-2.5 text-xs font-medium text-marfim-claro"
                      >
                        Excluir
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 border border-areia bg-marfim-claro px-2 text-xs text-cafe"
                      >
                        Não
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(img.id)}
                      aria-label="Excluir foto"
                      className="flex h-8 w-8 items-center justify-center border border-areia bg-marfim-claro text-cafe-suave hover:border-terracota hover:text-terracota"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
