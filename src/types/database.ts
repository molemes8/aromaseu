export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type DocumentType = "CPF" | "CNPJ";
export type DiscountType = "percentage" | "fixed_cents";
export type ShippingRuleType = "local_delivery" | "pickup" | "fixed_region";
export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "preparing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";
export type PaymentStatus = "pending" | "approved" | "rejected" | "cancelled" | "refunded";
export type PaymentMethod = "pix" | "credit_card";
export type WebhookProcessingStatus = "received" | "processed" | "ignored" | "failed";
export type AdminRole = "owner" | "admin";

export interface ShippingAddress {
  cep: string;
  street: string;
  number: string;
  complement?: string | null;
  neighborhood: string;
  city: string;
  state: string;
  reference?: string | null;
}

export type Database = {
  public: {
    Tables: {
      admin_profiles: {
        Row: {
          id: string;
          email: string;
          role: AdminRole;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          role?: AdminRole;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          role?: AdminRole;
          created_at?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          display_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string | null;
          display_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          display_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fragrances: {
        Row: {
          id: string;
          name: string;
          slug: string;
          short_description: string | null;
          olfactory_notes: string | null;
          is_active: boolean;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          short_description?: string | null;
          olfactory_notes?: string | null;
          is_active?: boolean;
          display_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          short_description?: string | null;
          olfactory_notes?: string | null;
          is_active?: boolean;
          display_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          category_id: string;
          name: string;
          slug: string;
          description: string | null;
          usage_instructions: string | null;
          care_instructions: string | null;
          production_days: number;
          is_active: boolean;
          is_featured: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          category_id: string;
          name: string;
          slug: string;
          description?: string | null;
          usage_instructions?: string | null;
          care_instructions?: string | null;
          production_days?: number;
          is_active?: boolean;
          is_featured?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          category_id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          usage_instructions?: string | null;
          care_instructions?: string | null;
          production_days?: number;
          is_active?: boolean;
          is_featured?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      product_variants: {
        Row: {
          id: string;
          product_id: string;
          fragrance_id: string | null;
          sku: string;
          volume_label: string;
          volume_ml: number | null;
          price_cents: number;
          compare_at_price_cents: number | null;
          stock_quantity: number;
          weight_grams: number;
          length_cm: number;
          width_cm: number;
          height_cm: number;
          image_url: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          product_id: string;
          fragrance_id?: string | null;
          sku: string;
          volume_label: string;
          volume_ml?: number | null;
          price_cents: number;
          compare_at_price_cents?: number | null;
          stock_quantity?: number;
          weight_grams?: number;
          length_cm?: number;
          width_cm?: number;
          height_cm?: number;
          image_url?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          product_id?: string;
          fragrance_id?: string | null;
          sku?: string;
          volume_label?: string;
          volume_ml?: number | null;
          price_cents?: number;
          compare_at_price_cents?: number | null;
          stock_quantity?: number;
          weight_grams?: number;
          length_cm?: number;
          width_cm?: number;
          height_cm?: number;
          image_url?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_variants_fragrance_id_fkey";
            columns: ["fragrance_id"];
            isOneToOne: false;
            referencedRelation: "fragrances";
            referencedColumns: ["id"];
          },
        ];
      };
      product_images: {
        Row: {
          id: string;
          product_id: string;
          variant_id: string | null;
          url: string;
          alt_text: string | null;
          display_order: number;
          is_primary: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          product_id: string;
          variant_id?: string | null;
          url: string;
          alt_text?: string | null;
          display_order?: number;
          is_primary?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          product_id?: string;
          variant_id?: string | null;
          url?: string;
          alt_text?: string | null;
          display_order?: number;
          is_primary?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_images_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      coupons: {
        Row: {
          id: string;
          code: string;
          discount_type: DiscountType;
          discount_value: number;
          min_order_cents: number;
          max_uses: number | null;
          uses_count: number;
          starts_at: string | null;
          expires_at: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          discount_type: DiscountType;
          discount_value: number;
          min_order_cents?: number;
          max_uses?: number | null;
          uses_count?: number;
          starts_at?: string | null;
          expires_at?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          discount_type?: DiscountType;
          discount_value?: number;
          min_order_cents?: number;
          max_uses?: number | null;
          uses_count?: number;
          starts_at?: string | null;
          expires_at?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      shipping_rules: {
        Row: {
          id: string;
          name: string;
          rule_type: ShippingRuleType;
          cep_start: string | null;
          cep_end: string | null;
          price_cents: number;
          extra_days: number;
          description: string | null;
          is_active: boolean;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          rule_type: ShippingRuleType;
          cep_start?: string | null;
          cep_end?: string | null;
          price_cents?: number;
          extra_days?: number;
          description?: string | null;
          is_active?: boolean;
          display_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          rule_type?: ShippingRuleType;
          cep_start?: string | null;
          cep_end?: string | null;
          price_cents?: number;
          extra_days?: number;
          description?: string | null;
          is_active?: boolean;
          display_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      store_settings: {
        Row: {
          id: number;
          store_name: string;
          owner_name: string | null;
          document_type: DocumentType;
          document_number: string | null;
          contact_email: string | null;
          contact_whatsapp: string | null;
          origin_cep: string | null;
          city: string | null;
          state: string | null;
          default_production_days: number;
          carrier_correios_enabled: boolean;
          carrier_melhor_envio_enabled: boolean;
          pickup_enabled: boolean;
          local_delivery_enabled: boolean;
          updated_at: string;
        };
        Insert: {
          id?: number;
          store_name?: string;
          owner_name?: string | null;
          document_type?: DocumentType;
          document_number?: string | null;
          contact_email?: string | null;
          contact_whatsapp?: string | null;
          origin_cep?: string | null;
          city?: string | null;
          state?: string | null;
          default_production_days?: number;
          carrier_correios_enabled?: boolean;
          carrier_melhor_envio_enabled?: boolean;
          pickup_enabled?: boolean;
          local_delivery_enabled?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: number;
          store_name?: string;
          owner_name?: string | null;
          document_type?: DocumentType;
          document_number?: string | null;
          contact_email?: string | null;
          contact_whatsapp?: string | null;
          origin_cep?: string | null;
          city?: string | null;
          state?: string | null;
          default_production_days?: number;
          carrier_correios_enabled?: boolean;
          carrier_melhor_envio_enabled?: boolean;
          pickup_enabled?: boolean;
          local_delivery_enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          order_number: string;
          access_token: string;
          idempotency_key: string;
          customer_name: string;
          customer_email: string;
          customer_phone: string;
          customer_cpf: string;
          shipping_address: Json;
          shipping_method_name: string;
          shipping_carrier: string | null;
          shipping_cents: number;
          estimated_delivery_days: number | null;
          tracking_code: string | null;
          subtotal_cents: number;
          discount_cents: number;
          total_cents: number;
          coupon_id: string | null;
          coupon_code: string | null;
          status: OrderStatus;
          payment_status: PaymentStatus;
          payment_method: PaymentMethod | null;
          payment_provider: string;
          payment_external_id: string | null;
          mp_order_id: string | null;
          payment_preference_id: string | null;
          payment_checkout_url: string | null;
          coupon_counted: boolean;
          stock_deducted: boolean;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          order_number?: string;
          access_token?: string;
          idempotency_key: string;
          customer_name: string;
          customer_email: string;
          customer_phone: string;
          customer_cpf: string;
          shipping_address: Json;
          shipping_method_name: string;
          shipping_carrier?: string | null;
          shipping_cents?: number;
          estimated_delivery_days?: number | null;
          tracking_code?: string | null;
          subtotal_cents: number;
          discount_cents?: number;
          total_cents: number;
          coupon_id?: string | null;
          coupon_code?: string | null;
          status?: OrderStatus;
          payment_status?: PaymentStatus;
          payment_method?: PaymentMethod | null;
          payment_provider?: string;
          payment_external_id?: string | null;
          mp_order_id?: string | null;
          payment_preference_id?: string | null;
          payment_checkout_url?: string | null;
          coupon_counted?: boolean;
          stock_deducted?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          order_number?: string;
          access_token?: string;
          idempotency_key?: string;
          customer_name?: string;
          customer_email?: string;
          customer_phone?: string;
          customer_cpf?: string;
          shipping_address?: Json;
          shipping_method_name?: string;
          shipping_carrier?: string | null;
          shipping_cents?: number;
          estimated_delivery_days?: number | null;
          tracking_code?: string | null;
          subtotal_cents?: number;
          discount_cents?: number;
          total_cents?: number;
          coupon_id?: string | null;
          coupon_code?: string | null;
          status?: OrderStatus;
          payment_status?: PaymentStatus;
          payment_method?: PaymentMethod | null;
          payment_provider?: string;
          payment_external_id?: string | null;
          mp_order_id?: string | null;
          payment_preference_id?: string | null;
          payment_checkout_url?: string | null;
          coupon_counted?: boolean;
          stock_deducted?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orders_coupon_id_fkey";
            columns: ["coupon_id"];
            isOneToOne: false;
            referencedRelation: "coupons";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          variant_id: string | null;
          product_name_snapshot: string;
          fragrance_name_snapshot: string | null;
          volume_label_snapshot: string;
          unit_price_cents: number;
          quantity: number;
          line_total_cents: number;
        };
        Insert: {
          id?: string;
          order_id: string;
          variant_id?: string | null;
          product_name_snapshot: string;
          fragrance_name_snapshot?: string | null;
          volume_label_snapshot: string;
          unit_price_cents: number;
          quantity: number;
          line_total_cents: number;
        };
        Update: {
          id?: string;
          order_id?: string;
          variant_id?: string | null;
          product_name_snapshot?: string;
          fragrance_name_snapshot?: string | null;
          volume_label_snapshot?: string;
          unit_price_cents?: number;
          quantity?: number;
          line_total_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_webhook_events: {
        Row: {
          id: string;
          provider: string;
          external_event_id: string;
          event_type: string;
          payload: Json;
          processing_status: WebhookProcessingStatus;
          error_message: string | null;
          processed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          provider: string;
          external_event_id: string;
          event_type: string;
          payload: Json;
          processing_status?: WebhookProcessingStatus;
          error_message?: string | null;
          processed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          provider?: string;
          external_event_id?: string;
          event_type?: string;
          payload?: Json;
          processing_status?: WebhookProcessingStatus;
          error_message?: string | null;
          processed_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      public_store_settings: {
        Row: {
          store_name: string | null;
          document_type: DocumentType | null;
          contact_email: string | null;
          contact_whatsapp: string | null;
          city: string | null;
          state: string | null;
          default_production_days: number | null;
          carrier_correios_enabled: boolean | null;
          carrier_melhor_envio_enabled: boolean | null;
          pickup_enabled: boolean | null;
          local_delivery_enabled: boolean | null;
          updated_at: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      generate_order_number: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      deduct_order_stock: {
        Args: { p_order_id: string };
        Returns: boolean;
      };
      restore_order_stock: {
        Args: { p_order_id: string };
        Returns: boolean;
      };
      increment_coupon_use: {
        Args: { p_coupon_id: string };
        Returns: number;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type PublicSchema = Database["public"];
export type TableName = keyof PublicSchema["Tables"];
export type ViewName = keyof PublicSchema["Views"];

export type Tables<T extends TableName> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends TableName> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends TableName> = PublicSchema["Tables"][T]["Update"];
export type Views<V extends ViewName> = PublicSchema["Views"][V]["Row"];

export type AdminProfileRow = Tables<"admin_profiles">;
export type CategoryRow = Tables<"categories">;
export type FragranceRow = Tables<"fragrances">;
export type ProductRow = Tables<"products">;
export type ProductVariantRow = Tables<"product_variants">;
export type ProductImageRow = Tables<"product_images">;
export type CouponRow = Tables<"coupons">;
export type ShippingRuleRow = Tables<"shipping_rules">;
export type StoreSettingsRow = Tables<"store_settings">;
export type PublicStoreSettingsRow = Views<"public_store_settings">;
export type OrderRow = Tables<"orders">;
export type OrderItemRow = Tables<"order_items">;
export type PaymentWebhookEventRow = Tables<"payment_webhook_events">;
