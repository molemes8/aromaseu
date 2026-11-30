-- =============================================================================
-- Aroma Seu — Migration 003: Idempotência de checkout e controle de cupons
-- =============================================================================

alter table public.orders
  add column if not exists payment_preference_id text,
  add column if not exists payment_checkout_url text,
  add column if not exists coupon_counted boolean not null default false;

create index if not exists idx_orders_payment_preference_id
  on public.orders (payment_preference_id)
  where payment_preference_id is not null;
