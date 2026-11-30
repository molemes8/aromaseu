"use server";

import { revalidateStoreAndShippingPaths } from "@/lib/admin/revalidate";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  BRAZILIAN_STATES,
  isValidCNPJ,
  isValidCPF,
  isValidEmail,
  isValidPhoneBR,
  onlyDigits,
} from "@/lib/validation/checkout";
import type { DocumentType } from "@/types/database";

export interface StoreSettingsActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export interface SaveStoreSettingsInput {
  storeName: string;
  ownerName: string;
  documentType: DocumentType;
  documentNumber: string;
  contactEmail: string;
  contactWhatsapp: string;
  originCep: string;
  city: string;
  state: string;
  defaultProductionDaysInput: string;
  pickupEnabled: boolean;
  localDeliveryEnabled: boolean;
  carrierCorreiosEnabled: boolean;
  carrierMelhorEnvioEnabled: boolean;
}

function handleActionError(err: unknown, fallback: string): StoreSettingsActionResult {
  if (err instanceof AdminAuthError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: fallback };
}

export async function saveStoreSettingsAction(
  input: SaveStoreSettingsInput,
): Promise<StoreSettingsActionResult> {
  try {
    await requireAdmin("action");
    const db = requireSupabaseAdminClient();

    const storeName = input.storeName.trim();
    if (storeName.length < 2 || storeName.length > 120) {
      return {
        ok: false,
        error: "Informe o nome da loja (mínimo de 2 caracteres).",
      };
    }

    const ownerName = input.ownerName.trim() ? input.ownerName.trim().slice(0, 140) : null;

    const documentType: DocumentType = input.documentType === "CNPJ" ? "CNPJ" : "CPF";
    const docDigits = onlyDigits(input.documentNumber);

    if (docDigits.length > 0) {
      if (documentType === "CPF" && !isValidCPF(docDigits)) {
        return {
          ok: false,
          error: "O CPF informado é inválido. Confira os 11 dígitos ou altere o tipo para CNPJ.",
        };
      }
      if (documentType === "CNPJ" && !isValidCNPJ(docDigits)) {
        return {
          ok: false,
          error: "O CNPJ informado é inválido. Confira os 14 dígitos ou altere o tipo para CPF.",
        };
      }
    }

    const contactEmail = input.contactEmail.trim().toLowerCase();
    if (contactEmail && !isValidEmail(contactEmail)) {
      return {
        ok: false,
        error: "Informe um e-mail de contato válido.",
      };
    }

    const whatsappDigits = onlyDigits(input.contactWhatsapp);
    if (whatsappDigits.length > 0 && !isValidPhoneBR(whatsappDigits)) {
      return {
        ok: false,
        error: "Informe um número de WhatsApp válido com DDD (10 ou 11 dígitos).",
      };
    }

    const originCepDigits = onlyDigits(input.originCep);
    if (originCepDigits.length > 0 && originCepDigits.length !== 8) {
      return {
        ok: false,
        error: "O CEP de origem deve conter exatamente 8 dígitos numéricos.",
      };
    }

    const city = input.city.trim() ? input.city.trim().slice(0, 100) : null;
    const state = input.state.trim() ? input.state.trim().toUpperCase().slice(0, 2) : null;

    if (state && !BRAZILIAN_STATES.has(state)) {
      return {
        ok: false,
        error: "Informe uma UF válida com 2 letras (ex.: SP, RJ, MG).",
      };
    }

    const rawProdDays = input.defaultProductionDaysInput.trim() || "0";
    if (!/^\d+$/.test(rawProdDays)) {
      return {
        ok: false,
        error: "O prazo padrão de produção deve ser um número inteiro (0 ou mais dias úteis).",
      };
    }
    const defaultProductionDays = Math.min(90, Number.parseInt(rawProdDays, 10));

    const { error } = await db.from("store_settings").upsert(
      {
        id: 1,
        store_name: storeName,
        owner_name: ownerName,
        document_type: documentType,
        document_number: docDigits || null,
        contact_email: contactEmail || null,
        contact_whatsapp: whatsappDigits || null,
        origin_cep: originCepDigits || null,
        city,
        state,
        default_production_days: defaultProductionDays,
        pickup_enabled: Boolean(input.pickupEnabled),
        local_delivery_enabled: Boolean(input.localDeliveryEnabled),
        carrier_correios_enabled: Boolean(input.carrierCorreiosEnabled),
        carrier_melhor_envio_enabled: Boolean(input.carrierMelhorEnvioEnabled),
      },
      { onConflict: "id" },
    );

    if (error) {
      return {
        ok: false,
        error: "Não foi possível salvar as configurações da loja.",
      };
    }

    revalidateStoreAndShippingPaths();

    return {
      ok: true,
      message: "Configurações da loja salvas com sucesso.",
    };
  } catch (err) {
    return handleActionError(err, "Erro inesperado ao salvar as configurações.");
  }
}
