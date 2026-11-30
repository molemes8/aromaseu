"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { OrderStatus, PaymentStatus } from "@/types/database";

const POLL_INTERVAL_MS = 5000;
const MAX_POLL_DURATION_MS = 2 * 60 * 1000; // 2 minutos

interface OrderStatusWatcherProps {
  orderNumber: string;
  token: string;
  initialStatus: OrderStatus;
  initialPaymentStatus: PaymentStatus;
}

/**
 * Consulta GET /api/orders/status a cada 5s (por até 2 min) enquanto o pagamento estiver pendente,
 * atualizando a página automaticamente assim que o webhook (ex.: Pix) confirmar o pagamento.
 */
export function OrderStatusWatcher({
  orderNumber,
  token,
  initialStatus,
  initialPaymentStatus,
}: OrderStatusWatcherProps) {
  const router = useRouter();
  const [polling, setPolling] = useState(initialPaymentStatus === "pending");

  useEffect(() => {
    if (initialPaymentStatus !== "pending") {
      setPolling(false);
      return;
    }

    setPolling(true);
    const startedAt = Date.now();
    let cancelled = false;

    const timer = window.setInterval(async () => {
      if (cancelled) return;
      if (Date.now() - startedAt >= MAX_POLL_DURATION_MS) {
        window.clearInterval(timer);
        setPolling(false);
        return;
      }

      try {
        const qs = new URLSearchParams({ orderNumber, token }).toString();
        const res = await fetch(`/api/orders/status?${qs}`, { cache: "no-store" });
        if (!res.ok) return;

        const data = (await res.json()) as {
          status?: OrderStatus;
          paymentStatus?: PaymentStatus;
        };

        if (
          (data.paymentStatus && data.paymentStatus !== initialPaymentStatus) ||
          (data.status && data.status !== initialStatus)
        ) {
          window.clearInterval(timer);
          setPolling(false);
          router.refresh();
        }
      } catch {
        // Ignora falha transitória e tenta no próximo ciclo
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [orderNumber, token, initialStatus, initialPaymentStatus, router]);

  if (!polling) return null;

  return (
    <p className="mt-3 text-xs text-cafe-suave" role="status" aria-live="polite">
      Verificando confirmação do pagamento automaticamente…
    </p>
  );
}
