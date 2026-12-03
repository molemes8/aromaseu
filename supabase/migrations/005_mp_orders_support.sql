-- =============================================================================
-- Aroma Seu — Migration 005: Suporte à API de Orders do Mercado Pago (/v1/orders)
-- Compatível e aditiva (mantém colunas legadas para retrocompatibilidade)
-- =============================================================================

alter table public.orders
  add column if not exists mp_order_id text;

create unique index if not exists idx_orders_mp_order_id
  on public.orders (mp_order_id)
  where mp_order_id is not null;

comment on column public.orders.mp_order_id is
  'Identificador da Order no Mercado Pago Checkout Pro (API /v1/orders, ex.: ORD01...).';

-- Recarrega o cache de schema do PostgREST no Supabase imediatamente
notify pgrst, 'reload schema';
