import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { requireSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ShippingRuleRow } from "@/types/database";
import { ShippingManager } from "./ShippingManager";

export const metadata: Metadata = {
  title: "Fretes",
};

export default async function AdminFretesPage() {
  await requireAdmin("page");
  const db = requireSupabaseAdminClient();

  const [settingsRes, rulesRes] = await Promise.all([
    db.from("store_settings").select("*").eq("id", 1).maybeSingle(),
    db
      .from("shipping_rules")
      .select("*")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const s = settingsRes.data;
  const rules = (rulesRes.data ?? []) as ShippingRuleRow[];

  return (
    <ShippingManager
      settings={{
        originCep: s?.origin_cep ?? null,
        pickupEnabled: Boolean(s?.pickup_enabled),
        localDeliveryEnabled: Boolean(s?.local_delivery_enabled),
        carrierCorreiosEnabled: Boolean(s?.carrier_correios_enabled),
        carrierMelhorEnvioEnabled: Boolean(s?.carrier_melhor_envio_enabled),
      }}
      rules={rules}
    />
  );
}
