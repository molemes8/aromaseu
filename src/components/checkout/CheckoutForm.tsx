"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { shouldBypassOptimizer } from "@/lib/catalog-utils";
import { formatBRL, formatBusinessDays, formatCEP, isValidCEP } from "@/lib/format";
import { requestShippingQuote } from "@/lib/shipping";
import {
  formatCPF,
  formatPhoneBR,
  isValidCPF,
  onlyDigits,
  validateCheckoutCustomerAndAddress,
} from "@/lib/validation/checkout";
import type { ShippingOption } from "@/types/shipping";

const IDEMPOTENCY_STORAGE_KEY = "aroma-seu:checkout:idempotency:v1";

interface AppliedCoupon {
  code: string;
  discountCents: number;
  message: string;
}

interface StoredIdempotency {
  fingerprint: string;
  key: string;
}

function getOrCreateIdempotencyKey(fingerprint: string): string {
  try {
    const raw = window.sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredIdempotency>;
      if (parsed.fingerprint === fingerprint && typeof parsed.key === "string" && parsed.key.length > 0) {
        return parsed.key;
      }
    }
  } catch {
    // fallback para nova chave em memória
  }

  const key = crypto.randomUUID();
  try {
    window.sessionStorage.setItem(
      IDEMPOTENCY_STORAGE_KEY,
      JSON.stringify({ fingerprint, key }),
    );
  } catch {
    // ignora storage bloqueado
  }
  return key;
}

function inputClasses(hasError?: boolean): string {
  return `mt-1.5 min-h-11 w-full border bg-marfim-claro px-3 text-base text-cafe placeholder:text-cafe-suave/60 ${
    hasError ? "border-terracota" : "border-areia"
  }`;
}

export function CheckoutForm() {
  const { items, hydrated, subtotalCents, openCart } = useCart();

  // Dados do cliente
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [cpf, setCpf] = useState("");

  // Endereço e entrega
  const [cep, setCep] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [stateUf, setStateUf] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");

  // Cotação de frete
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([]);
  const [shippingProductionDays, setShippingProductionDays] = useState(0);
  const [shippingMessage, setShippingMessage] = useState<string | null>(null);
  const [shippingError, setShippingError] = useState(false);
  const [selectedShippingId, setSelectedShippingId] = useState<string | null>(null);
  const [addressLookupNote, setAddressLookupNote] = useState<string | null>(null);
  const lastQuotedRef = useRef<string | null>(null);

  // Cupom
  const [couponInput, setCouponInput] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<{ text: string; error: boolean } | null>(
    null,
  );

  // Submissão
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [stockIssues, setStockIssues] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const itemsPayload = useMemo(
    () => items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
    [items],
  );
  const cartSignature = useMemo(
    () => itemsPayload.map((i) => `${i.variantId}:${i.quantity}`).join("|"),
    [itemsPayload],
  );

  const selectedShipping = useMemo(
    () => shippingOptions.find((o) => o.id === selectedShippingId) ?? null,
    [shippingOptions, selectedShippingId],
  );

  const requiresAddress = selectedShipping ? selectedShipping.requiresAddress : true;
  const discountCents = appliedCoupon?.discountCents ?? 0;
  const shippingCents = selectedShipping?.priceCents ?? 0;
  const totalCents = Math.max(0, subtotalCents - discountCents + shippingCents);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Busca endereço via ViaCEP (não bloqueia e sempre deixa editável)
  const lookupViaCep = useCallback(async (cepDigits: string) => {
    setAddressLookupNote(null);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (data.erro) {
        setAddressLookupNote("CEP não encontrado no preenchimento automático; preencha seu endereço abaixo.");
        return;
      }
      if (data.logradouro) setStreet(data.logradouro);
      if (data.bairro) setNeighborhood(data.bairro);
      if (data.localidade) setCity(data.localidade);
      if (data.uf) setStateUf(data.uf.toUpperCase());
      setFieldErrors((prev) => {
        const next = { ...prev };
        if (data.logradouro) delete next.street;
        if (data.bairro) delete next.neighborhood;
        if (data.localidade) delete next.city;
        if (data.uf) delete next.state;
        return next;
      });
    } catch {
      // Falha silenciosa do ViaCEP: o cliente pode preencher normalmente
    }
  }, []);

  // Consulta frete real no servidor
  const fetchShipping = useCallback(
    async (targetCep: string, alsoLookupAddress: boolean) => {
      if (!isValidCEP(targetCep) || itemsPayload.length === 0) return;

      const cepDigits = onlyDigits(targetCep);
      lastQuotedRef.current = `${cepDigits}::${cartSignature}`;
      setShippingLoading(true);
      setShippingError(false);
      setShippingMessage(null);

      if (alsoLookupAddress) {
        void lookupViaCep(cepDigits);
      }

      const result = await requestShippingQuote(cepDigits, itemsPayload);
      if (result.status !== "ok") {
        setShippingError(true);
        setShippingOptions([]);
        setSelectedShippingId(null);
        setShippingMessage(result.message);
      } else {
        setShippingError(false);
        setShippingOptions(result.options);
        setShippingProductionDays(result.productionDays);
        setShippingMessage(result.message ?? null);
        setSelectedShippingId((prev) =>
          prev && result.options.some((opt) => opt.id === prev)
            ? prev
            : (result.options[0]?.id ?? null),
        );
      }

      setShippingLoading(false);
    },
    [itemsPayload, cartSignature, lookupViaCep],
  );

  // Dispara automaticamente quando CEP completa 8 dígitos ou itens da sacola mudam
  useEffect(() => {
    if (!hydrated || itemsPayload.length === 0) return;
    const cepDigits = onlyDigits(cep);
    if (cepDigits.length !== 8) return;

    const quoteKey = `${cepDigits}::${cartSignature}`;
    if (lastQuotedRef.current === quoteKey) return;

    const shouldLookupViaCep = !lastQuotedRef.current?.startsWith(`${cepDigits}::`);
    void fetchShipping(cepDigits, shouldLookupViaCep);
  }, [cep, cartSignature, hydrated, itemsPayload.length, fetchShipping]);

  // Limpa cupom se os itens da sacola mudarem (para evitar desconto desatualizado)
  const prevCartSigForCoupon = useRef(cartSignature);
  useEffect(() => {
    if (prevCartSigForCoupon.current !== cartSignature) {
      prevCartSigForCoupon.current = cartSignature;
      if (appliedCoupon) {
        setAppliedCoupon(null);
        setCouponFeedback({
          text: "Sua sacola foi alterada. Aplique o cupom novamente para recalcular o desconto.",
          error: false,
        });
      }
    }
  }, [cartSignature, appliedCoupon]);

  async function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponFeedback({ text: "Digite o código do cupom.", error: true });
      return;
    }

    setCouponLoading(true);
    setCouponFeedback(null);

    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, items: itemsPayload }),
      });
      const data = (await res.json().catch(() => null)) as {
        valid?: boolean;
        couponCode?: string;
        discountCents?: number;
        message?: string;
      } | null;

      if (!data?.valid || typeof data.discountCents !== "number" || !data.couponCode) {
        setAppliedCoupon(null);
        setCouponFeedback({
          text: data?.message ?? "Não foi possível validar o cupom.",
          error: true,
        });
      } else {
        setAppliedCoupon({
          code: data.couponCode,
          discountCents: data.discountCents,
          message: data.message ?? `Cupom ${data.couponCode} aplicado.`,
        });
        setCouponInput(data.couponCode);
        setCouponFeedback({ text: data.message ?? `Cupom ${data.couponCode} aplicado.`, error: false });
      }
    } catch {
      setCouponFeedback({
        text: "Falha de conexão ao validar o cupom. Tente novamente.",
        error: true,
      });
    } finally {
      setCouponLoading(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponFeedback(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setStockIssues([]);

    if (!selectedShipping) {
      setSubmitError("Informe seu CEP e selecione uma opção de entrega para continuar.");
      return;
    }

    const validation = validateCheckoutCustomerAndAddress({
      customer: { name, email, phone, cpf },
      address: {
        cep,
        street,
        number,
        complement,
        neighborhood,
        city,
        state: stateUf,
        reference,
      },
      notes,
      requiresAddress: selectedShipping.requiresAddress,
    });

    if (!validation.ok) {
      setFieldErrors(validation.errors);
      setSubmitError("Revise os campos destacados antes de seguir para o pagamento.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    const fingerprint = JSON.stringify({
      cart: cartSignature,
      shipping: selectedShipping.id,
      coupon: appliedCoupon?.code ?? null,
      email: validation.data.customerEmail,
      cpf: validation.data.customerCpf,
      cep: validation.data.shippingAddress.cep,
      number: validation.data.shippingAddress.number,
    });
    const idempotencyKey = getOrCreateIdempotencyKey(fingerprint);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          items: itemsPayload,
          shippingOptionId: selectedShipping.id,
          couponCode: appliedCoupon?.code ?? undefined,
          customer: { name, email, phone, cpf },
          address: {
            cep,
            street,
            number,
            complement: complement.trim() || null,
            neighborhood,
            city,
            state: stateUf,
            reference: reference.trim() || null,
          },
          notes: notes.trim() || null,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        checkoutUrl?: string;
        orderUrl?: string;
        message?: string;
        fieldErrors?: Record<string, string>;
        stockIssues?: string[];
      } | null;

      if (!res.ok || !data?.checkoutUrl) {
        if (data?.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        if (Array.isArray(data?.stockIssues)) {
          setStockIssues(data.stockIssues);
        }
        setSubmitError(
          data?.message ?? "Não foi possível iniciar o pagamento agora. Tente novamente.",
        );
        setSubmitting(false);
        return;
      }

      window.location.assign(data.checkoutUrl);
    } catch {
      setSubmitError("Falha de conexão ao finalizar o pedido. Verifique sua internet e tente novamente.");
      setSubmitting(false);
    }
  }

  if (!hydrated) {
    return <div className="h-64" aria-hidden="true" />;
  }

  if (items.length === 0) {
    return (
      <div className="border border-areia bg-papel px-6 py-14 text-center">
        <p className="font-serif text-2xl text-cafe">Sua sacola está vazia</p>
        <p className="mt-3 text-sm text-cafe-suave">
          Escolha um aromatizador artesanal na loja para continuar com seu pedido.
        </p>
        <div className="mt-6">
          <ButtonLink href="/loja">Conhecer a loja</ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="grid gap-10 lg:grid-cols-[1fr_400px] lg:items-start"
    >
      {/* Coluna esquerda: Dados + Entrega */}
      <div className="space-y-10">
        {/* Bloco 1 — Seus dados */}
        <section aria-labelledby="titulo-dados" className="border border-areia bg-papel p-5 md:p-7">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-oliva-profundo">
            Etapa 1
          </p>
          <h2 id="titulo-dados" className="mt-1 font-serif text-2xl text-cafe">
            Seus dados
          </h2>
          <p className="mt-1 text-sm text-cafe-suave">
            Não precisa criar conta. Usamos esses dados apenas para o pagamento e o envio do pedido.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="checkout-name" className="block text-sm font-medium text-cafe">
                Nome completo
              </label>
              <input
                id="checkout-name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFieldError("name");
                }}
                aria-invalid={Boolean(fieldErrors.name)}
                className={inputClasses(Boolean(fieldErrors.name))}
              />
              {fieldErrors.name && (
                <p className="mt-1 text-xs text-terracota">{fieldErrors.name}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="checkout-email" className="block text-sm font-medium text-cafe">
                E-mail
              </label>
              <input
                id="checkout-email"
                type="email"
                autoComplete="email"
                required
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                className={inputClasses(Boolean(fieldErrors.email))}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-terracota">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="checkout-phone" className="block text-sm font-medium text-cafe">
                WhatsApp / Telefone
              </label>
              <input
                id="checkout-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                placeholder="(00) 00000-0000"
                maxLength={15}
                value={phone}
                onChange={(e) => {
                  setPhone(formatPhoneBR(e.target.value));
                  clearFieldError("phone");
                }}
                aria-invalid={Boolean(fieldErrors.phone)}
                className={inputClasses(Boolean(fieldErrors.phone))}
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs text-terracota">{fieldErrors.phone}</p>
              )}
            </div>

            <div>
              <label htmlFor="checkout-cpf" className="block text-sm font-medium text-cafe">
                CPF
              </label>
              <input
                id="checkout-cpf"
                type="text"
                inputMode="numeric"
                required
                placeholder="000.000.000-00"
                maxLength={14}
                value={cpf}
                onChange={(e) => {
                  const formatted = formatCPF(e.target.value);
                  setCpf(formatted);
                  const digits = onlyDigits(formatted);
                  if (digits.length === 11) {
                    if (!isValidCPF(formatted)) {
                      setFieldErrors((prev) => ({ ...prev, cpf: "Informe um CPF válido." }));
                    } else {
                      clearFieldError("cpf");
                    }
                  } else {
                    clearFieldError("cpf");
                  }
                }}
                onBlur={() => {
                  if (onlyDigits(cpf).length > 0 && !isValidCPF(cpf)) {
                    setFieldErrors((prev) => ({ ...prev, cpf: "Informe um CPF válido." }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.cpf)}
                className={inputClasses(Boolean(fieldErrors.cpf))}
              />
              {fieldErrors.cpf && <p className="mt-1 text-xs text-terracota">{fieldErrors.cpf}</p>}
            </div>
          </div>
        </section>

        {/* Bloco 2 — Entrega */}
        <section aria-labelledby="titulo-entrega" className="border border-areia bg-papel p-5 md:p-7">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-oliva-profundo">
            Etapa 2
          </p>
          <h2 id="titulo-entrega" className="mt-1 font-serif text-2xl text-cafe">
            Entrega
          </h2>

          <div className="mt-5">
            <label htmlFor="checkout-cep" className="block text-sm font-medium text-cafe">
              CEP
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="checkout-cep"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                required
                placeholder="00000-000"
                maxLength={9}
                value={cep}
                onChange={(e) => {
                  const formatted = formatCEP(e.target.value);
                  setCep(formatted);
                  clearFieldError("cep");
                  if (onlyDigits(formatted).length < 8) {
                    setShippingOptions([]);
                    setSelectedShippingId(null);
                    setShippingMessage(null);
                    setAddressLookupNote(null);
                    lastQuotedRef.current = null;
                  }
                }}
                aria-invalid={Boolean(fieldErrors.cep)}
                className={`min-h-11 min-w-0 flex-1 border bg-marfim-claro px-3 text-base text-cafe placeholder:text-cafe-suave/60 ${
                  fieldErrors.cep ? "border-terracota" : "border-areia"
                }`}
              />
              <button
                type="button"
                disabled={shippingLoading || !isValidCEP(cep)}
                onClick={() => void fetchShipping(cep, true)}
                className="min-h-11 border border-oliva-profundo px-5 text-sm font-medium text-oliva-profundo transition-colors hover:bg-oliva-profundo hover:text-marfim-claro disabled:opacity-50"
              >
                {shippingLoading ? "Buscando…" : "Calcular"}
              </button>
            </div>
            {fieldErrors.cep && <p className="mt-1 text-xs text-terracota">{fieldErrors.cep}</p>}
            {addressLookupNote && (
              <p className="mt-2 text-xs text-cafe-suave">{addressLookupNote}</p>
            )}
          </div>

          {/* Opções reais de frete/retirada */}
          {shippingMessage && (
            <p
              role="status"
              className={`mt-4 text-sm ${shippingError ? "text-terracota" : "text-cafe-suave"}`}
            >
              {shippingMessage}
            </p>
          )}

          {shippingOptions.length > 0 && (
            <fieldset className="mt-5">
              <legend className="text-sm font-medium text-cafe">Escolha como receber</legend>
              <div className="mt-2.5 space-y-2.5">
                {shippingOptions.map((opt) => {
                  const checked = opt.id === selectedShippingId;
                  return (
                    <label
                      key={opt.id}
                      className={`flex cursor-pointer items-start justify-between gap-4 border p-4 transition-colors ${
                        checked
                          ? "border-oliva-profundo bg-marfim-claro"
                          : "border-areia bg-marfim-claro/60 hover:border-oliva-profundo/60"
                      }`}
                    >
                      <span className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="shippingOption"
                          value={opt.id}
                          checked={checked}
                          onChange={() => {
                            setSelectedShippingId(opt.id);
                            setSubmitError(null);
                          }}
                          className="mt-1 h-4 w-4 accent-oliva-profundo"
                        />
                        <span>
                          <span className="block text-sm font-medium text-cafe">{opt.name}</span>
                          <span className="mt-0.5 block text-xs text-cafe-suave">
                            {opt.totalDays === 0
                              ? opt.ruleType === "pickup"
                                ? "Disponível para retirada mediante confirmação"
                                : "Entrega no mesmo dia útil"
                              : `Prazo estimado: até ${formatBusinessDays(opt.totalDays)}`}
                          </span>
                          {opt.description && (
                            <span className="mt-1 block text-xs text-cafe-suave">
                              {opt.description}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-medium text-cafe">
                        {opt.priceCents === 0 ? "Grátis" : formatBRL(opt.priceCents)}
                      </span>
                    </label>
                  );
                })}
              </div>
              {shippingProductionDays > 0 && (
                <p className="mt-2.5 text-xs text-cafe-suave">
                  Prazos já consideram {formatBusinessDays(shippingProductionDays)} de produção
                  artesanal.
                </p>
              )}
            </fieldset>
          )}

          {/* Campos de endereço (ocultos quando a modalidade escolhida é retirada) */}
          {requiresAddress ? (
            <div className="mt-6 grid gap-4 border-t border-areia pt-6 sm:grid-cols-6">
              <div className="sm:col-span-4">
                <label htmlFor="checkout-street" className="block text-sm font-medium text-cafe">
                  Rua / Avenida
                </label>
                <input
                  id="checkout-street"
                  type="text"
                  autoComplete="street-address"
                  required
                  value={street}
                  onChange={(e) => {
                    setStreet(e.target.value);
                    clearFieldError("street");
                  }}
                  aria-invalid={Boolean(fieldErrors.street)}
                  className={inputClasses(Boolean(fieldErrors.street))}
                />
                {fieldErrors.street && (
                  <p className="mt-1 text-xs text-terracota">{fieldErrors.street}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="checkout-number" className="block text-sm font-medium text-cafe">
                  Número
                </label>
                <input
                  id="checkout-number"
                  type="text"
                  required
                  placeholder="123 ou S/N"
                  value={number}
                  onChange={(e) => {
                    setNumber(e.target.value);
                    clearFieldError("number");
                  }}
                  aria-invalid={Boolean(fieldErrors.number)}
                  className={inputClasses(Boolean(fieldErrors.number))}
                />
                {fieldErrors.number && (
                  <p className="mt-1 text-xs text-terracota">{fieldErrors.number}</p>
                )}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="checkout-complement" className="block text-sm font-medium text-cafe">
                  Complemento <span className="font-normal text-cafe-suave">(opcional)</span>
                </label>
                <input
                  id="checkout-complement"
                  type="text"
                  placeholder="Apto, bloco, casa"
                  value={complement}
                  onChange={(e) => setComplement(e.target.value)}
                  className={inputClasses(false)}
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="checkout-neighborhood"
                  className="block text-sm font-medium text-cafe"
                >
                  Bairro
                </label>
                <input
                  id="checkout-neighborhood"
                  type="text"
                  required
                  value={neighborhood}
                  onChange={(e) => {
                    setNeighborhood(e.target.value);
                    clearFieldError("neighborhood");
                  }}
                  aria-invalid={Boolean(fieldErrors.neighborhood)}
                  className={inputClasses(Boolean(fieldErrors.neighborhood))}
                />
                {fieldErrors.neighborhood && (
                  <p className="mt-1 text-xs text-terracota">{fieldErrors.neighborhood}</p>
                )}
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="checkout-city" className="block text-sm font-medium text-cafe">
                  Cidade
                </label>
                <input
                  id="checkout-city"
                  type="text"
                  autoComplete="address-level2"
                  required
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    clearFieldError("city");
                  }}
                  aria-invalid={Boolean(fieldErrors.city)}
                  className={inputClasses(Boolean(fieldErrors.city))}
                />
                {fieldErrors.city && (
                  <p className="mt-1 text-xs text-terracota">{fieldErrors.city}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="checkout-state" className="block text-sm font-medium text-cafe">
                  UF
                </label>
                <input
                  id="checkout-state"
                  type="text"
                  autoComplete="address-level1"
                  required
                  maxLength={2}
                  placeholder="SP"
                  value={stateUf}
                  onChange={(e) => {
                    setStateUf(e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 2));
                    clearFieldError("state");
                  }}
                  aria-invalid={Boolean(fieldErrors.state)}
                  className={inputClasses(Boolean(fieldErrors.state))}
                />
                {fieldErrors.state && (
                  <p className="mt-1 text-xs text-terracota">{fieldErrors.state}</p>
                )}
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="checkout-reference" className="block text-sm font-medium text-cafe">
                  Ponto de referência <span className="font-normal text-cafe-suave">(opcional)</span>
                </label>
                <input
                  id="checkout-reference"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className={inputClasses(false)}
                />
              </div>
            </div>
          ) : (
            <p className="mt-5 border-t border-areia pt-4 text-sm text-cafe-suave">
              Retirada selecionada: não é necessário informar endereço de entrega. Enviaremos as
              orientações de retirada após a confirmação do pagamento.
            </p>
          )}

          <div className="mt-5 border-t border-areia pt-5">
            <label htmlFor="checkout-notes" className="block text-sm font-medium text-cafe">
              Observações do pedido <span className="font-normal text-cafe-suave">(opcional)</span>
            </label>
            <textarea
              id="checkout-notes"
              rows={2}
              maxLength={500}
              placeholder="Alguma instrução para entrega ou presente?"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full border border-areia bg-marfim-claro px-3 py-2.5 text-base text-cafe placeholder:text-cafe-suave/60"
            />
          </div>
        </section>
      </div>

      {/* Coluna direita: Resumo da sacola + Cupom + Pagamento */}
      <aside aria-labelledby="titulo-resumo-checkout" className="border border-areia bg-papel p-5 md:p-6 lg:sticky lg:top-24">
        <div className="flex items-baseline justify-between">
          <h2 id="titulo-resumo-checkout" className="font-serif text-2xl text-cafe">
            Resumo do pedido
          </h2>
          <button
            type="button"
            onClick={openCart}
            className="text-xs text-oliva-profundo underline underline-offset-4 hover:text-cafe"
          >
            Editar sacola
          </button>
        </div>

        <ul className="mt-4 divide-y divide-areia border-y border-areia">
          {items.map((item) => (
            <li key={item.variantId} className="flex gap-3 py-3.5">
              <div className="w-14 shrink-0">
                {item.imageUrl ? (
                  <div className="relative aspect-[4/5] w-full overflow-hidden border border-areia/70 bg-marfim-claro">
                    <Image
                      src={item.imageUrl}
                      alt={item.productName}
                      fill
                      sizes="56px"
                      unoptimized={shouldBypassOptimizer(item.imageUrl)}
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <ImagePlaceholder aspect="aspect-[4/5]" label={item.productName} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug text-cafe">{item.productName}</p>
                <p className="mt-0.5 text-xs text-cafe-suave">
                  {[item.fragranceName, item.volumeLabel].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs">
                  <span className="text-cafe-suave">Qtd.: {item.quantity}</span>
                  <span className="font-medium text-cafe">
                    {formatBRL(item.unitPriceCents * item.quantity)}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>

        {/* Cupom de desconto */}
        <div className="mt-5">
          <label htmlFor="checkout-coupon" className="block text-sm font-medium text-cafe">
            Cupom de desconto
          </label>
          {appliedCoupon ? (
            <div className="mt-2 flex items-center justify-between gap-2 border border-oliva-profundo/50 bg-marfim-claro px-3 py-2.5 text-sm">
              <span className="font-medium text-oliva-profundo">{appliedCoupon.code}</span>
              <button
                type="button"
                onClick={handleRemoveCoupon}
                className="text-xs text-cafe-suave underline underline-offset-4 hover:text-terracota"
              >
                Remover
              </button>
            </div>
          ) : (
            <div className="mt-1.5 flex gap-2">
              <input
                id="checkout-coupon"
                type="text"
                placeholder="Digite seu cupom"
                maxLength={64}
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponFeedback(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleApplyCoupon(e);
                  }
                }}
                className="min-h-11 min-w-0 flex-1 border border-areia bg-marfim-claro px-3 text-sm uppercase text-cafe placeholder:normal-case placeholder:text-cafe-suave/60"
              />
              <button
                type="button"
                disabled={couponLoading}
                onClick={(e) => void handleApplyCoupon(e)}
                className="min-h-11 border border-oliva-profundo px-4 text-sm font-medium text-oliva-profundo transition-colors hover:bg-oliva-profundo hover:text-marfim-claro disabled:opacity-50"
              >
                {couponLoading ? "…" : "Aplicar"}
              </button>
            </div>
          )}
          {couponFeedback && (
            <p
              role="status"
              className={`mt-1.5 text-xs ${
                couponFeedback.error ? "text-terracota" : "text-oliva-profundo"
              }`}
            >
              {couponFeedback.text}
            </p>
          )}
        </div>

        {/* Totais transparentes */}
        <dl className="mt-5 space-y-2 border-t border-areia pt-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-cafe-suave">Subtotal</dt>
            <dd className="text-cafe">{formatBRL(subtotalCents)}</dd>
          </div>
          {discountCents > 0 && (
            <div className="flex justify-between gap-3 text-oliva-profundo">
              <dt>Desconto ({appliedCoupon?.code})</dt>
              <dd>− {formatBRL(discountCents)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt className="text-cafe-suave">Entrega</dt>
            <dd className="text-cafe">
              {selectedShipping
                ? selectedShipping.priceCents === 0
                  ? "Grátis"
                  : formatBRL(selectedShipping.priceCents)
                : "Informe o CEP"}
            </dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-areia pt-3 text-base font-medium text-cafe">
            <dt>Total</dt>
            <dd>{formatBRL(totalCents)}</dd>
          </div>
        </dl>

        {(submitError || stockIssues.length > 0) && (
          <div
            role="alert"
            className="mt-4 border border-terracota/60 bg-marfim-claro px-4 py-3 text-sm text-terracota"
          >
            {submitError && <p className="font-medium">{submitError}</p>}
            {stockIssues.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-cafe">
                {stockIssues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center border border-oliva-profundo bg-oliva-profundo px-6 text-sm font-medium tracking-wide text-marfim-claro transition-colors hover:bg-cafe disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Redirecionando para o pagamento…" : "Ir para o pagamento"}
        </button>

        <p className="mt-3 text-xs leading-relaxed text-cafe-suave">
          Pagamento via Pix ou cartão em ambiente seguro do Mercado Pago. Não armazenamos dados do
          seu cartão.
        </p>

        <p className="mt-4 text-center text-xs text-cafe-suave">
          <Link href="/loja" className="text-oliva-profundo underline underline-offset-4">
            Continuar comprando
          </Link>
        </p>
      </aside>
    </form>
  );
}
