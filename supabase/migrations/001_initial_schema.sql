-- =============================================================================
-- Aroma Seu — Migration 001: Schema inicial, RLS, triggers e RPCs atômicas
-- Compatível com PostgreSQL 15+ (Supabase)
-- Valores monetários sempre em INTEGER (centavos).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Administração (declarada primeiro para ser usada por public.is_admin())
-- -----------------------------------------------------------------------------

create table if not exists public.admin_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'admin' check (role in ('owner', 'admin')),
  created_at timestamptz not null default now()
);

-- Verifica se o usuário autenticado atual está explicitamente cadastrado como admin.
-- Nunca tratar auth.role() = 'authenticated' como sinônimo de administrador.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_profiles ap
    where auth.uid() is not null
      and ap.id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Funções auxiliares de trigger e numeração de pedido
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.normalize_coupon_code()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.code := upper(btrim(new.code));
  return new;
end;
$$;

create sequence if not exists public.order_number_seq
  start with 1
  increment by 1
  minvalue 1;

revoke all on sequence public.order_number_seq from public, anon;
grant usage, select on sequence public.order_number_seq to authenticated, service_role;

create or replace function public.generate_order_number()
returns text
language sql
volatile
set search_path = public
as $$
  select 'AS-' || lpad(n::text, greatest(5, char_length(n::text)), '0')
  from nextval('public.order_number_seq') as n;
$$;

revoke all on function public.generate_order_number() from public, anon;
grant execute on function public.generate_order_number() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Tabelas de Catálogo
-- -----------------------------------------------------------------------------

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.fragrances (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- Slug usado na integração do quiz externo: /loja?fragrancia=<slug>&origem=quiz
  slug text not null unique,
  short_description text,
  olfactory_notes text,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null,
  slug text not null unique,
  description text,
  usage_instructions text,
  care_instructions text,
  production_days integer not null default 0 check (production_days >= 0),
  is_active boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  -- Nullable para permitir futuros kits sem fragrância única
  fragrance_id uuid references public.fragrances(id) on delete restrict,
  sku text not null unique,
  volume_label text not null,
  volume_ml integer check (volume_ml is null or volume_ml > 0),
  price_cents integer not null check (price_cents >= 0),
  compare_at_price_cents integer check (compare_at_price_cents is null or compare_at_price_cents >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  weight_grams integer not null default 0 check (weight_grams >= 0),
  length_cm numeric(6, 2) not null default 0 check (length_cm >= 0),
  width_cm numeric(6, 2) not null default 0 check (width_cm >= 0),
  height_cm numeric(6, 2) not null default 0 check (height_cm >= 0),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Impede duplicidade da combinação mesmo quando fragrance_id IS NULL (PostgreSQL 15+)
  constraint product_variants_unique_combination
    unique nulls not distinct (product_id, fragrance_id, volume_label)
);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  url text not null,
  alt_text text,
  display_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. Tabelas de Operação, Frete e Configurações
-- -----------------------------------------------------------------------------

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(btrim(code)) and char_length(btrim(code)) > 0),
  discount_type text not null check (discount_type in ('percentage', 'fixed_cents')),
  discount_value integer not null check (discount_value > 0),
  min_order_cents integer not null default 0 check (min_order_cents >= 0),
  max_uses integer check (max_uses is null or max_uses > 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_percentage_range_check
    check (discount_type <> 'percentage' or discount_value <= 100),
  constraint coupons_date_window_check
    check (starts_at is null or expires_at is null or expires_at > starts_at)
);

create table if not exists public.shipping_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rule_type text not null check (rule_type in ('local_delivery', 'pickup', 'fixed_region')),
  cep_start text,
  cep_end text,
  price_cents integer not null default 0 check (price_cents >= 0),
  extra_days integer not null default 0 check (extra_days >= 0),
  description text,
  is_active boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Tabela singleton (id = 1). Todas as transportadoras iniciam desabilitadas
-- até validação legal do transporte das formulações.
create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  store_name text not null default 'Aroma Seu',
  owner_name text,
  document_type text not null default 'CPF' check (document_type in ('CPF', 'CNPJ')),
  document_number text,
  contact_email text,
  contact_whatsapp text,
  origin_cep text,
  city text,
  state text,
  default_production_days integer not null default 0 check (default_production_days >= 0),
  carrier_correios_enabled boolean not null default false,
  carrier_melhor_envio_enabled boolean not null default false,
  pickup_enabled boolean not null default false,
  local_delivery_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- View pública segura: omite owner_name, document_number (CPF) e origin_cep
-- para evitar exposição irrestrita de dados pessoais pela anon key.
-- Dados exigidos pelo Decreto 7.962/2013 (Lei do E-commerce) podem ser exibidos
-- de forma controlada via server-side nas páginas institucionais ou após migração para CNPJ.
create or replace view public.public_store_settings as
select
  store_name,
  document_type,
  contact_email,
  contact_whatsapp,
  city,
  state,
  default_production_days,
  carrier_correios_enabled,
  carrier_melhor_envio_enabled,
  pickup_enabled,
  local_delivery_enabled,
  updated_at
from public.store_settings
where id = 1;

revoke all on public.public_store_settings from public;
grant select on public.public_store_settings to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. Tabelas de Pedidos, Pagamentos e Idempotência
-- -----------------------------------------------------------------------------

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default public.generate_order_number(),
  access_token uuid not null unique default gen_random_uuid(),
  idempotency_key text not null unique,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  customer_cpf text not null,
  shipping_address jsonb not null,
  shipping_method_name text not null,
  shipping_carrier text,
  shipping_cents integer not null default 0 check (shipping_cents >= 0),
  estimated_delivery_days integer check (estimated_delivery_days is null or estimated_delivery_days >= 0),
  tracking_code text,
  subtotal_cents integer not null check (subtotal_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  coupon_id uuid references public.coupons(id) on delete set null,
  coupon_code text,
  status text not null default 'pending_payment' check (
    status in (
      'pending_payment',
      'paid',
      'preparing',
      'shipped',
      'delivered',
      'cancelled',
      'refunded'
    )
  ),
  payment_status text not null default 'pending' check (
    payment_status in ('pending', 'approved', 'rejected', 'cancelled', 'refunded')
  ),
  payment_method text check (payment_method is null or payment_method in ('pix', 'credit_card')),
  payment_provider text not null default 'mercadopago',
  payment_external_id text unique,
  stock_deducted boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name_snapshot text not null,
  fragrance_name_snapshot text,
  volume_label_snapshot text not null,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity integer not null check (quantity > 0),
  line_total_cents integer not null check (line_total_cents >= 0),
  constraint order_items_line_total_check
    check (line_total_cents = unit_price_cents * quantity)
);

create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_event_id text not null unique,
  event_type text not null,
  payload jsonb not null,
  processing_status text not null default 'received' check (
    processing_status in ('received', 'processed', 'ignored', 'failed')
  ),
  error_message text,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 6. Triggers
-- -----------------------------------------------------------------------------

drop trigger if exists set_updated_at_categories on public.categories;
create trigger set_updated_at_categories
  before update on public.categories
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_fragrances on public.fragrances;
create trigger set_updated_at_fragrances
  before update on public.fragrances
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_products on public.products;
create trigger set_updated_at_products
  before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_product_variants on public.product_variants;
create trigger set_updated_at_product_variants
  before update on public.product_variants
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_coupons on public.coupons;
create trigger set_updated_at_coupons
  before update on public.coupons
  for each row execute function public.set_updated_at();

drop trigger if exists normalize_coupon_code_trigger on public.coupons;
create trigger normalize_coupon_code_trigger
  before insert or update of code on public.coupons
  for each row execute function public.normalize_coupon_code();

drop trigger if exists set_updated_at_shipping_rules on public.shipping_rules;
create trigger set_updated_at_shipping_rules
  before update on public.shipping_rules
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_store_settings on public.store_settings;
create trigger set_updated_at_store_settings
  before update on public.store_settings
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_orders on public.orders;
create trigger set_updated_at_orders
  before update on public.orders
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. Índices de performance
-- -----------------------------------------------------------------------------

create index if not exists idx_categories_active_order
  on public.categories (display_order, name)
  where is_active = true;

create index if not exists idx_fragrances_active_order
  on public.fragrances (display_order, name)
  where is_active = true;

create index if not exists idx_products_category_id
  on public.products (category_id);

create index if not exists idx_products_active_featured
  on public.products (is_featured desc, created_at desc)
  where is_active = true;

create index if not exists idx_product_variants_product_id
  on public.product_variants (product_id);

create index if not exists idx_product_variants_fragrance_id
  on public.product_variants (fragrance_id);

create index if not exists idx_product_variants_volume_label
  on public.product_variants (volume_label);

create index if not exists idx_product_images_product_order
  on public.product_images (product_id, display_order);

create index if not exists idx_product_images_variant_id
  on public.product_images (variant_id)
  where variant_id is not null;

create index if not exists idx_shipping_rules_active_order
  on public.shipping_rules (display_order)
  where is_active = true;

create index if not exists idx_orders_status
  on public.orders (status);

create index if not exists idx_orders_created_at_desc
  on public.orders (created_at desc);

create index if not exists idx_orders_payment_external_id
  on public.orders (payment_external_id)
  where payment_external_id is not null;

create index if not exists idx_order_items_order_id
  on public.order_items (order_id);

create index if not exists idx_order_items_variant_id
  on public.order_items (variant_id)
  where variant_id is not null;

create index if not exists idx_payment_webhook_events_status_created
  on public.payment_webhook_events (processing_status, created_at desc);

-- -----------------------------------------------------------------------------
-- 8. Funções SQL Atômicas (RPC) — Restritas ao service_role
-- -----------------------------------------------------------------------------

-- Baixa estoque de forma atômica, idempotente e à prova de deadlock.
create or replace function public.deduct_order_stock(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stock_deducted boolean;
  v_item record;
begin
  -- Trava o pedido para impedir concorrência na mesma baixa
  select o.stock_deducted
  into v_stock_deducted
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Order % not found', p_order_id using errcode = 'P0002';
  end if;

  if v_stock_deducted then
    return true;
  end if;

  if not exists (
    select 1 from public.order_items oi where oi.order_id = p_order_id
  ) then
    raise exception 'Order % has no items to deduct stock', p_order_id using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.order_items oi where oi.order_id = p_order_id and oi.variant_id is null
  ) then
    raise exception 'Order % contains item without product variant reference', p_order_id using errcode = 'P0001';
  end if;

  -- Trava todas as variações em ordem determinística de id para evitar deadlock
  perform pv.id
  from public.product_variants pv
  where pv.id in (
    select distinct oi.variant_id
    from public.order_items oi
    where oi.order_id = p_order_id
      and oi.variant_id is not null
  )
  order by pv.id asc
  for update;

  -- Valida saldo suficiente para todos os itens (agregando caso a variação se repita)
  for v_item in
    select
      oi.variant_id,
      sum(oi.quantity)::integer as required_qty,
      pv.sku,
      pv.stock_quantity
    from public.order_items oi
    join public.product_variants pv on pv.id = oi.variant_id
    where oi.order_id = p_order_id
    group by oi.variant_id, pv.sku, pv.stock_quantity
    order by oi.variant_id asc
  loop
    if v_item.stock_quantity < v_item.required_qty then
      raise exception
        'Insufficient stock for SKU % (available: %, requested: %)',
        v_item.sku, v_item.stock_quantity, v_item.required_qty
        using errcode = 'P0001';
    end if;
  end loop;

  update public.product_variants pv
  set stock_quantity = pv.stock_quantity - agg.required_qty
  from (
    select oi.variant_id, sum(oi.quantity)::integer as required_qty
    from public.order_items oi
    where oi.order_id = p_order_id
    group by oi.variant_id
  ) as agg
  where pv.id = agg.variant_id;

  update public.orders
  set stock_deducted = true
  where id = p_order_id;

  return true;
end;
$$;

-- Restaura estoque em cancelamento/reembolso de forma atômica e idempotente.
create or replace function public.restore_order_stock(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stock_deducted boolean;
begin
  select o.stock_deducted
  into v_stock_deducted
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Order % not found', p_order_id using errcode = 'P0002';
  end if;

  if not v_stock_deducted then
    return true;
  end if;

  -- Trava as variações ainda existentes em ordem determinística
  perform pv.id
  from public.product_variants pv
  where pv.id in (
    select distinct oi.variant_id
    from public.order_items oi
    where oi.order_id = p_order_id
      and oi.variant_id is not null
  )
  order by pv.id asc
  for update;

  update public.product_variants pv
  set stock_quantity = pv.stock_quantity + agg.restored_qty
  from (
    select oi.variant_id, sum(oi.quantity)::integer as restored_qty
    from public.order_items oi
    where oi.order_id = p_order_id
      and oi.variant_id is not null
    group by oi.variant_id
  ) as agg
  where pv.id = agg.variant_id;

  update public.orders
  set stock_deducted = false
  where id = p_order_id;

  return true;
end;
$$;

-- Incrementa usos de cupom atomicamente respeitando vigência e max_uses.
create or replace function public.increment_coupon_use(p_coupon_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coupon record;
  v_new_count integer;
begin
  select c.is_active, c.starts_at, c.expires_at, c.max_uses, c.uses_count
  into v_coupon
  from public.coupons c
  where c.id = p_coupon_id
  for update;

  if not found then
    raise exception 'Coupon % not found', p_coupon_id using errcode = 'P0002';
  end if;

  if not v_coupon.is_active then
    raise exception 'Coupon % is inactive', p_coupon_id using errcode = 'P0001';
  end if;

  if v_coupon.starts_at is not null and now() < v_coupon.starts_at then
    raise exception 'Coupon % is not active yet', p_coupon_id using errcode = 'P0001';
  end if;

  if v_coupon.expires_at is not null and now() > v_coupon.expires_at then
    raise exception 'Coupon % has expired', p_coupon_id using errcode = 'P0001';
  end if;

  if v_coupon.max_uses is not null and v_coupon.uses_count >= v_coupon.max_uses then
    raise exception 'Coupon % reached maximum uses', p_coupon_id using errcode = 'P0001';
  end if;

  update public.coupons
  set uses_count = uses_count + 1
  where id = p_coupon_id
  returning uses_count into v_new_count;

  return v_new_count;
end;
$$;

revoke all on function public.deduct_order_stock(uuid) from public, anon, authenticated;
grant execute on function public.deduct_order_stock(uuid) to service_role;

revoke all on function public.restore_order_stock(uuid) from public, anon, authenticated;
grant execute on function public.restore_order_stock(uuid) to service_role;

revoke all on function public.increment_coupon_use(uuid) from public, anon, authenticated;
grant execute on function public.increment_coupon_use(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 9. Row Level Security (RLS) em TODAS as tabelas
-- -----------------------------------------------------------------------------

alter table public.categories enable row level security;
alter table public.fragrances enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.coupons enable row level security;
alter table public.shipping_rules enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.admin_profiles enable row level security;

-- Permissões explícitas de schema/tabelas para `service_role` (`sb_secret_...`), `authenticated` e `anon`
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

grant select on
  public.categories,
  public.fragrances,
  public.products,
  public.product_variants,
  public.product_images,
  public.shipping_rules,
  public.public_store_settings
to anon;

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

-- Defesa em profundidade: revoga privilégios de anon em tabelas estritamente privadas
revoke all on public.coupons from anon;
revoke all on public.store_settings from anon;
revoke all on public.orders from anon;
revoke all on public.order_items from anon;
revoke all on public.payment_webhook_events from anon;
revoke all on public.admin_profiles from anon;

-- categories
drop policy if exists "Public can view active categories" on public.categories;
create policy "Public can view active categories"
  on public.categories
  for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories"
  on public.categories
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- fragrances
drop policy if exists "Public can view active fragrances" on public.fragrances;
create policy "Public can view active fragrances"
  on public.fragrances
  for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Admins manage fragrances" on public.fragrances;
create policy "Admins manage fragrances"
  on public.fragrances
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- products
drop policy if exists "Public can view active products" on public.products;
create policy "Public can view active products"
  on public.products
  for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products"
  on public.products
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- product_variants
drop policy if exists "Public can view active variants of active products" on public.product_variants;
create policy "Public can view active variants of active products"
  on public.product_variants
  for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1
      from public.products p
      where p.id = product_variants.product_id
        and p.is_active = true
    )
  );

drop policy if exists "Admins manage product variants" on public.product_variants;
create policy "Admins manage product variants"
  on public.product_variants
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- product_images
drop policy if exists "Public can view images of active products" on public.product_images;
create policy "Public can view images of active products"
  on public.product_images
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.products p
      where p.id = product_images.product_id
        and p.is_active = true
    )
  );

drop policy if exists "Admins manage product images" on public.product_images;
create policy "Admins manage product images"
  on public.product_images
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- shipping_rules
drop policy if exists "Public can view active shipping rules" on public.shipping_rules;
create policy "Public can view active shipping rules"
  on public.shipping_rules
  for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Admins manage shipping rules" on public.shipping_rules;
create policy "Admins manage shipping rules"
  on public.shipping_rules
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- store_settings (privada; leitura pública ocorre exclusivamente via public_store_settings)
drop policy if exists "Admins manage store settings" on public.store_settings;
create policy "Admins manage store settings"
  on public.store_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- coupons (zero acesso anon)
drop policy if exists "Admins manage coupons" on public.coupons;
create policy "Admins manage coupons"
  on public.coupons
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- orders (zero acesso anon; consulta do cliente ocorre via Route Handler com access_token + service_role)
drop policy if exists "Admins manage orders" on public.orders;
create policy "Admins manage orders"
  on public.orders
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- order_items (zero acesso anon)
drop policy if exists "Admins manage order items" on public.order_items;
create policy "Admins manage order items"
  on public.order_items
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- payment_webhook_events (zero acesso anon; escrita feita apenas por service_role nos Route Handlers)
drop policy if exists "Admins view payment webhook events" on public.payment_webhook_events;
create policy "Admins view payment webhook events"
  on public.payment_webhook_events
  for select
  to authenticated
  using (public.is_admin());

-- admin_profiles (zero acesso anon; escrita restrita ao service_role/SQL para evitar escalação de privilégio)
drop policy if exists "Admins view admin profiles" on public.admin_profiles;
create policy "Admins view admin profiles"
  on public.admin_profiles
  for select
  to authenticated
  using (id = auth.uid() or public.is_admin());
