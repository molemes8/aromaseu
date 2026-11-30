"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Store,
  Truck,
  X,
} from "lucide-react";
import { formatCEP } from "@/lib/format";
import {
  BRAZILIAN_STATES,
  formatCNPJ,
  formatCPF,
  formatPhoneBR,
  onlyDigits,
} from "@/lib/validation/checkout";
import type { DocumentType } from "@/types/database";
import { saveStoreSettingsAction } from "./actions";

export interface IntegrationStatusItem {
  key: string;
  name: string;
  description: string;
  configured: boolean;
}

export interface InitialStoreSettingsData {
  storeName: string;
  ownerName: string;
  documentType: DocumentType;
  documentNumber: string;
  contactEmail: string;
  contactWhatsapp: string;
  originCep: string;
  city: string;
  state: string;
  defaultProductionDays: number;
  pickupEnabled: boolean;
  localDeliveryEnabled: boolean;
  carrierCorreiosEnabled: boolean;
  carrierMelhorEnvioEnabled: boolean;
}

interface StoreSettingsFormProps {
  initialData: InitialStoreSettingsData;
  integrations: IntegrationStatusItem[];
}

const STATE_OPTIONS = [...BRAZILIAN_STATES].sort();

function formatDocumentByType(value: string, type: DocumentType): string {
  return type === "CNPJ" ? formatCNPJ(value) : formatCPF(value);
}

export function StoreSettingsForm({ initialData, integrations }: StoreSettingsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [storeName, setStoreName] = useState(initialData.storeName);
  const [ownerName, setOwnerName] = useState(initialData.ownerName);
  const [documentType, setDocumentType] = useState<DocumentType>(initialData.documentType);
  const [documentNumber, setDocumentNumber] = useState(
    initialData.documentNumber
      ? formatDocumentByType(initialData.documentNumber, initialData.documentType)
      : "",
  );
  const [contactEmail, setContactEmail] = useState(initialData.contactEmail);
  const [contactWhatsapp, setContactWhatsapp] = useState(
    initialData.contactWhatsapp ? formatPhoneBR(initialData.contactWhatsapp) : "",
  );

  const [originCep, setOriginCep] = useState(
    initialData.originCep ? formatCEP(initialData.originCep) : "",
  );
  const [city, setCity] = useState(initialData.city);
  const [stateUf, setStateUf] = useState(initialData.state);
  const [defaultProductionDaysInput, setDefaultProductionDaysInput] = useState(
    String(initialData.defaultProductionDays),
  );

  const [pickupEnabled, setPickupEnabled] = useState(initialData.pickupEnabled);
  const [localDeliveryEnabled, setLocalDeliveryEnabled] = useState(
    initialData.localDeliveryEnabled,
  );
  const [carrierCorreiosEnabled, setCarrierCorreiosEnabled] = useState(
    initialData.carrierCorreiosEnabled,
  );
  const [carrierMelhorEnvioEnabled, setCarrierMelhorEnvioEnabled] = useState(
    initialData.carrierMelhorEnvioEnabled,
  );

  const [cepLoading, setCepLoading] = useState(false);
  const [cepNote, setCepNote] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const originCepDigits = onlyDigits(originCep);
  const anyCarrierEnabled = carrierCorreiosEnabled || carrierMelhorEnvioEnabled;
  const missingOriginCepForCarrier = anyCarrierEnabled && originCepDigits.length !== 8;

  function handleDocumentTypeChange(nextType: DocumentType) {
    setDocumentType(nextType);
    setDocumentNumber((prev) => (prev ? formatDocumentByType(prev, nextType) : ""));
  }

  async function lookupViaCep(rawCepValue: string) {
    const digits = onlyDigits(rawCepValue);
    if (digits.length !== 8) {
      setCepNote("Informe os 8 dígitos do CEP para buscar cidade e UF.");
      return;
    }

    setCepLoading(true);
    setCepNote(null);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        setCepNote("Não foi possível consultar o ViaCEP agora. Preencha cidade e UF manualmente.");
        return;
      }
      const data = (await res.json()) as {
        erro?: boolean;
        localidade?: string;
        uf?: string;
      };
      if (data.erro) {
        setCepNote("CEP não encontrado no ViaCEP. Confira os números ou preencha cidade/UF.");
        return;
      }
      if (data.localidade) setCity(data.localidade);
      if (data.uf) setStateUf(data.uf.toUpperCase());
      setCepNote("Cidade e UF preenchidas automaticamente pelo CEP.");
    } catch {
      setCepNote("Consulta ViaCEP indisponível no momento. Preencha cidade e UF manualmente.");
    } finally {
      setCepLoading(false);
    }
  }

  function handleOriginCepChange(value: string) {
    const masked = formatCEP(value);
    setOriginCep(masked);
    setCepNote(null);
    const digits = onlyDigits(masked);
    if (digits.length === 8) {
      void lookupViaCep(digits);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveStoreSettingsAction({
        storeName,
        ownerName,
        documentType,
        documentNumber,
        contactEmail,
        contactWhatsapp,
        originCep,
        city,
        state: stateUf,
        defaultProductionDaysInput,
        pickupEnabled,
        localDeliveryEnabled,
        carrierCorreiosEnabled,
        carrierMelhorEnvioEnabled,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao salvar configurações da loja.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: res.message ?? "Configurações atualizadas com sucesso.",
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-oliva-profundo">
          Loja
        </p>
        <h1 className="mt-1 font-serif text-2xl text-cafe sm:text-3xl">Configurações da Loja</h1>
        <p className="mt-1 text-sm text-cafe-suave">
          Dados de identificação, canais de atendimento, CEP de origem, prazo artesanal e status das
          integrações.
        </p>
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

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Identificação e Contato */}
        <section className="space-y-5 border border-areia bg-marfim-claro p-5 sm:p-6">
          <div className="flex items-center gap-2 border-b border-areia pb-3">
            <Store size={18} className="text-oliva-profundo" />
            <h2 className="font-serif text-xl text-cafe">Identificação e Contato</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cfg-store-name" className="mb-1.5 block text-sm font-medium text-cafe">
                Nome da loja *
              </label>
              <input
                id="cfg-store-name"
                type="text"
                required
                maxLength={120}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cfg-owner-name" className="mb-1.5 block text-sm font-medium text-cafe">
                Responsável / Razão social
              </label>
              <input
                id="cfg-owner-name"
                type="text"
                maxLength={140}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Nome completo ou razão social"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
            <div>
              <label htmlFor="cfg-doc-type" className="mb-1.5 block text-sm font-medium text-cafe">
                Tipo de documento
              </label>
              <select
                id="cfg-doc-type"
                value={documentType}
                onChange={(e) => handleDocumentTypeChange(e.target.value as DocumentType)}
                className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              >
                <option value="CPF">CPF</option>
                <option value="CNPJ">CNPJ</option>
              </select>
            </div>

            <div>
              <label htmlFor="cfg-doc-num" className="mb-1.5 block text-sm font-medium text-cafe">
                Número do {documentType} (uso interno protegido)
              </label>
              <input
                id="cfg-doc-num"
                type="text"
                inputMode="numeric"
                value={documentNumber}
                onChange={(e) =>
                  setDocumentNumber(formatDocumentByType(e.target.value, documentType))
                }
                placeholder={documentType === "CNPJ" ? "00.000.000/0000-00" : "000.000.000-00"}
                className="h-11 w-full border border-areia bg-marfim px-3.5 font-mono text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cfg-email" className="mb-1.5 block text-sm font-medium text-cafe">
                E-mail de contato e notificações
              </label>
              <input
                id="cfg-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="contato@aromaseu.com.br"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cfg-whatsapp" className="mb-1.5 block text-sm font-medium text-cafe">
                WhatsApp de atendimento
              </label>
              <input
                id="cfg-whatsapp"
                type="tel"
                inputMode="tel"
                value={contactWhatsapp}
                onChange={(e) => setContactWhatsapp(formatPhoneBR(e.target.value))}
                placeholder="(11) 99999-9999"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* 2. Origem e Produção */}
        <section className="space-y-5 border border-areia bg-marfim-claro p-5 sm:p-6">
          <div className="flex items-center gap-2 border-b border-areia pb-3">
            <MapPin size={18} className="text-oliva-profundo" />
            <h2 className="font-serif text-xl text-cafe">Origem e Produção Artesanal</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="cfg-cep" className="mb-1.5 block text-sm font-medium text-cafe">
                CEP de origem
              </label>
              <div className="flex gap-1.5">
                <input
                  id="cfg-cep"
                  type="text"
                  inputMode="numeric"
                  value={originCep}
                  onChange={(e) => handleOriginCepChange(e.target.value)}
                  placeholder="00000-000"
                  className="h-11 min-w-0 flex-1 border border-areia bg-marfim px-3.5 font-mono text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
                />
                <button
                  type="button"
                  disabled={cepLoading}
                  onClick={() => lookupViaCep(originCep)}
                  title="Buscar cidade e UF pelo CEP"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-areia bg-marfim text-cafe transition-colors hover:border-oliva-profundo hover:text-oliva-profundo disabled:opacity-60"
                >
                  {cepLoading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                </button>
              </div>
              {cepNote && <p className="mt-1 text-[11px] text-cafe-suave">{cepNote}</p>}
            </div>

            <div>
              <label htmlFor="cfg-city" className="mb-1.5 block text-sm font-medium text-cafe">
                Cidade
              </label>
              <input
                id="cfg-city"
                type="text"
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex.: São Paulo"
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cfg-state" className="mb-1.5 block text-sm font-medium text-cafe">
                Estado (UF)
              </label>
              <select
                id="cfg-state"
                value={stateUf}
                onChange={(e) => setStateUf(e.target.value)}
                className="h-11 w-full border border-areia bg-marfim px-3 text-sm text-cafe focus:border-oliva-profundo focus:outline-none"
              >
                <option value="">Selecione...</option>
                {STATE_OPTIONS.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cfg-prod-days" className="mb-1.5 block text-sm font-medium text-cafe">
                Prazo padrão de produção
              </label>
              <input
                id="cfg-prod-days"
                type="number"
                min={0}
                max={90}
                inputMode="numeric"
                value={defaultProductionDaysInput}
                onChange={(e) => setDefaultProductionDaysInput(e.target.value)}
                className="h-11 w-full border border-areia bg-marfim px-3.5 text-base text-cafe focus:border-oliva-profundo focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-cafe-suave">Dias úteis adicionados ao frete.</p>
            </div>
          </div>
        </section>

        {/* 3. Modalidades de Entrega */}
        <section className="space-y-4 border border-areia bg-marfim-claro p-5 sm:p-6">
          <div className="flex items-center gap-2 border-b border-areia pb-3">
            <Truck size={18} className="text-oliva-profundo" />
            <h2 className="font-serif text-xl text-cafe">Modalidades de Entrega</h2>
          </div>

          {missingOriginCepForCarrier && (
            <div
              role="alert"
              className="flex items-start gap-2.5 border border-terracota bg-terracota/10 p-3.5 text-xs leading-relaxed text-cafe sm:text-sm"
            >
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-terracota" />
              <span>
                Você habilitou uma transportadora externa, mas o <strong>CEP de origem</strong> acima
                ainda está em branco. Preencha-o antes de salvar para que o frete seja cotado.
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-3 border border-areia bg-marfim p-3.5">
              <input
                type="checkbox"
                checked={pickupEnabled}
                onChange={(e) => setPickupEnabled(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-oliva-profundo"
              />
              <span className="text-sm">
                <strong className="block font-medium text-cafe">Retirada local</strong>
                <span className="text-xs text-cafe-suave">
                  Exibe regras ativas do tipo Retirada local no checkout.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 border border-areia bg-marfim p-3.5">
              <input
                type="checkbox"
                checked={localDeliveryEnabled}
                onChange={(e) => setLocalDeliveryEnabled(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-oliva-profundo"
              />
              <span className="text-sm">
                <strong className="block font-medium text-cafe">Entrega local</strong>
                <span className="text-xs text-cafe-suave">
                  Exibe regras ativas do tipo Entrega local no checkout.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 border border-areia bg-marfim p-3.5">
              <input
                type="checkbox"
                checked={carrierCorreiosEnabled}
                onChange={(e) => setCarrierCorreiosEnabled(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-oliva-profundo"
              />
              <span className="text-sm">
                <strong className="block font-medium text-cafe">Correios</strong>
                <span className="text-xs text-cafe-suave">
                  Cota PAC e SEDEX automaticamente (via integração Melhor Envio).
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 border border-areia bg-marfim p-3.5">
              <input
                type="checkbox"
                checked={carrierMelhorEnvioEnabled}
                onChange={(e) => setCarrierMelhorEnvioEnabled(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-oliva-profundo"
              />
              <span className="text-sm">
                <strong className="block font-medium text-cafe">Melhor Envio</strong>
                <span className="text-xs text-cafe-suave">
                  Cota Correios e transportadoras privadas habilitadas na sua conta.
                </span>
              </span>
            </label>
          </div>

          <div className="flex items-start gap-2.5 border border-areia bg-papel px-4 py-3 text-xs leading-relaxed text-cafe-suave">
            <Info size={16} className="mt-0.5 shrink-0 text-oliva-profundo" />
            <p>
              Antes de habilitar Correios ou Melhor Envio, confirme com a transportadora se as
              formulações e embalagens dos aromatizadores são aceitas no transporte.
            </p>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-11 items-center gap-2 bg-oliva-profundo px-7 text-sm font-medium text-marfim-claro transition-colors hover:bg-cafe disabled:opacity-60"
          >
            {isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            Salvar configurações
          </button>
        </div>
      </form>

      {/* 4. Status das Integrações (somente leitura, zero segredos expostos) */}
      <section className="space-y-4 border border-areia bg-marfim-claro p-5 sm:p-6">
        <div className="flex items-center gap-2 border-b border-areia pb-3">
          <ShieldCheck size={18} className="text-oliva-profundo" />
          <div>
            <h2 className="font-serif text-xl text-cafe">Status das Integrações</h2>
            <p className="text-xs text-cafe-suave">
              Leitura segura das variáveis de ambiente do servidor (nenhuma chave é exibida).
            </p>
          </div>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {integrations.map((item) => (
            <li
              key={item.key}
              className="flex items-start justify-between gap-3 border border-areia bg-marfim p-3.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-cafe">{item.name}</p>
                <p className="mt-0.5 text-xs text-cafe-suave">{item.description}</p>
              </div>

              <span
                className={`inline-flex shrink-0 items-center gap-1 border px-2 py-0.5 text-[11px] font-medium ${
                  item.configured
                    ? "border-oliva-profundo/35 bg-oliva-claro/25 text-oliva-profundo"
                    : "border-areia bg-marfim-claro text-cafe-suave"
                }`}
              >
                {item.configured ? (
                  <>
                    <CheckCircle2 size={12} />
                    Configurado
                  </>
                ) : (
                  <>
                    <Clock size={12} />
                    Pendente
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
