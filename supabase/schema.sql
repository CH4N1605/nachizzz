-- NACHIZZZ | Pasang sekali pada projek Supabase staging baharu.
begin;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  flavour text not null unique,
  price_sen integer not null check (price_sen between 1 and 214748364),
  is_available boolean not null default true
);

create table public.seller_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  order_reference uuid not null unique default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  customer_alias text not null check (char_length(customer_alias) between 1 and 40),
  quantity integer not null check (quantity between 1 and 10),
  unit_price_sen integer not null check (unit_price_sen between 1 and 214748364),
  total_sen integer generated always as (quantity * unit_price_sen) stored,
  status text not null default 'pending'
    check (status in ('pending', 'preparing', 'ready', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_created_at_id_idx on public.orders (created_at desc, id);

insert into public.products (flavour, price_sen)
values ('Spicy', 300), ('BBQ', 300);

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.seller_accounts enable row level security;

revoke all on table public.products, public.orders, public.seller_accounts
  from public, anon, authenticated;

grant select on public.products to anon, authenticated;
grant select (user_id) on public.seller_accounts to authenticated;
-- product_id diperlukan untuk hubungan PostgREST orders → products(flavour).
grant select (id, order_reference, product_id, customer_alias, quantity,
              total_sen, status, created_at) on public.orders to authenticated;

create policy seller_self on public.seller_accounts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy public_menu on public.products
  for select to anon, authenticated
  using (is_available);

create policy seller_menu on public.products
  for select to authenticated
  using (exists (
    select 1 from public.seller_accounts
    where user_id = (select auth.uid())
  ));

create policy seller_orders on public.orders
  for select to authenticated
  using (exists (
    select 1 from public.seller_accounts
    where user_id = (select auth.uid())
  ));

create function public.touch_order_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

revoke all on function public.touch_order_updated_at()
  from public, anon, authenticated;

create trigger orders_touch_updated_at
  before update on public.orders
  for each row execute function public.touch_order_updated_at();

create function public.place_order(
  p_product_id uuid,
  p_alias text,
  p_quantity integer,
  p_request_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Aksara ruang yang dibuang oleh JavaScript String.trim().
  v_alias text := pg_catalog.btrim(p_alias,
    U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  v_previous public.orders%rowtype;
  v_price integer;
  v_reference uuid;
begin
  if p_request_id is null then
    raise exception 'invalid_order';
  end if;

  -- Permintaan serentak dengan UUID yang sama diproses satu demi satu.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_request_id::text, 0));

  select * into v_previous
  from public.orders
  where request_id = p_request_id;

  if found then
    if v_previous.product_id is distinct from p_product_id
       or v_previous.customer_alias is distinct from v_alias
       or v_previous.quantity is distinct from p_quantity then
      raise exception 'request_conflict';
    end if;
    return v_previous.order_reference::text;
  end if;

  if p_product_id is null
     or v_alias is null or pg_catalog.char_length(v_alias) not between 1 and 40
     or p_quantity is null or p_quantity not between 1 and 10 then
    raise exception 'invalid_order';
  end if;

  select price_sen into v_price
  from public.products
  where id = p_product_id and is_available
  for share;

  if not found then
    raise exception 'product_unavailable';
  end if;

  insert into public.orders (
    request_id, product_id, customer_alias, quantity, unit_price_sen
  ) values (
    p_request_id, p_product_id, v_alias, p_quantity, v_price
  )
  returning order_reference into v_reference;

  return v_reference::text;
end;
$$;

create function public.set_order_status(
  p_order_id uuid,
  p_expected text,
  p_next text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  perform 1
  from public.seller_accounts
  where user_id = auth.uid()
  for key share;

  if not found then
    raise exception 'seller_required' using errcode = '42501';
  end if;

  select status into v_status
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  if v_status is distinct from p_expected then
    raise exception 'stale_status';
  end if;

  if p_next is null or not (
    (v_status = 'pending' and p_next in ('preparing', 'cancelled')) or
    (v_status = 'preparing' and p_next in ('ready', 'cancelled')) or
    (v_status = 'ready' and p_next in ('completed', 'cancelled'))
  ) then
    raise exception 'invalid_transition';
  end if;

  update public.orders
  set status = p_next
  where id = p_order_id;

  return p_next;
end;
$$;

revoke all on function public.place_order(uuid, text, integer, uuid)
  from public, anon, authenticated;
revoke all on function public.set_order_status(uuid, text, text)
  from public, anon, authenticated;

grant execute on function public.place_order(uuid, text, integer, uuid)
  to anon, authenticated;
grant execute on function public.set_order_status(uuid, text, text)
  to authenticated;

commit;
