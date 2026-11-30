import type { ShippingRuleType } from "@/types/database";

export interface ShippingItemInput {
  variantId: string;
  quantity: number;
}

export type ShippingOptionType = ShippingRuleType | "melhor_envio";

export interface ShippingOption {
  id: string;
  name: string;
  carrier: string | null;
  ruleType: ShippingOptionType;
  priceCents: number;
  carrierDays: number;
  productionDays: number;
  totalDays: number;
  requiresAddress: boolean;
  description: string | null;
}

export interface ShippingQuoteResponse {
  options: ShippingOption[];
  productionDays: number;
  message?: string;
  warnings?: string[];
}
