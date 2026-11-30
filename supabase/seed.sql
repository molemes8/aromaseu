-- =============================================================================
-- Aroma Seu — Seed inicial (zero conteúdo inventado)
-- Popula apenas as 4 categorias confirmadas e a configuração padrão da loja.
-- =============================================================================

insert into public.categories (name, slug, display_order, is_active)
values
  ('Difusor de Varetas', 'difusor-de-varetas', 1, true),
  ('Home Spray', 'home-spray', 2, true),
  ('Água de Lençóis', 'agua-de-lencois', 3, true),
  ('Aromatizador para Carro', 'aromatizador-para-carro', 4, true)
on conflict (slug) do nothing;

insert into public.store_settings (
  id,
  store_name,
  document_type,
  default_production_days,
  carrier_correios_enabled,
  carrier_melhor_envio_enabled,
  pickup_enabled,
  local_delivery_enabled
)
values (
  1,
  'Aroma Seu',
  'CPF',
  0,
  false,
  false,
  false,
  false
)
on conflict (id) do nothing;

-- =============================================================================
-- Promover o primeiro usuário do Supabase Auth para administrador (owner):
-- 1. Crie o usuário em Authentication > Users no painel do Supabase.
-- 2. Execute o comando abaixo no SQL Editor substituindo pelo e-mail cadastrado:
--
-- insert into public.admin_profiles (id, email, role)
-- select id, email, 'owner'
-- from auth.users
-- where email = 'seu-email@exemplo.com'
-- on conflict (id) do update set role = 'owner';
-- =============================================================================
