-- =============================================================================
-- Aroma Seu — Migration 004: Permissões SQL explícitas (GRANT) para service_role
-- =============================================================================
-- Causa raiz corrigida:
-- No PostgreSQL, o atributo BYPASSRLS da role `service_role` (usada pela chave
-- `sb_secret_...` em `createSupabaseAdminClient()`) ignora políticas de RLS,
-- mas NÃO substitui privilégios básicos de tabela (`GRANT SELECT/INSERT/UPDATE/DELETE`).
-- Sem estes GRANTs explícitos, consultas via `sb_secret_...` falham com:
--   42501: permission denied for table product_variants / store_settings / coupons / orders
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- 1. Acesso administrativo completo ao backend server-side (`service_role` / `sb_secret_...`)
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

alter default privileges in schema public
  grant all privileges on tables to service_role;

alter default privileges in schema public
  grant all privileges on sequences to service_role;

-- 2. Leitura pública da vitrine (`anon` / `sb_publishable_...`), filtrada por RLS
grant select on
  public.categories,
  public.fragrances,
  public.products,
  public.product_variants,
  public.product_images,
  public.shipping_rules,
  public.public_store_settings
to anon;

-- Defesa em profundidade: garante zero permissão para `anon` em tabelas sensíveis
revoke all on
  public.coupons,
  public.store_settings,
  public.orders,
  public.order_items,
  public.payment_webhook_events,
  public.admin_profiles
from anon;

-- 3. Papel `authenticated` (protegido pelas políticas RLS `using (public.is_admin())`)
grant select, insert, update, delete on
  public.categories,
  public.fragrances,
  public.products,
  public.product_variants,
  public.product_images,
  public.coupons,
  public.shipping_rules,
  public.store_settings,
  public.orders,
  public.order_items
to authenticated;

grant select on
  public.public_store_settings,
  public.payment_webhook_events,
  public.admin_profiles
to authenticated;
