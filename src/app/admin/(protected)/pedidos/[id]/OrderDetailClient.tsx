"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Send,
  Truck,
  X,
} from "lucide-react";
import { ORDER_STATUS_LABELS } from "@/lib/orders/status-labels";
import type { OrderStatus } from "@/types/database";
import { saveOrderTrackingAction, updateOrderStatusAction } from "../actions";

const ALL_STATUSES: OrderStatus[] = [
  "pending_payment",
  "paid",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];

interface OrderCopyAndWhatsAppBarProps {
  orderNumber: string;
  customerFirstName: string;
  whatsappDigits: string;
  publicTrackingPath: string;
  publicTrackingFullUrl: string;
}

export function OrderHeaderQuickActions({
  orderNumber,
  customerFirstName,
  whatsappDigits,
  publicTrackingPath,
  publicTrackingFullUrl,
}: OrderCopyAndWhatsAppBarProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyLink() {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const urlToCopy = origin ? `${origin}${publicTrackingPath}` : publicTrackingFullUrl;

    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback caso clipboard não esteja disponível
    }
  }

  const whatsappGreeting = encodeURIComponent(
    `Olá, ${customerFirstName}! Aqui é da Aroma Seu sobre o seu pedido ${orderNumber}.`,
  );
  const whatsappHref = whatsappDigits
    ? `https://wa.me/55${whatsappDigits}?text=${whatsappGreeting}`
    : null;

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={handleCopyLink}
        className="inline-flex min-h-10 items-center gap-1.5 border border-areia bg-marfim-claro px-3.5 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo sm:text-sm"
      >
        {copied ? <Check size={15} className="text-oliva-profundo" /> : <Copy size={15} />}
        <span>{copied ? "Link copiado!" : "Copiar link do cliente"}</span>
      </button>

      <a
        href={publicTrackingPath}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-10 items-center gap-1.5 border border-areia bg-marfim-claro px-3 text-xs font-medium text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo sm:text-sm"
        title="Abrir página pública do pedido"
      >
        <span>Ver página</span>
        <ExternalLink size={14} />
      </a>

      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center gap-1.5 bg-oliva-profundo px-4 text-xs font-medium text-marfim-claro transition-colors hover:bg-cafe sm:text-sm"
        >
          <MessageCircle size={15} />
          <span>Falar no WhatsApp</span>
        </a>
      )}
    </div>
  );
}

interface OrderActionPanelsProps {
  orderId: string;
  orderNumber: string;
  customerFirstName: string;
  whatsappDigits: string;
  currentStatus: OrderStatus;
  currentNotes: string | null;
  currentTrackingCode: string | null;
  stockDeducted: boolean;
  publicTrackingPath: string;
  publicTrackingFullUrl: string;
}

export function OrderActionPanels({
  orderId,
  orderNumber,
  customerFirstName,
  whatsappDigits,
  currentStatus,
  currentNotes,
  currentTrackingCode,
  stockDeducted,
  publicTrackingPath,
  publicTrackingFullUrl,
}: OrderActionPanelsProps) {
  const router = useRouter();
  const [isStatusPending, startStatusTransition] = useTransition();
  const [isTrackingPending, startTrackingTransition] = useTransition();

  // Estado do Painel 1: Status + Observações
  const [status, setStatus] = useState<OrderStatus>(currentStatus);
  const [notes, setNotes] = useState(currentNotes ?? "");
  const [restoreStock, setRestoreStock] = useState(true);
  const [deductStock, setDeductStock] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Estado do Painel 2: Rastreio & Envio
  const [trackingCode, setTrackingCode] = useState(currentTrackingCode ?? "");
  const [markAsShipped, setMarkAsShipped] = useState(
    currentStatus !== "shipped" && currentStatus !== "delivered",
  );
  const [trackingFeedback, setTrackingFeedback] = useState<{
    type: "success" | "error";
    text: string;
    warning?: string;
  } | null>(null);

  useEffect(() => {
    setStatus(currentStatus);
    setMarkAsShipped(currentStatus !== "shipped" && currentStatus !== "delivered");
  }, [currentStatus]);

  useEffect(() => {
    setNotes(currentNotes ?? "");
  }, [currentNotes]);

  useEffect(() => {
    setTrackingCode(currentTrackingCode ?? "");
  }, [currentTrackingCode]);

  const showRestoreStockOption =
    (status === "cancelled" || status === "refunded") && stockDeducted;
  const showDeductStockOption = status === "paid" && !stockDeducted;

  function handleStatusChange(nextStatus: OrderStatus) {
    setStatus(nextStatus);
    if (nextStatus === "cancelled" || nextStatus === "refunded") {
      setRestoreStock(true);
    }
    if (nextStatus === "paid" && !stockDeducted) {
      setDeductStock(false);
    }
  }

  function handleStatusSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatusFeedback(null);

    startStatusTransition(async () => {
      const res = await updateOrderStatusAction({
        orderId,
        status,
        notes,
        restoreStock: showRestoreStockOption ? restoreStock : false,
        deductStock: showDeductStockOption ? deductStock : false,
      });

      if (!res.ok) {
        setStatusFeedback({
          type: "error",
          text: res.error ?? "Erro ao atualizar status do pedido.",
        });
        return;
      }

      setStatusFeedback({
        type: "success",
        text: res.message ?? "Status do pedido atualizado.",
      });
      router.refresh();
    });
  }

  function handleTrackingSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTrackingFeedback(null);

    startTrackingTransition(async () => {
      const res = await saveOrderTrackingAction({
        orderId,
        trackingCode,
        markAsShipped,
      });

      if (!res.ok) {
        setTrackingFeedback({
          type: "error",
          text: res.error ?? "Erro ao salvar código de rastreio.",
        });
        return;
      }

      setTrackingFeedback({
        type: "success",
        text: res.message ?? "Código de rastreio salvo.",
        warning: res.warning,
      });
      router.refresh();
    });
  }

  const effectiveTracking = (currentTrackingCode || trackingCode).trim();
  const trackingUrlForWhatsApp =
    typeof window !== "undefined" && window.location.origin
      ? `${window.location.origin}${publicTrackingPath}`
      : publicTrackingFullUrl;

  const whatsappTrackingHref =
    effectiveTracking && whatsappDigits
      ? `https://wa.me/55${whatsappDigits}?text=${encodeURIComponent(
          `Olá, ${customerFirstName}! Tudo bem? ✨\n\nSeu pedido ${orderNumber} da Aroma Seu já foi enviado com todo carinho!\n\n📦 Código de rastreio: ${effectiveTracking}\n🔗 Acompanhe seu pedido aqui: ${trackingUrlForWhatsApp}\n\nQualquer dúvida, estamos à disposição!`,
        )}`
      : null;

  return (
    <div className="space-y-6">
      {/* Painel 1: Código de Rastreio & Envio */}
      <form
        onSubmit={handleTrackingSubmit}
        className="space-y-4 border border-areia bg-marfim-claro p-5"
      >
        <div className="flex items-center gap-2 border-b border-areia pb-3">
          <Truck size={18} className="text-oliva-profundo" />
          <h2 className="font-serif text-lg text-cafe">Código de Rastreio & Envio</h2>
        </div>

        {trackingFeedback && (
          <div
            role="status"
            className={`space-y-1.5 border px-3.5 py-3 text-xs sm:text-sm ${
              trackingFeedback.type === "success"
                ? "border-oliva-profundo/40 bg-oliva-claro/20 text-cafe"
                : "border-terracota/50 bg-terracota/10 text-cafe"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{trackingFeedback.text}</p>
              <button
                type="button"
                onClick={() => setTrackingFeedback(null)}
                aria-label="Fechar aviso"
                className="shrink-0 text-cafe-suave hover:text-cafe"
              >
                <X size={15} />
              </button>
            </div>
            {trackingFeedback.warning && (
              <p className="text-xs leading-relaxed text-cafe-suave">{trackingFeedback.warning}</p>
            )}
          </div>
        )}

        <div>
          <label htmlFor="order-tracking" className="mb-1.5 block text-sm font-medium text-cafe">
            Código de rastreio
          </label>
          <input
            id="order-tracking"
            type="text"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            placeholder="Ex.: QN123456789BR"
            className="h-11 w-full border border-areia bg-marfim px-3.5 font-mono text-sm text-cafe placeholder:font-sans placeholder:text-cafe-suave/70 focus:border-oliva-profundo focus:outline-none"
          />
        </div>

        {currentStatus !== "shipped" && currentStatus !== "delivered" && (
          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={markAsShipped}
              onChange={(e) => setMarkAsShipped(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-oliva-profundo"
            />
            <span className="text-sm text-cafe">Marcar pedido como Enviado</span>
          </label>
        )}

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="submit"
            disabled={isTrackingPending}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 bg-oliva-profundo px-4 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe disabled:opacity-60"
          >
            {isTrackingPending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Send size={15} />
            )}
            Salvar rastreio
          </button>

          {whatsappTrackingHref && (
            <a
              href={whatsappTrackingHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-oliva-profundo bg-marfim px-4 text-sm font-medium text-oliva-profundo transition-colors hover:bg-oliva-profundo hover:text-marfim-claro"
            >
              <MessageCircle size={16} />
              Enviar rastreio no WhatsApp
            </a>
          )}
        </div>
      </form>

      {/* Painel 2: Atualizar Status e Anotações */}
      <form
        onSubmit={handleStatusSubmit}
        className="space-y-4 border border-areia bg-marfim-claro p-5"
      >
        <div className="border-b border-areia pb-3">
          <h2 className="font-serif text-lg text-cafe">Status do Pedido & Anotações</h2>
        </div>

        {statusFeedback && (
          <div
            role="status"
            className={`flex items-start justify-between gap-2 border px-3.5 py-3 text-xs sm:text-sm ${
              statusFeedback.type === "success"
                ? "border-oliva-profundo/40 bg-oliva-claro/20 text-cafe"
                : "border-terracota/50 bg-terracota/10 text-cafe"
            }`}
          >
            <span>{statusFeedback.text}</span>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              aria-label="Fechar aviso"
              className="shrink-0 text-cafe-suave hover:text-cafe"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div>
          <label htmlFor="order-status" className="mb-1.5 block text-sm font-medium text-cafe">
            Status operacional
          </label>
          <select
            id="order-status"
            value={status}
            onChange={(e) => handleStatusChange(e.target.value as OrderStatus)}
            className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
          >
            {ALL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {ORDER_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>

        {showRestoreStockOption && (
          <div className="border border-terracota/40 bg-terracota/10 p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={restoreStock}
                onChange={(e) => setRestoreStock(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-oliva-profundo"
              />
              <span className="text-xs leading-relaxed text-cafe sm:text-sm">
                <strong className="block font-medium">
                  Devolver itens ao estoque automaticamente
                </strong>
                Soma as quantidades deste pedido de volta às variações no catálogo.
              </span>
            </label>
          </div>
        )}

        {showDeductStockOption && (
          <div className="border border-oliva-profundo/35 bg-oliva-claro/20 p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={deductStock}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-oliva-profundo"
              />
              <span className="text-xs leading-relaxed text-cafe sm:text-sm">
                <strong className="block font-medium">Baixar estoque automaticamente</strong>
                Este pedido ainda não teve o estoque deduzido. Marque se desejar descontar as
                unidades agora.
              </span>
            </label>
          </div>
        )}

        <div>
          <label htmlFor="order-notes" className="mb-1.5 block text-sm font-medium text-cafe">
            Observações e anotações internas
          </label>
          <textarea
            id="order-notes"
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Anotações da loja ou recado enviado pelo cliente no checkout."
            className="w-full border border-areia bg-marfim p-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
          />
          <p className="mt-1 flex items-center gap-1 text-[11px] text-cafe-suave">
            <AlertTriangle size={12} className="shrink-0 text-cafe-suave" />
            Uso interno da operação (não exibido na página pública do pedido).
          </p>
        </div>

        <button
          type="submit"
          disabled={isStatusPending}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 bg-cafe px-4 text-sm font-medium text-marfim-claro transition-colors hover:bg-oliva-profundo disabled:opacity-60"
        >
          {isStatusPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
          Salvar status e anotações
        </button>
      </form>
    </div>
  );
}
