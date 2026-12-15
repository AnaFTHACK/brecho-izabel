create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);

create table public.addresses (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  cep text, street text, number text, complement text,
  neighborhood text, city text, state text, reference text
);

create table public.brands (
  id serial primary key,
  name text not null check (length(trim(name)) > 0)
);
create unique index brands_name_unique on public.brands (lower(trim(name)));

create table public.piece_types (
  id serial primary key,
  name text not null check (length(trim(name)) > 0)
);
create unique index piece_types_name_unique on public.piece_types (lower(trim(name)));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text,
  category text check (category in ('feminino','masculino','infantil')),
  type_id int references public.piece_types(id),
  brand_id int references public.brands(id),
  size text check (size in ('PP','P','M','G','GG','XG')
                   or size ~ '^(3[3-9]|4[0-4])$'),
  price numeric(10,2) check (price >= 0),
  imperfections text,
  measures text,
  condition text check (condition in ('novo_com_etiquetas','otimo','bom','com_marcas_de_uso')),
  usage_time text check (usage_time in ('nunca_usado','menos_6_meses','6_meses_a_1_ano',
                                        '1_a_2_anos','mais_2_anos','nao_informado')),
  description text,
  status text not null default 'draft'
    check (status in ('draft','available','reserved','sold','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_photos (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  path text not null,
  position int not null check (position between 1 and 5),
  unique (product_id, position)
);

create table public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  primary key (user_id, product_id)
);

create table public.cart_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table public.shipping_rates (
  region text primary key check (region in ('grande_sp','interior','outros','retirada')),
  label text not null,
  price numeric(10,2) not null check (price >= 0)
);

create table public.store_settings (
  id int primary key default 1 check (id = 1),
  whatsapp_number text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  instagram text not null default '',
  pickup_note text not null default
    'O endereço e as orientações para retirada serão combinados pelo WhatsApp após a confirmação do pedido.'
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  user_id uuid references public.profiles(id) on delete set null,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','payment_confirmed','preparing','shipped',
                      'ready_for_pickup','completed','cancelled')),
  delivery_mode text not null check (delivery_mode in ('delivery','pickup')),
  shipping_region text not null,
  shipping_cost numeric(10,2) not null default 0,
  subtotal numeric(10,2) not null,
  total numeric(10,2) not null,
  address jsonb,
  reserved_until timestamptz not null,
  extension_minutes int not null default 0 check (extension_minutes between 0 and 30),
  payment_confirmed_at timestamptz,
  cancel_reason text,
  cancelled_by text check (cancelled_by in ('customer','admin','system')),
  refund_status text not null default 'none' check (refund_status in ('none','pending','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  name_snapshot text not null,
  price_snapshot numeric(10,2) not null,
  active boolean not null default true
);

create unique index order_items_one_active_per_product
  on public.order_items (product_id) where active;

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  note text,
  changed_by uuid,
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.faq_items (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  position int not null default 0
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), 'customer');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.check_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('available','draft','archived') and old.status in ('reserved','sold')
     and exists (select 1 from public.order_items where product_id = new.id and active) then
    raise exception 'Esta peça está ligada a um pedido ativo. Cancele o pedido para liberá-la.';
  end if;
  if new.status = 'available' and old.status in ('draft','archived') then
    if coalesce(trim(new.name),'') = '' or new.category is null or new.type_id is null
       or new.brand_id is null or new.size is null or new.price is null
       or coalesce(trim(new.imperfections),'') = '' then
      raise exception 'Preencha todos os campos obrigatórios antes de publicar.';
    end if;
    if (select count(*) from public.product_photos where product_id = new.id) < 1 then
      raise exception 'Adicione pelo menos 1 foto antes de publicar.';
    end if;
  end if;
  return new;
end $$;

create trigger products_check_publish
  before update on public.products
  for each row execute function public.check_publish();

create or replace function public.check_photo_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.product_photos where product_id = new.product_id) >= 5 then
    raise exception 'Cada peça pode ter no máximo 5 fotos.';
  end if;
  return new;
end $$;

create trigger photos_limit
  before insert on public.product_photos
  for each row execute function public.check_photo_limit();

create or replace function public.expire_reservations() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  for r in
    select id from public.orders
    where status = 'awaiting_payment' and reserved_until < now()
    for update skip locked
  loop
    update public.orders
       set status = 'cancelled', cancelled_by = 'system',
           cancel_reason = 'Reserva expirada', updated_at = now()
     where id = r.id;
    update public.order_items set active = false where order_id = r.id;
    update public.products set status = 'available'
     where id in (select product_id from public.order_items where order_id = r.id)
       and status = 'reserved';
    insert into public.order_status_history (order_id, status, note)
    values (r.id, 'cancelled', 'Reserva expirada (automático)');
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.create_order(
  p_delivery_mode text, p_region text,
  p_address jsonb default null, p_accept_partial boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_unavail jsonb := '[]'::jsonb;
  v_ids uuid[];
  v_subtotal numeric := 0;
  v_ship numeric;
  v_order_id uuid;
  v_number bigint;
  v_until timestamptz;
  r record;
begin
  if v_uid is null then raise exception 'Faça login para finalizar o pedido.'; end if;
  if p_delivery_mode not in ('delivery','pickup') then raise exception 'Modalidade inválida.'; end if;

  perform public.expire_reservations();

  perform 1 from public.products p
    join public.cart_items c on c.product_id = p.id
   where c.user_id = v_uid order by p.id for update of p;

  for r in
    select p.id, p.name, p.price, p.status
      from public.cart_items c join public.products p on p.id = c.product_id
     where c.user_id = v_uid order by p.id
  loop
    if r.status = 'available' then
      v_ids := array_append(v_ids, r.id);
      v_subtotal := v_subtotal + r.price;
    else
      v_unavail := v_unavail || jsonb_build_array(jsonb_build_object('id', r.id, 'name', r.name));
    end if;
  end loop;

  if jsonb_array_length(v_unavail) > 0 then
    delete from public.cart_items
     where user_id = v_uid
       and product_id in (select (e ->> 'id')::uuid from jsonb_array_elements(v_unavail) e);
    if v_ids is null then
      return jsonb_build_object('ok', false, 'reason', 'empty', 'unavailable', v_unavail);
    end if;
    if not p_accept_partial then
      return jsonb_build_object('ok', false, 'reason', 'unavailable', 'unavailable', v_unavail);
    end if;
  end if;

  if v_ids is null then
    return jsonb_build_object('ok', false, 'reason', 'empty', 'unavailable', v_unavail);
  end if;

  if p_delivery_mode = 'pickup' then
    v_ship := 0; p_region := 'retirada'; p_address := null;
  else
    select price into v_ship from public.shipping_rates where region = p_region and region <> 'retirada';
    if v_ship is null then raise exception 'Região de frete inválida.'; end if;
    if p_address is null then raise exception 'Informe o endereço de entrega.'; end if;
  end if;

  v_until := now() + interval '30 minutes';

  insert into public.orders (user_id, delivery_mode, shipping_region, shipping_cost,
                             subtotal, total, address, reserved_until)
  values (v_uid, p_delivery_mode, p_region, v_ship, v_subtotal, v_subtotal + v_ship, p_address, v_until)
  returning id, number into v_order_id, v_number;

  insert into public.order_items (order_id, product_id, name_snapshot, price_snapshot)
  select v_order_id, p.id, p.name, p.price from public.products p where p.id = any (v_ids);

  update public.products set status = 'reserved' where id = any (v_ids);
  delete from public.cart_items where user_id = v_uid and product_id = any (v_ids);

  insert into public.order_status_history (order_id, status, note, changed_by)
  values (v_order_id, 'awaiting_payment', 'Pedido criado; reserva de 30 minutos', v_uid);

  return jsonb_build_object('ok', true, 'order_id', v_order_id, 'number', v_number,
                            'reserved_until', v_until, 'unavailable', v_unavail);
end $$;

create or replace function public.customer_cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.expire_reservations();
  update public.orders
     set status = 'cancelled', cancelled_by = 'customer',
         cancel_reason = 'Cancelado pelo cliente', updated_at = now()
   where id = p_order and user_id = auth.uid() and status = 'awaiting_payment';
  if not found then
    raise exception 'Este pedido não pode ser cancelado por você.';
  end if;
  update public.order_items set active = false where order_id = p_order;
  update public.products set status = 'available'
   where id in (select product_id from public.order_items where order_id = p_order)
     and status = 'reserved';
  insert into public.order_status_history (order_id, status, note, changed_by)
  values (p_order, 'cancelled', 'Cancelado pelo cliente', auth.uid());
end $$;

create or replace function public.admin_set_order_status(p_order uuid, p_status text, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  if not public.is_admin() then raise exception 'Acesso negado.'; end if;
  if p_status not in ('payment_confirmed','preparing','shipped','ready_for_pickup','completed') then
    raise exception 'Status inválido. Para cancelar, use o cancelamento com justificativa.';
  end if;

  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if o.status in ('cancelled','completed') then
    raise exception 'Este pedido já está encerrado.';
  end if;

  if p_status = 'payment_confirmed' then
    if o.status <> 'awaiting_payment' then raise exception 'O pagamento já foi confirmado.'; end if;
  else
    if o.payment_confirmed_at is null then raise exception 'Confirme o pagamento primeiro.'; end if;
  end if;
  if p_status = 'shipped' and o.delivery_mode <> 'delivery' then
    raise exception '"Despachado" vale apenas para entrega.';
  end if;
  if p_status = 'ready_for_pickup' and o.delivery_mode <> 'pickup' then
    raise exception '"Disponível para retirada" vale apenas para retirada presencial.';
  end if;

  update public.orders
     set status = p_status,
         payment_confirmed_at = case when p_status = 'payment_confirmed' then now() else payment_confirmed_at end,
         updated_at = now()
   where id = p_order;

  if p_status = 'payment_confirmed' then
    update public.products set status = 'sold'
     where id in (select product_id from public.order_items where order_id = p_order);
  end if;

  insert into public.order_status_history (order_id, status, note, changed_by)
  values (p_order, p_status, p_note, auth.uid());
end $$;

create or replace function public.admin_cancel_order(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  if not public.is_admin() then raise exception 'Acesso negado.'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Informe a justificativa do cancelamento.'; end if;

  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if o.status in ('cancelled','completed') then raise exception 'Este pedido já está encerrado.'; end if;

  update public.orders
     set status = 'cancelled', cancelled_by = 'admin', cancel_reason = p_reason,
         refund_status = case when o.payment_confirmed_at is not null then 'pending' else 'none' end,
         updated_at = now()
   where id = p_order;
  update public.order_items set active = false where order_id = p_order;
  update public.products set status = 'available'
   where id in (select product_id from public.order_items where order_id = p_order)
     and status in ('reserved','sold');
  insert into public.order_status_history (order_id, status, note, changed_by)
  values (p_order, 'cancelled', p_reason, auth.uid());
end $$;

create or replace function public.admin_extend_reservation(p_order uuid, p_minutes int) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  if not public.is_admin() then raise exception 'Acesso negado.'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 30 then
    raise exception 'Informe de 1 a 30 minutos.';
  end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if o.status <> 'awaiting_payment' or o.reserved_until < now() then
    raise exception 'A reserva não está ativa.';
  end if;
  if o.extension_minutes + p_minutes > 30 then
    raise exception 'O acréscimo total não pode passar de 30 minutos (restam % min).', 30 - o.extension_minutes;
  end if;
  update public.orders
     set reserved_until = reserved_until + make_interval(mins => p_minutes),
         extension_minutes = extension_minutes + p_minutes, updated_at = now()
   where id = p_order;
  insert into public.order_status_history (order_id, status, note, changed_by)
  values (p_order, 'awaiting_payment', 'Reserva prorrogada em ' || p_minutes || ' min', auth.uid());
end $$;

create or replace function public.admin_mark_refunded(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Acesso negado.'; end if;
  update public.orders set refund_status = 'refunded', updated_at = now()
   where id = p_order and refund_status = 'pending';
  if not found then raise exception 'Não há reembolso pendente neste pedido.'; end if;
  insert into public.order_status_history (order_id, status, note, changed_by)
  select id, status, 'Reembolso registrado como realizado', auth.uid() from public.orders where id = p_order;
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  if exists (select 1 from public.orders where user_id = auth.uid() and status = 'awaiting_payment') then
    raise exception 'Cancele os pedidos que aguardam pagamento antes de excluir a conta.';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.create_order(text,text,jsonb,boolean) from public, anon;
revoke execute on function public.customer_cancel_order(uuid) from public, anon;
revoke execute on function public.admin_set_order_status(uuid,text,text) from public, anon;
revoke execute on function public.admin_cancel_order(uuid,text) from public, anon;
revoke execute on function public.admin_extend_reservation(uuid,int) from public, anon;
revoke execute on function public.admin_mark_refunded(uuid) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.create_order(text,text,jsonb,boolean) to authenticated;
grant execute on function public.customer_cancel_order(uuid) to authenticated;
grant execute on function public.admin_set_order_status(uuid,text,text) to authenticated;
grant execute on function public.admin_cancel_order(uuid,text) to authenticated;
grant execute on function public.admin_extend_reservation(uuid,int) to authenticated;
grant execute on function public.admin_mark_refunded(uuid) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.expire_reservations() to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.brands enable row level security;
alter table public.piece_types enable row level security;
alter table public.products enable row level security;
alter table public.product_photos enable row level security;
alter table public.favorites enable row level security;
alter table public.cart_items enable row level security;
alter table public.shipping_rates enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.reviews enable row level security;
alter table public.faq_items enable row level security;

revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy addresses_own on public.addresses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy favorites_own on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_own on public.cart_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy products_public on public.products for select to anon, authenticated
  using (status in ('available','reserved'));
create policy photos_public on public.product_photos for select to anon, authenticated
  using (exists (select 1 from public.products p
                 where p.id = product_id and p.status in ('available','reserved')));
create policy brands_public on public.brands for select to anon, authenticated using (true);
create policy types_public on public.piece_types for select to anon, authenticated using (true);
create policy rates_public on public.shipping_rates for select to anon, authenticated using (true);
create policy settings_public on public.store_settings for select to anon, authenticated using (true);
create policy faq_public on public.faq_items for select to anon, authenticated using (true);
create policy reviews_public on public.reviews for select to anon, authenticated using (not hidden);

create policy orders_own on public.orders for select to authenticated using (user_id = auth.uid());
create policy order_items_own on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy history_own on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

create policy reviews_insert on public.reviews for insert to authenticated
  with check (user_id = auth.uid() and exists (
    select 1 from public.orders o
    where o.id = order_id and o.user_id = auth.uid() and o.status = 'completed'));

create policy admin_products on public.products for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_photos on public.product_photos for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_brands on public.brands for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_types on public.piece_types for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_rates on public.shipping_rates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_settings on public.store_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_faq on public.faq_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_reviews on public.reviews for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_orders on public.orders for select to authenticated using (public.is_admin());
create policy admin_order_items on public.order_items for select to authenticated using (public.is_admin());
create policy admin_history on public.order_status_history for select to authenticated using (public.is_admin());

insert into storage.buckets (id, name, public)
values ('product-photos', 'product-photos', true)
on conflict (id) do nothing;

create policy "fotos: leitura pública" on storage.objects for select
  using (bucket_id = 'product-photos');
create policy "fotos: envio só admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-photos' and public.is_admin());
create policy "fotos: alteração só admin" on storage.objects for update to authenticated
  using (bucket_id = 'product-photos' and public.is_admin());
create policy "fotos: exclusão só admin" on storage.objects for delete to authenticated
  using (bucket_id = 'product-photos' and public.is_admin());

insert into public.shipping_rates (region, label, price) values
  ('grande_sp', 'Grande São Paulo', 10.00),
  ('interior',  'Interior do estado da loja', 15.00),
  ('outros',    'Outros estados', 20.00),
  ('retirada',  'Retirada presencial', 0.00);

insert into public.store_settings (id, whatsapp_number) values (1, '5511999990000');

insert into public.piece_types (name) values
  ('Camiseta'), ('Calça'), ('Vestido'), ('Saia'), ('Jaqueta'), ('Calçado');

grant usage on schema public to anon, authenticated;
grant select on public.products, public.product_photos, public.brands, public.piece_types,
  public.shipping_rates, public.store_settings, public.faq_items, public.reviews to anon, authenticated;
grant insert, update, delete on public.products, public.product_photos, public.brands, public.piece_types,
  public.shipping_rates, public.store_settings, public.faq_items, public.reviews to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.addresses, public.favorites, public.cart_items to authenticated;
grant select on public.orders, public.order_items, public.order_status_history to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
