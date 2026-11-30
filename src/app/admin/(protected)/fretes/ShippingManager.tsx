"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Edit2,
  Info,
  Loader2,
  Plus,
  Power,
  Settings,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { centsToInputValue, formatBRL, formatBusinessDays, formatCEP } from "@/lib/format";
import { onlyDigits } from "@/lib/validation/checkout";
import type { ShippingRuleRow, ShippingRuleType } from "@/types/database";
import {
  deleteShippingRuleAction,
  saveShippingRuleAction,
  toggleShippingRuleActiveAction,
  toggleStoreDeliveryModeAction,
  type DeliveryModeFlag,
} from "./actions";

export interface StoreDeliveryModesSnapshot {
  originCep: string | null;
  pickupEnabled: boolean;
  localDeliveryEnabled: boolean;
  carrierCorreiosEnabled: boolean;
  carrierMelhorEnvioEnabled: boolean;
}

interface ShippingManagerProps {
  settings: StoreDeliveryModesSnapshot;
  rules: ShippingRuleRow[];
}

const RULE_TYPE_LABELS: Record<ShippingRuleType, string> = {
  local_delivery: "Entrega local",
  pickup: "Retirada local",
  fixed_region: "Região fixa (CEP)",
};

function formatCepRange(start: string | null, end: string | null): string {
  const s = start ? formatCEP(start) : "";
  const e = end ? formatCEP(end) : "";
  if (s && e) return `${s} até ${e}`;
  if (s) return `A partir de ${s}`;
  if (e) return `Até ${e}`;
  return "Qualquer CEP";
}

export function ShippingManager({ settings, rules }: ShippingManagerProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [ruleType, setRuleType] = useState<ShippingRuleType>("local_delivery");
  const [cepStartInput, setCepStartInput] = useState("");
  const [cepEndInput, setCepEndInput] = useState("");
  const [priceInput, setPriceInput] = useState("0,00");
  const [extraDaysInput, setExtraDaysInput] = useState("1");
  const [description, setDescription] = useState("");
  const [displayOrderInput, setDisplayOrderInput] = useState("1");
  const [isActive, setIsActive] = useState(true);

  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const originCepDigits = onlyDigits(settings.originCep ?? "");
  const anyCarrierEnabled =
    settings.carrierCorreiosEnabled || settings.carrierMelhorEnvioEnabled;
  const missingOriginCepForCarrier = anyCarrierEnabled && originCepDigits.length !== 8;

  function openCreateForm() {
    const nextOrder =
      rules.length > 0 ? Math.max(...rules.map((r) => r.display_order)) + 1 : 1;
    setEditingId(null);
    setName("");
    setRuleType("local_delivery");
    setCepStartInput("");
    setCepEndInput("");
    setPriceInput("0,00");
    setExtraDaysInput("1");
    setDescription("");
    setDisplayOrderInput(String(nextOrder));
    setIsActive(true);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }

  function openEditForm(rule: ShippingRuleRow) {
    setEditingId(rule.id);
    setName(rule.name);
    setRuleType(rule.rule_type);
    setCepStartInput(rule.cep_start ? formatCEP(rule.cep_start) : "");
    setCepEndInput(rule.cep_end ? formatCEP(rule.cep_end) : "");
    setPriceInput(centsToInputValue(rule.price_cents));
    setExtraDaysInput(String(rule.extra_days));
    setDescription(rule.description ?? "");
    setDisplayOrderInput(String(rule.display_order));
    setIsActive(rule.is_active);
    setFormOpen(true);
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
  }

  function handleToggleGlobalMode(field: DeliveryModeFlag, currentValue: boolean) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleStoreDeliveryModeAction(field, !currentValue);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao atualizar modalidade." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Modalidade atualizada." });
      router.refresh();
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveShippingRuleAction({
        id: editingId ?? undefined,
        name,
        ruleType,
        cepStartInput,
        cepEndInput,
        priceInput,
        extraDaysInput,
        description,
        displayOrderInput,
        isActive,
      });

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao salvar regra de frete." });
        return;
      }

      setFeedback({ type: "success", text: res.message ?? "Regra salva com sucesso." });
      setFormOpen(false);
      setEditingId(null);
      router.refresh();
    });
  }

  function handleToggleRuleActive(rule: ShippingRuleRow) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleShippingRuleActiveAction(rule.id, !rule.is_active);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao alterar status da regra." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Status da regra atualizado." });
      router.refresh();
    });
  }

  function handleDeleteRule(rule: ShippingRuleRow) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteShippingRuleAction(rule.id);
      setConfirmDeleteId(null);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao excluir regra." });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Regra excluída." });
      if (editingId === rule.id) {
        closeForm();
      }
      router.refresh();
    });
  }

  function isGlobalModeOffForRule(rule: ShippingRuleRow): boolean {
    if (!rule.is_active) return false;
    if (rule.rule_type === "pickup" && !settings.pickupEnabled) return true;
    if (rule.rule_type === "local_delivery" && !settings.localDeliveryEnabled) return true;
    return false;
  }

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
            Logística
          </p>
          <h1 className="mt-1 font-serif text-2xl text-cafe sm:text-3xl">
            Fretes e Regras de Entrega
          </h1>
          <p className="mt-1 text-sm text-cafe-suave">
            Controle as modalidades ativas no checkout e configure faixas de CEP de retirada e
            entrega própria.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex min-h-11 items-center justify-center gap-2 bg-oliva-profundo px-5 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe"
        >
          <Plus size={18} />
          Nova regra de frete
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

      {/* Bloco superior — Modalidades ativas na loja (store_settings) */}
      <section className="space-y-4 border border-areia bg-marfim-claro p-5 sm:p-6">
        <div className="flex flex-col gap-2 border-b border-areia pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-xl text-cafe">Modalidades Ativas na Loja</h2>
            <p className="mt-0.5 text-xs text-cafe-suave">
              Chaves globais que habilitam ou pausam cada tipo de entrega no cálculo de frete.
            </p>
          </div>
          <Link
            href="/admin/configuracoes"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-oliva-profundo underline underline-offset-4 hover:text-cafe"
          >
            <Settings size={14} />
            Configurações da loja (CEP de origem)
          </Link>
        </div>

        {missingOriginCepForCarrier && (
          <div
            role="alert"
            className="flex items-start gap-2.5 border border-terracota bg-terracota/10 p-3.5 text-xs leading-relaxed text-cafe sm:text-sm"
          >
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-terracota" />
            <div>
              <strong className="font-semibold text-terracota">CEP de origem não preenchido:</strong>{" "}
              para calcular cotações automáticas de Correios ou Melhor Envio, preencha o CEP de
              origem do ateliê em{" "}
              <Link
                href="/admin/configuracoes"
                className="font-medium text-cafe underline underline-offset-2 hover:text-oliva-profundo"
              >
                Configurações da Loja
              </Link>
              .
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              {
                field: "pickup_enabled" as DeliveryModeFlag,
                title: "Retirada local",
                subtitle: "Cliente retira no ateliê",
                enabled: settings.pickupEnabled,
              },
              {
                field: "local_delivery_enabled" as DeliveryModeFlag,
                title: "Entrega local",
                subtitle: "Motoboy / entrega própria",
                enabled: settings.localDeliveryEnabled,
              },
              {
                field: "carrier_correios_enabled" as DeliveryModeFlag,
                title: "Correios",
                subtitle: "PAC / SEDEX via cotação",
                enabled: settings.carrierCorreiosEnabled,
              },
              {
                field: "carrier_melhor_envio_enabled" as DeliveryModeFlag,
                title: "Melhor Envio",
                subtitle: "Múltiplas transportadoras",
                enabled: settings.carrierMelhorEnvioEnabled,
              },
            ] as const
          ).map((mode) => (
            <div
              key={mode.field}
              className={`flex flex-col justify-between gap-3 border p-4 transition-colors ${
                mode.enabled
                  ? "border-oliva-profundo/45 bg-oliva-claro/15"
                  : "border-areia bg-marfim"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-cafe">{mode.title}</span>
                  <span
                    className={`border px-2 py-0.5 text-[11px] font-medium ${
                      mode.enabled
                        ? "border-oliva-profundo/35 bg-oliva-profundo text-marfim-claro"
                        : "border-areia bg-marfim-claro text-cafe-suave"
                    }`}
                  >
                    {mode.enabled ? "Ligada" : "Desligada"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-cafe-suave">{mode.subtitle}</p>
              </div>

              <button
                type="button"
                disabled={isPending}
                onClick={() => handleToggleGlobalMode(mode.field, mode.enabled)}
                className={`inline-flex min-h-9 w-full items-center justify-center gap-1.5 border px-3 text-xs font-medium transition-colors disabled:opacity-60 ${
                  mode.enabled
                    ? "border-areia bg-marfim-claro text-cafe hover:border-terracota hover:text-terracota"
                    : "border-oliva-profundo bg-marfim-claro text-oliva-profundo hover:bg-oliva-profundo hover:text-marfim-claro"
                }`}
              >
                <Power size={13} />
                {mode.enabled ? "Desativar" : "Habilitar"}
              </button>
            </div>
          ))}
        </div>

        {/* Aviso editorial obrigatório ao lado das transportadoras */}
        <div className="flex items-start gap-2.5 border border-areia bg-papel px-4 py-3 text-xs leading-relaxed text-cafe-suave">
          <Info size={16} className="mt-0.5 shrink-0 text-oliva-profundo" />
          <p>
            Antes de habilitar Correios ou Melhor Envio, confirme com a transportadora se as
            formulações e embalagens dos aromatizadores são aceitas no transporte.
          </p>
        </div>
      </section>

      {/* Formulário de criação/edição de regra própria */}
      {formOpen && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-5 border border-areia bg-marfim-claro p-5 sm:p-6"
        >
          <div className="flex items-center justify-between border-b border-areia pb-3">
            <h2 className="font-serif text-xl text-cafe">
              {editingId ? "Editar regra de frete" : "Nova regra de frete própria"}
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
              <label htmlFor="rule-name" className="mb-1.5 block text-sm font-medium text-cafe">
                Nome exibido ao cliente *
              </label>
              <input
                id="rule-name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Entrega local - Centro ou Retirada no ateliê"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rule-type" className="mb-1.5 block text-sm font-medium text-cafe">
                Tipo da regra *
              </label>
              <select
                id="rule-type"
                value={ruleType}
                onChange={(e) => setRuleType(e.target.value as ShippingRuleType)}
                className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              >
                <option value="local_delivery">Entrega local (exige chave Entrega local ativa)</option>
                <option value="pickup">Retirada local (exige chave Retirada local ativa)</option>
                <option value="fixed_region">Região com frete fixo (independe das chaves)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="rule-cep-start" className="mb-1.5 block text-sm font-medium text-cafe">
                CEP inicial (opcional)
              </label>
              <input
                id="rule-cep-start"
                type="text"
                inputMode="numeric"
                value={cepStartInput}
                onChange={(e) => setCepStartInput(formatCEP(e.target.value))}
                placeholder="00000-000"
                className="h-11 w-full border border-areia bg-marfim px-3.5 font-mono text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rule-cep-end" className="mb-1.5 block text-sm font-medium text-cafe">
                CEP final (opcional)
              </label>
              <input
                id="rule-cep-end"
                type="text"
                inputMode="numeric"
                value={cepEndInput}
                onChange={(e) => setCepEndInput(formatCEP(e.target.value))}
                placeholder="99999-999"
                className="h-11 w-full border border-areia bg-marfim px-3.5 font-mono text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rule-price" className="mb-1.5 block text-sm font-medium text-cafe">
                Valor do frete (R$) *
              </label>
              <input
                id="rule-price"
                type="text"
                required
                inputMode="decimal"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="0,00"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-cafe-suave">Use 0,00 para entrega/retirada grátis.</p>
            </div>

            <div>
              <label htmlFor="rule-days" className="mb-1.5 block text-sm font-medium text-cafe">
                Prazo adicional (dias úteis) *
              </label>
              <input
                id="rule-days"
                type="number"
                min={0}
                max={90}
                inputMode="numeric"
                value={extraDaysInput}
                onChange={(e) => setExtraDaysInput(e.target.value)}
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-cafe-suave">Somado ao prazo de produção.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <div>
              <label htmlFor="rule-desc" className="mb-1.5 block text-sm font-medium text-cafe">
                Orientação exibida no checkout (opcional)
              </label>
              <input
                id="rule-desc"
                type="text"
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex.: Combinamos o horário de retirada pelo WhatsApp após a confirmação."
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rule-order" className="mb-1.5 block text-sm font-medium text-cafe">
                Ordem de exibição
              </label>
              <input
                id="rule-order"
                type="number"
                min={0}
                inputMode="numeric"
                value={displayOrderInput}
                onChange={(e) => setDisplayOrderInput(e.target.value)}
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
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
            <span className="text-sm font-medium text-cafe">Regra ativa</span>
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
              {editingId ? "Salvar alterações" : "Criar regra"}
            </button>
          </div>
        </form>
      )}

      {/* Bloco principal — Regras de Frete Próprias (shipping_rules) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl text-cafe">Regras de Frete Próprias</h2>
          <span className="text-xs text-cafe-suave">
            {rules.length} {rules.length === 1 ? "regra cadastrada" : "regras cadastradas"}
          </span>
        </div>

        {rules.length === 0 ? (
          <div className="border border-areia bg-marfim-claro p-10 text-center">
            <Truck size={28} className="mx-auto text-cafe-suave" strokeWidth={1.5} />
            <p className="mt-3 font-serif text-lg text-cafe">Nenhuma regra própria cadastrada</p>
            <p className="mt-1 text-sm text-cafe-suave">
              Crie regras de retirada no ateliê, entrega local por bairro/CEP ou frete fixo regional.
            </p>
          </div>
        ) : (
          <>
            {/* Cards mobile (< md) */}
            <div className="space-y-3 md:hidden">
              {rules.map((rule) => {
                const globalOff = isGlobalModeOffForRule(rule);

                return (
                  <article
                    key={rule.id}
                    className="space-y-3 border border-areia bg-marfim-claro p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-medium text-cafe">{rule.name}</h3>
                        <p className="text-xs text-oliva-profundo">
                          {RULE_TYPE_LABELS[rule.rule_type]} ·{" "}
                          {rule.price_cents === 0 ? "Grátis" : formatBRL(rule.price_cents)}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 border px-2 py-0.5 text-xs font-medium ${
                          rule.is_active
                            ? "border-oliva-profundo/35 bg-oliva-claro/25 text-oliva-profundo"
                            : "border-areia bg-marfim text-cafe-suave"
                        }`}
                      >
                        {rule.is_active ? "Ativa" : "Inativa"}
                      </span>
                    </div>

                    {globalOff && (
                      <div className="inline-flex items-center gap-1.5 border border-terracota/45 bg-terracota/10 px-2.5 py-1 text-[11px] font-medium text-terracota">
                        <AlertTriangle size={12} />
                        Modalidade global desativada
                      </div>
                    )}

                    <div className="space-y-1 text-xs text-cafe-suave">
                      <p>
                        Faixa de CEP:{" "}
                        <span className="font-mono text-cafe">
                          {formatCepRange(rule.cep_start, rule.cep_end)}
                        </span>
                      </p>
                      <p>
                        Prazo adicional:{" "}
                        <strong className="text-cafe">
                          {rule.extra_days === 0
                            ? "Sem dias extras"
                            : `+${formatBusinessDays(rule.extra_days)}`}
                        </strong>
                      </p>
                      {rule.description && <p className="text-cafe-suave">{rule.description}</p>}
                    </div>

                    <div className="flex items-center justify-between border-t border-areia pt-3 text-xs text-cafe-suave">
                      <span>Ordem: {rule.display_order}</span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleRuleActive(rule)}
                          title={rule.is_active ? "Desativar" : "Ativar"}
                          className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                        >
                          <Power size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditForm(rule)}
                          title="Editar"
                          className="flex h-9 w-9 items-center justify-center border border-areia bg-marfim text-cafe hover:border-oliva-profundo"
                        >
                          <Edit2 size={15} />
                        </button>
                        {confirmDeleteId === rule.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDeleteRule(rule)}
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
                            onClick={() => setConfirmDeleteId(rule.id)}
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

            {/* Tabela desktop (>= md) */}
            <div className="hidden overflow-x-auto border border-areia bg-marfim-claro md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-areia bg-papel text-xs uppercase tracking-wider text-cafe-suave">
                    <th className="px-4 py-3 font-semibold">Ordem</th>
                    <th className="px-4 py-3 font-semibold">Regra</th>
                    <th className="px-4 py-3 font-semibold">Tipo</th>
                    <th className="px-4 py-3 font-semibold">Faixa de CEP</th>
                    <th className="px-4 py-3 font-semibold">Valor</th>
                    <th className="px-4 py-3 font-semibold">Prazo extra</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-areia">
                  {rules.map((rule) => {
                    const globalOff = isGlobalModeOffForRule(rule);

                    return (
                      <tr key={rule.id} className="hover:bg-marfim/50">
                        <td className="px-4 py-3.5 font-medium text-cafe">{rule.display_order}</td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-cafe">{rule.name}</p>
                          {rule.description && (
                            <p className="mt-0.5 max-w-xs truncate text-xs text-cafe-suave">
                              {rule.description}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-cafe-suave">
                          {RULE_TYPE_LABELS[rule.rule_type]}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-cafe">
                          {formatCepRange(rule.cep_start, rule.cep_end)}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-cafe">
                          {rule.price_cents === 0 ? "Grátis" : formatBRL(rule.price_cents)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-cafe-suave">
                          {rule.extra_days === 0
                            ? "0 dias"
                            : `+${formatBusinessDays(rule.extra_days)}`}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleToggleRuleActive(rule)}
                              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                                rule.is_active
                                  ? "border-oliva-profundo/35 bg-oliva-claro/25 text-oliva-profundo hover:bg-oliva-claro/40"
                                  : "border-areia bg-marfim text-cafe-suave hover:border-cafe"
                              }`}
                            >
                              <Power size={12} />
                              {rule.is_active ? "Ativa" : "Inativa"}
                            </button>

                            {globalOff && (
                              <span className="inline-flex items-center gap-1 border border-terracota/45 bg-terracota/10 px-2 py-0.5 text-[11px] font-medium text-terracota">
                                <AlertTriangle size={11} />
                                Modalidade global desativada
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditForm(rule)}
                              className="inline-flex h-8 items-center gap-1 border border-areia bg-marfim px-2.5 text-xs font-medium text-cafe hover:border-oliva-profundo"
                            >
                              <Edit2 size={13} />
                              Editar
                            </button>

                            {confirmDeleteId === rule.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleDeleteRule(rule)}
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
                                onClick={() => setConfirmDeleteId(rule.id)}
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
      </section>
    </div>
  );
}
