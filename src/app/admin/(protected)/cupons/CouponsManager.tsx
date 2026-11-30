"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Edit2, Loader2, Plus, Power, TicketPercent, Trash2, X } from "lucide-react";
import { centsToInputValue, formatBRL } from "@/lib/format";
import type { DiscountType } from "@/types/database";
import { deleteCouponAction, saveCouponAction, toggleCouponActiveAction } from "./actions";

export interface AdminCouponItem {
  id: string;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  min_order_cents: number;
  max_uses: number | null;
  uses_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
  ordersCount: number;
}

interface CouponsManagerProps {
  coupons: AdminCouponItem[];
}

type ComputedCouponStatus = "Ativo" | "Inativo" | "Expirado" | "Esgotado";

function computeCouponStatus(coupon: AdminCouponItem): ComputedCouponStatus {
  if (!coupon.is_active) return "Inativo";
  const now = Date.now();
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < now) {
    return "Expirado";
  }
  if (coupon.max_uses !== null && coupon.uses_count >= coupon.max_uses) {
    return "Esgotado";
  }
  return "Ativo";
}

function getStatusBadgeClass(status: ComputedCouponStatus): string {
  switch (status) {
    case "Ativo":
      return "border-oliva-profundo/35 bg-oliva-claro/25 text-oliva-profundo";
    case "Expirado":
    case "Esgotado":
      return "border-terracota/45 bg-terracota/10 text-terracota";
    case "Inativo":
    default:
      return "border-areia bg-marfim text-cafe-suave";
  }
}

function formatDiscountLabel(type: DiscountType, value: number): string {
  return type === "percentage" ? `${value}%` : formatBRL(value);
}

function formatShortDateBR(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatValidityRange(startsAt: string | null, expiresAt: string | null): string {
  if (!startsAt && !expiresAt) return "Sem data limite";
  if (startsAt && expiresAt) {
    return `${formatShortDateBR(startsAt)} até ${formatShortDateBR(expiresAt)}`;
  }
  if (startsAt) return `A partir de ${formatShortDateBR(startsAt)}`;
  return `Até ${formatShortDateBR(expiresAt)}`;
}

/**
 * Formata ISO UTC para `<input type="datetime-local" />` no fuso de Brasília (`America/Sao_Paulo`).
 */
function isoToDateTimeLocalBR(iso: string | null): string {
  if (!iso) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(iso));

    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    const rawH = parts.find((p) => p.type === "hour")?.value;
    const min = parts.find((p) => p.type === "minute")?.value;
    const h = rawH === "24" ? "00" : rawH;

    if (y && m && d && h && min) {
      return `${y}-${m}-${d}T${h}:${min}`;
    }
  } catch {
    // fallback
  }
  return "";
}

export function CouponsManager({ coupons }: CouponsManagerProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType>("percentage");
  const [discountValueInput, setDiscountValueInput] = useState("10");
  const [minOrderInput, setMinOrderInput] = useState("0,00");
  const [maxUsesInput, setMaxUsesInput] = useState("");
  const [startsAtInput, setStartsAtInput] = useState("");
  const [expiresAtInput, setExpiresAtInput] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  function openCreateForm() {
    setEditingId(null);
    setCode("");
    setDiscountType("percentage");
    setDiscountValueInput("10");
    setMinOrderInput("0,00");
    setMaxUsesInput("");
    setStartsAtInput("");
    setExpiresAtInput("");
    setIsActive(true);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }

  function openEditForm(coupon: AdminCouponItem) {
    setEditingId(coupon.id);
    setCode(coupon.code);
    setDiscountType(coupon.discount_type);
    setDiscountValueInput(
      coupon.discount_type === "percentage"
        ? String(coupon.discount_value)
        : centsToInputValue(coupon.discount_value),
    );
    setMinOrderInput(centsToInputValue(coupon.min_order_cents));
    setMaxUsesInput(coupon.max_uses !== null ? String(coupon.max_uses) : "");
    setStartsAtInput(isoToDateTimeLocalBR(coupon.starts_at));
    setExpiresAtInput(isoToDateTimeLocalBR(coupon.expires_at));
    setIsActive(coupon.is_active);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
  }

  function handleDiscountTypeChange(nextType: DiscountType) {
    setDiscountType(nextType);
    if (nextType === "percentage") {
      setDiscountValueInput("10");
    } else {
      setDiscountValueInput("15,00");
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveCouponAction({
        id: editingId ?? undefined,
        code,
        discountType,
        discountValueInput,
        minOrderInput,
        maxUsesInput,
        startsAtInput,
        expiresAtInput,
        isActive,
      });

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao salvar cupom." });
        return;
      }

      setFeedback({ type: "success", text: res.message ?? "Cupom salvo com sucesso." });
      setFormOpen(false);
      setEditingId(null);
      router.refresh();
    });
  }

  function handleToggleActive(coupon: AdminCouponItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleCouponActiveAction(coupon.id, !coupon.is_active);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao alterar status." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Status do cupom atualizado." });
      router.refresh();
    });
  }

  function handleDelete(coupon: AdminCouponItem) {
    if (coupon.uses_count > 0 || coupon.ordersCount > 0) {
      setFeedback({
        type: "error",
        text: `O cupom "${coupon.code}" já foi utilizado em pedidos e não pode ser excluído. Desative-o para pausar a campanha sem perder o histórico.`,
      });
      setConfirmDeleteId(null);
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteCouponAction(coupon.id);
      setConfirmDeleteId(null);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao excluir cupom." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Cupom excluído." });
      if (editingId === coupon.id) {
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
            Promoções
          </p>
          <h1 className="mt-1 font-serif text-2xl text-cafe sm:text-3xl">Cupons de Desconto</h1>
          <p className="mt-1 text-sm text-cafe-suave">
            Crie cupons percentuais ou em reais para campanhas sazonais e boas-vindas do quiz.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex min-h-11 items-center justify-center gap-2 bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
        >
          <Plus size={18} />
          Novo cupom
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
              {editingId ? "Editar cupom" : "Novo cupom"}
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

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="coupon-code" className="mb-1.5 block text-sm font-medium text-cafe">
                Código do cupom *
              </label>
              <input
                id="coupon-code"
                type="text"
                required
                maxLength={40}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\s+/g, "").toUpperCase())}
                placeholder="Ex.: BEMVINDA10"
                className="h-11 w-full border border-areia bg-marfim px-3.5 font-mono text-sm uppercase tracking-wider text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="coupon-type" className="mb-1.5 block text-sm font-medium text-cafe">
                Tipo de desconto *
              </label>
              <select
                id="coupon-type"
                value={discountType}
                onChange={(e) => handleDiscountTypeChange(e.target.value as DiscountType)}
                className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              >
                <option value="percentage">Percentual (%)</option>
                <option value="fixed_cents">Valor fixo (R$)</option>
              </select>
            </div>

            <div>
              <label htmlFor="coupon-val" className="mb-1.5 block text-sm font-medium text-cafe">
                {discountType === "percentage" ? "Percentual (1 a 100) *" : "Valor do desconto (R$) *"}
              </label>
              <input
                id="coupon-val"
                type="text"
                required
                inputMode={discountType === "percentage" ? "numeric" : "decimal"}
                value={discountValueInput}
                onChange={(e) => setDiscountValueInput(e.target.value)}
                placeholder={discountType === "percentage" ? "10" : "15,00"}
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="coupon-min" className="mb-1.5 block text-sm font-medium text-cafe">
                Pedido mínimo (R$)
              </label>
              <input
                id="coupon-min"
                type="text"
                inputMode="decimal"
                value={minOrderInput}
                onChange={(e) => setMinOrderInput(e.target.value)}
                placeholder="0,00"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-cafe-suave">0,00 = sem valor mínimo.</p>
            </div>

            <div>
              <label htmlFor="coupon-max" className="mb-1.5 block text-sm font-medium text-cafe">
                Limite máximo de usos
              </label>
              <input
                id="coupon-max"
                type="number"
                min={1}
                inputMode="numeric"
                value={maxUsesInput}
                onChange={(e) => setMaxUsesInput(e.target.value)}
                placeholder="Ilimitado"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-cafe-suave">Deixe vazio para usos ilimitados.</p>
            </div>

            <div>
              <label htmlFor="coupon-start" className="mb-1.5 block text-sm font-medium text-cafe">
                Início da vigência
              </label>
              <input
                id="coupon-start"
                type="datetime-local"
                value={startsAtInput}
                onChange={(e) => setStartsAtInput(e.target.value)}
                className="h-11 w-full border border-areia bg-marfim px-3 text-xs text-cafe focus:border-oliva-profundo focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="coupon-end" className="mb-1.5 block text-sm font-medium text-cafe">
                Expira em
              </label>
              <input
                id="coupon-end"
                type="datetime-local"
                value={expiresAtInput}
                onChange={(e) => setExpiresAtInput(e.target.value)}
                className="h-11 w-full border border-areia bg-marfim px-3 text-xs text-cafe focus:border-oliva-profundo focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-5 w-5 accent-oliva-profundo"
            />
            <span className="text-sm font-medium text-cafe">
              Cupom ativo para uso no checkout
            </span>
          </label>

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
              {editingId ? "Salvar alterações" : "Criar cupom"}
            </button>
          </div>
        </form>
      )}

      {/* Listagem */}
      {coupons.length === 0 ? (
        <div className="border border-areia bg-marfim-claro p-10 text-center">
          <TicketPercent size={28} className="mx-auto text-cafe-suave" strokeWidth={1.5} />
          <p className="mt-3 font-serif text-lg text-cafe">Nenhum cupom cadastrado</p>
          <p className="mt-1 text-sm text-cafe-suave">
            Clique em <strong>Novo cupom</strong> para criar sua primeira ação promocional.
          </p>
        </div>
      ) : (
        <>
          {/* Cards mobile (< md) */}
          <div className="space-y-3 md:hidden">
            {coupons.map((coupon) => {
              const status = computeCouponStatus(coupon);
              const isUsed = coupon.uses_count > 0 || coupon.ordersCount > 0;

              return (
                <article
                  key={coupon.id}
                  className="space-y-3 border border-areia bg-marfim-claro p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-semibold tracking-wider text-cafe">
                        {coupon.code}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-oliva-profundo">
                        {formatDiscountLabel(coupon.discount_type, coupon.discount_value)} de desconto
                      </p>
                    </div>
                    <span
                      className={`border px-2 py-0.5 text-xs font-medium ${getStatusBadgeClass(
                        status,
                      )}`}
                    >
                      {status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-cafe-suave">
                    <p>
                      Pedido mínimo:{" "}
                      <strong className="text-cafe">
                        {coupon.min_order_cents > 0
                          ? formatBRL(coupon.min_order_cents)
                          : "Sem mínimo"}
                      </strong>
                    </p>
                    <p>
                      Usos:{" "}
                      <strong className="text-cafe">
                        {coupon.max_uses !== null
                          ? `${coupon.uses_count} / ${coupon.max_uses}`
                          : `${coupon.uses_count} (ilimitado)`}
                      </strong>
                    </p>
                    <p>Vigência: {formatValidityRange(coupon.starts_at, coupon.expires_at)}</p>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 border-t border-areia pt-3">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleToggleActive(coupon)}
                      title={coupon.is_active ? "Desativar" : "Ativar"}
                      className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                    >
                      <Power size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(coupon)}
                      title="Editar"
                      className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                    >
                      <Edit2 size={15} />
                    </button>

                    {confirmDeleteId === coupon.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDelete(coupon)}
                          className="h-9 bg-terracota px-2.5 text-xs font-medium text-marfim-claro"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-9 border border-areia bg-marfim px-2 text-xs text-cafe"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          isUsed ? handleDelete(coupon) : setConfirmDeleteId(coupon.id)
                        }
                        title="Excluir"
                        className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe-suave hover:border-terracota hover:text-terracota"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Tabela desktop (>= md) */}
          <div className="hidden overflow-x-auto border border-areia bg-marfim-claro md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-areia bg-papel text-xs uppercase tracking-wider text-cafe-suave">
                  <th className="px-4 py-3 font-semibold">Código</th>
                  <th className="px-4 py-3 font-semibold">Desconto</th>
                  <th className="px-4 py-3 font-semibold">Pedido mínimo</th>
                  <th className="px-4 py-3 font-semibold">Usos</th>
                  <th className="px-4 py-3 font-semibold">Vigência</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-areia">
                {coupons.map((coupon) => {
                  const status = computeCouponStatus(coupon);
                  const isUsed = coupon.uses_count > 0 || coupon.ordersCount > 0;

                  return (
                    <tr key={coupon.id} className="hover:bg-marfim/50">
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold tracking-wider text-cafe">
                        {coupon.code}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-oliva-profundo">
                        {formatDiscountLabel(coupon.discount_type, coupon.discount_value)}
                      </td>
                      <td className="px-4 py-3.5 text-cafe">
                        {coupon.min_order_cents > 0 ? (
                          formatBRL(coupon.min_order_cents)
                        ) : (
                          <span className="text-xs text-cafe-suave">Sem mínimo</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-cafe">
                        {coupon.max_uses !== null
                          ? `${coupon.uses_count} / ${coupon.max_uses}`
                          : `${coupon.uses_count} · ilimitado`}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-cafe-suave">
                        {formatValidityRange(coupon.starts_at, coupon.expires_at)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleActive(coupon)}
                          title={coupon.is_active ? "Clique para pausar" : "Clique para ativar"}
                          className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${getStatusBadgeClass(
                            status,
                          )}`}
                        >
                          <Power size={12} />
                          {status}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(coupon)}
                            className="inline-flex h-8 items-center gap-1 border border-areia bg-marfim px-2.5 text-xs font-medium text-cafe hover:border-oliva-profundo"
                          >
                            <Edit2 size={13} />
                            Editar
                          </button>

                          {confirmDeleteId === coupon.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleDelete(coupon)}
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
                                isUsed ? handleDelete(coupon) : setConfirmDeleteId(coupon.id)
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
