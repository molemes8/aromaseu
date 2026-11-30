"use client";

import { useEffect, useId, useState } from "react";
import { formatBRL, formatBusinessDays, formatCEP, isValidCEP } from "@/lib/format";
import { requestShippingQuote } from "@/lib/shipping";
import type { ShippingOption } from "@/types/shipping";

interface ShippingEstimateProps {
  variantId: string | null;
  quantity: number;
}

export function ShippingEstimate({ variantId, quantity }: ShippingEstimateProps) {
  const inputId = useId();
  const [cep, setCep] = useState("");
  const [options, setOptions] = useState<ShippingOption[] | null>(null);
  const [productionDays, setProductionDays] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  // Limpa cotação anterior se o cliente trocar variante ou quantidade
  useEffect(() => {
    setOptions(null);
    setMessage(null);
    setError(false);
  }, [variantId, quantity]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidCEP(cep)) {
      setError(true);
      setOptions(null);
      setMessage("Informe um CEP válido com 8 dígitos.");
      return;
    }

    if (!variantId) {
      setError(true);
      setOptions(null);
      setMessage("Selecione uma opção disponível para calcular a entrega.");
      return;
    }

    setLoading(true);
    setError(false);
    setMessage(null);

    const result = await requestShippingQuote(cep, [
      { variantId, quantity: Math.max(1, quantity) },
    ]);

    if (result.status !== "ok") {
      setError(true);
      setOptions(null);
      setMessage(result.message);
    } else {
      setError(false);
      setOptions(result.options);
      setProductionDays(result.productionDays);
      setMessage(result.message ?? null);
    }

    setLoading(false);
  }

  return (
    <form onSubmit={onSubmit} className="border border-areia px-4 py-4" noValidate>
      <label htmlFor={inputId} className="text-sm font-medium text-cafe">
        Calcular entrega
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id={inputId}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="00000-000"
          maxLength={9}
          value={cep}
          onChange={(e) => {
            setCep(formatCEP(e.target.value));
            setMessage(null);
            setOptions(null);
            setError(false);
          }}
          aria-invalid={error}
          aria-describedby={message ? `${inputId}-msg` : undefined}
          className="min-h-11 min-w-0 flex-1 border border-areia bg-marfim-claro px-3 text-base text-cafe placeholder:text-cafe-suave/60"
        />
        <button
          type="submit"
          disabled={loading || !variantId}
          className="min-h-11 border border-oliva-profundo px-5 text-sm font-medium text-oliva-profundo transition-colors hover:bg-oliva-profundo hover:text-marfim-claro disabled:opacity-50"
        >
          {loading ? "Calculando…" : "Calcular"}
        </button>
      </div>

      {message && (
        <p
          id={`${inputId}-msg`}
          role="status"
          className={`mt-3 text-sm ${error ? "text-terracota" : "text-cafe-suave"}`}
        >
          {message}
        </p>
      )}

      {options && options.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-areia/80 pt-3" role="status">
          <ul className="divide-y divide-areia/60">
            {options.map((opt) => (
              <li key={opt.id} className="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-cafe">{opt.name}</p>
                  <p className="text-xs text-cafe-suave">
                    {opt.totalDays === 0
                      ? opt.ruleType === "pickup"
                        ? "Disponível para retirada mediante confirmação"
                        : "Entrega no mesmo dia útil"
                      : `Prazo estimado: até ${formatBusinessDays(opt.totalDays)}`}
                  </p>
                  {opt.description && (
                    <p className="mt-0.5 text-xs text-cafe-suave">{opt.description}</p>
                  )}
                </div>
                <span className="shrink-0 text-sm font-medium text-cafe">
                  {opt.priceCents === 0 ? "Grátis" : formatBRL(opt.priceCents)}
                </span>
              </li>
            ))}
          </ul>
          {productionDays > 0 && (
            <p className="pt-1 text-xs text-cafe-suave">
              Prazos já incluem {formatBusinessDays(productionDays)} de produção artesanal.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
