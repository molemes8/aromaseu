import "server-only";

import { unstable_cache } from "next/cache";
import { SITE_NAME } from "@/lib/constants";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatCNPJ, formatCPF, formatPhoneBR, onlyDigits } from "@/lib/validation/checkout";
import type { DocumentType } from "@/types/database";

export const STORE_IDENTIFICATION_CACHE_TAG = "store-identification";

export interface StoreIdentification {
  storeName: string;
  ownerName: string | null;
  documentType: DocumentType;
  documentNumber: string | null;
  formattedDocument: string | null;
  contactEmail: string | null;
  contactWhatsapp: string | null;
  formattedWhatsapp: string | null;
  whatsappHref: string | null;
  city: string | null;
  state: string | null;
  cityState: string | null;
  defaultProductionDays: number;
  pickupEnabled: boolean;
  localDeliveryEnabled: boolean;
  carrierCorreiosEnabled: boolean;
  carrierMelhorEnvioEnabled: boolean;
}

const FALLBACK_IDENTIFICATION: StoreIdentification = {
  storeName: SITE_NAME,
  ownerName: null,
  documentType: "CPF",
  documentNumber: null,
  formattedDocument: null,
  contactEmail: null,
  contactWhatsapp: null,
  formattedWhatsapp: null,
  whatsappHref: null,
  city: null,
  state: null,
  cityState: null,
  defaultProductionDays: 0,
  pickupEnabled: false,
  localDeliveryEnabled: false,
  carrierCorreiosEnabled: false,
  carrierMelhorEnvioEnabled: false,
};

function cleanText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

async function fetchStoreIdentificationUncached(): Promise<StoreIdentification> {
  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return FALLBACK_IDENTIFICATION;
  }

  try {
    const { data, error } = await supabase
      .from("store_settings")
      .select(
        `
        store_name,
        owner_name,
        document_type,
        document_number,
        contact_email,
        contact_whatsapp,
        city,
        state,
        default_production_days,
        pickup_enabled,
        local_delivery_enabled,
        carrier_correios_enabled,
        carrier_melhor_envio_enabled
      `,
      )
      .eq("id", 1)
      .maybeSingle();

    if (error || !data) {
      return FALLBACK_IDENTIFICATION;
    }

    const storeName = cleanText(data.store_name) ?? SITE_NAME;
    const ownerName = cleanText(data.owner_name);
    const documentType: DocumentType = data.document_type === "CNPJ" ? "CNPJ" : "CPF";

    const docDigits = onlyDigits(data.document_number ?? "");
    const hasValidLengthDoc =
      (documentType === "CPF" && docDigits.length === 11) ||
      (documentType === "CNPJ" && docDigits.length === 14);
    const documentNumber = docDigits.length > 0 ? docDigits : null;
    const formattedDocument = documentNumber
      ? documentType === "CNPJ"
        ? formatCNPJ(documentNumber)
        : hasValidLengthDoc
          ? formatCPF(documentNumber)
          : documentNumber
      : null;

    const contactEmail = cleanText(data.contact_email);

    const whatsappDigits = onlyDigits(data.contact_whatsapp ?? "");
    const contactWhatsapp =
      whatsappDigits.length >= 10 && whatsappDigits.length <= 11 ? whatsappDigits : null;
    const formattedWhatsapp = contactWhatsapp ? formatPhoneBR(contactWhatsapp) : null;
    const whatsappHref = contactWhatsapp
      ? `https://wa.me/55${contactWhatsapp}?text=${encodeURIComponent(
          `Olá! Vim pelo site da ${storeName} e gostaria de tirar uma dúvida.`,
        )}`
      : null;

    const city = cleanText(data.city);
    const state = cleanText(data.state)?.toUpperCase() ?? null;
    const cityState = city && state ? `${city}/${state}` : city || state || null;

    return {
      storeName,
      ownerName,
      documentType,
      documentNumber,
      formattedDocument,
      contactEmail,
      contactWhatsapp,
      formattedWhatsapp,
      whatsappHref,
      city,
      state,
      cityState,
      defaultProductionDays: Math.max(0, data.default_production_days ?? 0),
      pickupEnabled: Boolean(data.pickup_enabled),
      localDeliveryEnabled: Boolean(data.local_delivery_enabled),
      carrierCorreiosEnabled: Boolean(data.carrier_correios_enabled),
      carrierMelhorEnvioEnabled: Boolean(data.carrier_melhor_envio_enabled),
    };
  } catch {
    return FALLBACK_IDENTIFICATION;
  }
}

const getCachedStoreIdentification = unstable_cache(
  fetchStoreIdentificationUncached,
  ["aroma-seu-store-identification-v1"],
  {
    revalidate: 300,
    tags: [STORE_IDENTIFICATION_CACHE_TAG],
  },
);

/**
 * Retorna de forma segura (estritamente server-side, sem abrir RLS de `store_settings` para `anon`)
 * os dados institucionais e de atendimento da loja para exibição controlada conforme Decreto 7.962/2013.
 */
export async function getStoreIdentification(): Promise<StoreIdentification> {
  return getCachedStoreIdentification();
}
