import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { readMelhorEnvioEnv } from "@/lib/shipping/melhor-envio";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  StoreSettingsForm,
  type InitialStoreSettingsData,
  type IntegrationStatusItem,
} from "./StoreSettingsForm";

export const metadata: Metadata = {
  title: "Configurações",
};

export default async function AdminConfiguracoesPage() {
  await requireAdmin("page");
  const db = requireSupabaseAdminClient();

  const { data: settings } = await db
    .from("store_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  const initialData: InitialStoreSettingsData = {
    storeName: settings?.store_name ?? "Aroma Seu",
    ownerName: settings?.owner_name ?? "",
    documentType: settings?.document_type ?? "CPF",
    documentNumber: settings?.document_number ?? "",
    contactEmail: settings?.contact_email ?? "",
    contactWhatsapp: settings?.contact_whatsapp ?? "",
    originCep: settings?.origin_cep ?? "",
    city: settings?.city ?? "",
    state: settings?.state ?? "",
    defaultProductionDays: settings?.default_production_days ?? 0,
    pickupEnabled: Boolean(settings?.pickup_enabled),
    localDeliveryEnabled: Boolean(settings?.local_delivery_enabled),
    carrierCorreiosEnabled: Boolean(settings?.carrier_correios_enabled),
    carrierMelhorEnvioEnabled: Boolean(settings?.carrier_melhor_envio_enabled),
  };

  // Checa apenas presença booleana das variáveis no servidor — zero exposição de segredos
  const integrations: IntegrationStatusItem[] = [
    {
      key: "supabase",
      name: "Supabase",
      description: "Banco de dados, Auth e Storage",
      configured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() &&
          process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
      ),
    },
    {
      key: "mercadopago",
      name: "Mercado Pago",
      description: "Checkout Pix e cartão de crédito",
      configured: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim()),
    },
    {
      key: "webhook_secret",
      name: "Webhook Secret",
      description: "Assinatura HMAC de notificações",
      configured: Boolean(process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim()),
    },
    {
      key: "melhor_envio",
      name: "Melhor Envio",
      description: "Cotação externa de transportadoras",
      configured: Boolean(readMelhorEnvioEnv().token),
    },
    {
      key: "resend",
      name: "Resend",
      description: "E-mails transacionais e rastreio",
      configured: Boolean(process.env.RESEND_API_KEY?.trim()),
    },
  ];

  return <StoreSettingsForm initialData={initialData} integrations={integrations} />;
}
