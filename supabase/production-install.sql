-- NACHIZZZ V2 | Pemasangan PRODUCTION sekali sahaja (PostgreSQL 17+).
-- Jalankan pada projek Supabase production yang baharu sahaja selepas
-- kelulusan Ihsan. JANGAN jalankan pada staging atau MVP lama.
-- Tiada data ujian dipindahkan: hanya schema + produk Spicy/BBQ RM3.00.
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
  delivery_fee_sen integer not null default 0,
  subtotal_sen integer generated always as (quantity * unit_price_sen) stored,
  total_sen integer generated always as
    (quantity * unit_price_sen + delivery_fee_sen) stored,
  status text not null default 'pending'
    check (status in ('pending', 'preparing', 'ready', 'completed', 'cancelled')),
  -- V2: lajur aditif. Baris warisan (pra-V2) kekal contact_phone NULL,
  -- fulfilment NULL (kaedah kutipan tidak pernah direkodkan) dan
  -- data_agreed false; tiada nilai direka-reka.
  contact_phone text
    check (contact_phone is null or contact_phone ~ '^\+601[0-9]{8,9}$'),
  fulfilment text
    check (fulfilment is null or fulfilment in ('pickup', 'delivery')),
  delivery_location text
    check (delivery_location is null
           or char_length(btrim(delivery_location)) between 1 and 200),
  data_agreed boolean not null default false,
  finalized_at timestamptz,
  personal_data_removed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Caj sifar dikekalkan untuk pesanan yang direkodkan sebelum caj berkuat kuasa.
  constraint orders_delivery_fee check (
    delivery_fee_sen = 0
    or (delivery_fee_sen = 100 and fulfilment is not distinct from 'delivery')
  ),
  constraint orders_finalized_status check (
    finalized_at is null or status in ('completed', 'cancelled')
  ),
  constraint orders_personal_data_removed check (
    personal_data_removed_at is null or (
      finalized_at is not null
      and personal_data_removed_at >= finalized_at
      and customer_alias = 'Data dipadam'
      and contact_phone is null
      and delivery_location is null
    )
  ),
  constraint orders_fulfilment_location check (
    case
      when fulfilment = 'delivery' and personal_data_removed_at is null
        then delivery_location is not null
      else delivery_location is null
    end
  )
);

create index orders_created_at_id_idx on public.orders (created_at desc, id);
create index orders_status_created_idx on public.orders (status, created_at desc, id);
create index orders_phone_created_idx on public.orders (contact_phone, created_at desc);

-- V2 anti-spam: kiraan pesanan per telefon dalam tetingkap masa.
-- Tiada geran kepada anon/authenticated; hanya RPC security definer menyentuh.
create table public.order_phone_rate (
  phone text primary key
    check (phone ~ '^\+601[0-9]{8,9}$'),
  window_start timestamptz not null default now(),
  order_count integer not null default 0 check (order_count between 0 and 5)
);

alter table public.order_phone_rate enable row level security;

revoke all on table public.order_phone_rate from public, anon, authenticated;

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
    if v_previous.personal_data_removed_at is not null
       or v_previous.product_id is distinct from p_product_id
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
  set status = p_next,
      finalized_at = case when p_next in ('completed', 'cancelled')
                          then pg_catalog.clock_timestamp() end
  where id = p_order_id;

  return p_next;
end;
$$;

-- Pemasangan baharu guna laluan V2 sahaja.
revoke all on function public.place_order(uuid, text, integer, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.set_order_status(uuid, text, text)
  from public, anon, authenticated;

grant execute on function public.set_order_status(uuid, text, text)
  to authenticated;

-- V2: gantian place_order. Pemanggil menghantar telefon, kaedah kutipan
-- yang diluluskan seller, lokasi (jika delivery) dan persetujuan data.
-- Normalisasi dan pengesahan berlaku di pelayan; harga daripada database;
-- rujukan UUID penuh kekal canonical.
create function public.place_order_v2(
  p_product_id uuid,
  p_alias text,
  p_quantity integer,
  p_request_id uuid,
  p_contact_phone text,
  p_fulfilment text,
  p_delivery_location text,
  p_agreed boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Aksara ruang yang dibuang oleh JavaScript String.trim().
  v_ws text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
  v_alias text := pg_catalog.btrim(p_alias, v_ws);
  v_location text := pg_catalog.btrim(coalesce(p_delivery_location, ''), v_ws);
  v_digits text;
  v_phone text;
  v_previous public.orders%rowtype;
  v_price integer;
  v_delivery_fee integer;
  v_reference uuid;
  v_count integer;
  v_now timestamptz;
begin
  if p_request_id is null then
    raise exception 'invalid_order';
  end if;

  -- Lokasi pickup mesti kosong; '' dan null sama-sama dikira kosong supaya
  -- retry sah yang menghantar '' tidak ditolak sebelum padanan idempotensi.
  if p_fulfilment = 'pickup' and nullif(p_delivery_location, '') is not null then
    raise exception 'location_not_needed';
  end if;

  -- Permintaan serentak dengan UUID yang sama diproses satu demi satu.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_request_id::text, 0));

  -- Telefon dinormalkan lebih awal: retry dengan format taipan berbeza
  -- (contoh 012-345 6789 vs +60123456789) dianggap input yang sama.
  -- Huruf dan aksara luar biasa ditolak SEBELUM pemisah dibuang, supaya
  -- "a0123456789" tidak menjadi nombor sah.
  if p_contact_phone is null then
    raise exception 'invalid_order';
  end if;
  if p_contact_phone !~ '^[+0-9][0-9 ()\.-]*$' then
    raise exception 'invalid_order';
  end if;
  v_digits := pg_catalog.regexp_replace(p_contact_phone, '[ ()\.-]', '', 'g');
  if pg_catalog.left(v_digits, 3) = '+60' then
    v_phone := v_digits;
  elsif pg_catalog.left(v_digits, 2) = '60' then
    v_phone := '+' || v_digits;
  elsif pg_catalog.left(v_digits, 1) = '0' then
    v_phone := '+60' || pg_catalog.substr(v_digits, 2);
  else
    raise exception 'invalid_order';
  end if;
  if v_phone !~ '^\+601[0-9]{8,9}$' then
    raise exception 'invalid_order';
  end if;

  select * into v_previous
  from public.orders
  where request_id = p_request_id;

  if found then
    -- Persetujuan mesti disahkan SECARA EKSPLISIT pada setiap panggilan,
    -- termasuk retry: tanpa p_agreed IS TRUE di sini, retry boleh
    -- pulangkan rujukan lama tanpa pengesahan persetujuan semasa.
    if p_agreed is not true then
      raise exception 'agreement_required';
    end if;
    -- Baris warisan (telefon NULL, fulfilment NULL, tanpa persetujuan)
    -- tidak boleh sepadan dengan input V2: retry lama melalui V2 diolah
    -- sebagai request_conflict, bukan pesanan baharu tanpa kawalan.
    if v_previous.personal_data_removed_at is not null
       or v_previous.product_id is distinct from p_product_id
       or v_previous.customer_alias is distinct from v_alias
       or v_previous.quantity is distinct from p_quantity
       or v_previous.contact_phone is distinct from v_phone
       or v_previous.fulfilment is distinct from p_fulfilment
       or v_previous.delivery_location is distinct from nullif(v_location, '')
       or v_previous.data_agreed is distinct from true then
      raise exception 'request_conflict';
    end if;
    return v_previous.order_reference::text;
  end if;

  if p_product_id is null
     or v_alias is null or pg_catalog.char_length(v_alias) not between 1 and 40
     or p_quantity is null or p_quantity not between 1 and 10
     or p_fulfilment is null or p_fulfilment not in ('pickup', 'delivery')
     or p_agreed is not true then
    raise exception 'invalid_order';
  end if;

  if p_fulfilment = 'delivery' then
    if v_location = '' then
      raise exception 'delivery_required';
    end if;
    if pg_catalog.char_length(v_location) > 200 then
      raise exception 'invalid_order';
    end if;
  end if;

  select price_sen into v_price
  from public.products
  where id = p_product_id and is_available
  for share;

  if not found then
    raise exception 'product_unavailable';
  end if;

  -- Caj sekali bagi setiap pesanan; lindungi julat integer total_sen.
  v_delivery_fee := case when p_fulfilment = 'delivery' then 100 else 0 end;
  if v_price > (2147483647 - v_delivery_fee) / p_quantity then
    raise exception 'invalid_order';
  end if;

  -- Anti-spam: had dua pesanan berjaya per telefon setiap 10 minit.
  -- Kiraan naik hanya selepas insert berjaya; retry UUID sama pulang
  -- awal di atas dan tidak menyentuh jadual ini.
  v_now := pg_catalog.clock_timestamp();
  insert into public.order_phone_rate (phone, window_start, order_count)
  values (v_phone, v_now, 1)
  on conflict (phone) do update set
    window_start = case
      when public.order_phone_rate.window_start > v_now - interval '10 minutes'
      then public.order_phone_rate.window_start
      else v_now
    end,
    order_count = case
      when public.order_phone_rate.window_start > v_now - interval '10 minutes'
      then public.order_phone_rate.order_count + 1
      else 1
    end
  returning order_count into v_count;

  if v_count > 2 then
    raise exception 'rate_limited';
  end if;

  insert into public.orders (
    request_id, product_id, customer_alias, quantity, unit_price_sen,
    delivery_fee_sen, contact_phone, fulfilment, delivery_location, data_agreed
  ) values (
    p_request_id, p_product_id, v_alias, p_quantity, v_price,
    v_delivery_fee, v_phone, p_fulfilment, nullif(v_location, ''), true
  )
  returning order_reference into v_reference;

  return v_reference::text;
end;
$$;

-- Akses kekal pelayan sahaja (server-only), termasuk selepas delivery
-- diluluskan. Panggilan browser tidak dibenarkan pada bila-bila masa;
-- frontend menghantar pesanan melalui laluan yang disediakan oleh pelayan.
revoke all on function public.place_order_v2(uuid, text, integer, uuid,
  text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.place_order_v2(uuid, text, integer, uuid,
  text, text, text, boolean)
  to service_role;

-- V2: carian pesanan untuk seller. Keahlian disemak dalam fungsi.
-- p_query padankan alias (separa, tidak sensitif huruf), telefon
-- ternormalisasi, UUID penuh, atau Crunch Pass (NZ- + 8 hex pertama
-- order_reference). Perlanggaran Crunch Pass pulangkan SEMUA padanan —
-- kod paparan bukan unik; UUID penuh kekal canonical.
create function public.seller_order_search(
  p_query text default null,
  p_status text default null,
  p_page integer default 0
)
returns table (
  id uuid,
  order_reference uuid,
  customer_alias text,
  contact_phone text,
  fulfilment text,
  delivery_location text,
  quantity integer,
  subtotal_sen integer,
  delivery_fee_sen integer,
  total_sen integer,
  status text,
  created_at timestamptz,
  flavour text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_query text := pg_catalog.btrim(coalesce(p_query, ''));
  v_lower text;
begin
  -- Semakan keahlian (baca biasa; fungsi ini tidak mengubah data).
  perform 1
  from public.seller_accounts
  where user_id = auth.uid();

  if not found then
    raise exception 'seller_required' using errcode = '42501';
  end if;

  if p_status is not null and p_status not in
     ('pending', 'preparing', 'ready', 'completed', 'cancelled') then
    raise exception 'invalid_status';
  end if;
  if p_page is null or p_page < 0 then
    raise exception 'invalid_page';
  end if;

  v_lower := pg_catalog.lower(v_query);

  return query
  select o.id,
         o.order_reference,
         o.customer_alias,
         o.contact_phone,
         o.fulfilment,
         o.delivery_location,
         o.quantity,
         o.subtotal_sen,
         o.delivery_fee_sen,
         o.total_sen,
         o.status,
         o.created_at,
         p.flavour
  from public.orders o
  join public.products p on p.id = o.product_id
  where
    (p_status is null or o.status = p_status)
    and
    (
      v_query = ''
      or pg_catalog.lower(o.customer_alias) like '%' || v_lower || '%'
      or o.contact_phone = (
        -- telefon: normalkan cara sama seperti place_order_v2
        -- (+60 kekal, 60 awalan tambah +, 0 awalan ganti +60)
        case
          when v_query ~ '^[+0-9][0-9 ()\.-]*$' then
            case
              when pg_catalog.left(pg_catalog.regexp_replace(v_query, '[ ()\.-]', '', 'g'), 3) = '+60'
                then pg_catalog.regexp_replace(v_query, '[ ()\.-]', '', 'g')
              when pg_catalog.left(pg_catalog.regexp_replace(v_query, '[ ()\.-]', '', 'g'), 2) = '60'
                then '+' || pg_catalog.regexp_replace(v_query, '[ ()\.-]', '', 'g')
              when pg_catalog.left(pg_catalog.regexp_replace(v_query, '[ ()\.-]', '', 'g'), 1) = '0'
                then '+60' || pg_catalog.substr(pg_catalog.regexp_replace(v_query, '[ ()\.-]', '', 'g'), 2)
              else null
            end
          else null
        end
      )
      or pg_catalog.lower(o.order_reference::text) = v_lower
      or ('nz-' || pg_catalog.substr(pg_catalog.lower(o.order_reference::text), 1, 8)) = v_lower
    )
  order by o.created_at desc, o.id asc
  limit 20 offset p_page * 20;
end;
$$;

revoke all on function public.seller_order_search(text, text, integer)
  from public, anon, authenticated;
grant execute on function public.seller_order_search(text, text, integer)
  to authenticated;

-- V2: ringkasan mingguan daripada pesanan sebenar. Sempadan minggu:
-- Isnin 00:00 (Asia/Kuala_Lumpur) inklusif hingga Isnin berikutnya 00:00
-- eksklusif. Metrik (nama tepat):
--   total_orders_placed  — semua pesanan dalam minggu, apa-apa status.
--   completed_orders     — pesanan berstatus 'completed' sahaja.
--   completed_packs      — jumlah quantity pesanan 'completed'.
--   completed_value_sen  — jumlah akhir total_sen pesanan 'completed',
--                          termasuk caj penghantaran. Nilai
--                          pesanan yang disiapkan, BUKAN wang diterima —
--                          tiada pengesahan bayaran dalam sistem.
--   cancelled_orders     — pesanan berstatus 'cancelled'.
-- Minggu kosong yang berjaya dipulangkan sebagai satu baris sifar;
-- kegagalan query dilaporkan sebagai ralat. Tiada telefon atau lokasi
-- dalam hasil — agregat sahaja.
create function public.weekly_overview(p_week_start date default null)
returns table (
  week_start date,
  week_end date,
  total_orders_placed bigint,
  completed_orders bigint,
  completed_packs bigint,
  completed_value_sen bigint,
  cancelled_orders bigint
)
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  v_start date := coalesce(p_week_start,
    pg_catalog.date_trunc('week',
      (pg_catalog.now() at time zone 'Asia/Kuala_Lumpur'))::date);
  v_from timestamptz;
  v_to timestamptz;
begin
  -- Semakan keahlian (baca biasa; fungsi ini tidak mengubah data).
  perform 1
  from public.seller_accounts
  where user_id = auth.uid();

  if not found then
    raise exception 'seller_required' using errcode = '42501';
  end if;

  if pg_catalog.extract(pg_catalog.btrim('isodow'), v_start)::integer <> 1 then
    raise exception 'invalid_week';
  end if;

  v_from := v_start::timestamp at time zone 'Asia/Kuala_Lumpur';
  v_to := (v_start + 7)::timestamp at time zone 'Asia/Kuala_Lumpur';

  return query
  select v_start,
         v_start + 7,
         pg_catalog.count(*)::bigint,
         pg_catalog.count(*) filter (where o.status = 'completed')::bigint,
         -- coalesce dalam subquery scalar: minggu kosong mesti sifar, bukan NULL.
         (select coalesce(pg_catalog.sum(o2.quantity), 0::bigint)
            from public.orders o2
           where o2.created_at >= v_from and o2.created_at < v_to
             and o2.status = 'completed'),
         (select coalesce(pg_catalog.sum(o2.total_sen), 0::bigint)
            from public.orders o2
           where o2.created_at >= v_from and o2.created_at < v_to
             and o2.status = 'completed'),
         pg_catalog.count(*) filter (where o.status = 'cancelled')::bigint
  from public.orders o
  where o.created_at >= v_from and o.created_at < v_to;
end;
$$;

revoke all on function public.weekly_overview(date)
  from public, anon, authenticated;
grant execute on function public.weekly_overview(date)
  to authenticated;

commit;
