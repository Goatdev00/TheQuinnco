-- The Quinn Co: pedidos y suscripciones.
-- El navegador usa la clave publishable (rol anon). Ese rol no lee ni escribe
-- tablas: solo puede llamar a create_order y subscribe.

create table public.products (
  sku text primary key check (sku ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  size text not null,
  price integer check (price > 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
comment on table public.products is 'Copia de src/data/products.ts. La escribe scripts/sync-products.mjs.';

create table public.orders (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^TQC-[2-9A-HJKMNP-Z]{6}$'),
  status text not null default 'nuevo'
    check (status in ('nuevo', 'confirmado', 'enviado', 'entregado', 'cancelado')),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  total integer not null check (total > 0),
  customer_name text not null check (char_length(customer_name) between 3 and 120),
  customer_phone text not null check (customer_phone ~ '^3[0-9]{9}$'),
  city text not null check (char_length(city) between 3 and 80),
  address text not null check (char_length(address) between 6 and 200),
  notes text check (char_length(notes) <= 400),
  consent_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index orders_created_at on public.orders (created_at desc);
create index orders_phone on public.orders (customer_phone, created_at desc);

create table public.subscribers (
  id bigint generated always as identity primary key,
  email text not null unique
    check (email = lower(email) and char_length(email) <= 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  consent_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.subscribers enable row level security;

-- Sin políticas, RLS no deja pasar nada. Además se quitan los permisos de tabla.
revoke all on public.products, public.orders, public.subscribers from anon, authenticated;

-- Valida todo, calcula el total con los precios de la base y devuelve solo el código.
create function public.create_order(
  p_code text,
  p_items jsonb,
  p_name text,
  p_phone text,
  p_city text,
  p_address text,
  p_notes text default null,
  p_consent boolean default false
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_items jsonb;
  v_total bigint;
  v_found integer;
begin
  if p_consent is not true then
    raise exception 'falta la autorizacion de datos' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 10 then
    raise exception 'pedido sin productos' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as i(item)
    where jsonb_typeof(i.item) <> 'object'
       or coalesce(i.item ->> 'sku', '') !~ '^[a-z0-9-]{2,40}$'
       or coalesce(i.item ->> 'quantity', '') !~ '^([1-9]|1[0-9]|20)$'
  ) then
    raise exception 'producto o cantidad invalida' using errcode = '22023';
  end if;
  if (select count(distinct i.item ->> 'sku') from jsonb_array_elements(p_items) as i(item))
     <> jsonb_array_length(p_items) then
    raise exception 'producto repetido' using errcode = '22023';
  end if;

  select
    jsonb_agg(jsonb_build_object(
      'sku', p.sku, 'name', p.name, 'size', p.size, 'price', p.price,
      'quantity', (i.item ->> 'quantity')::integer
    )),
    sum(p.price::bigint * (i.item ->> 'quantity')::integer),
    count(*)
  into v_items, v_total, v_found
  from jsonb_array_elements(p_items) as i(item)
  join public.products as p on p.sku = i.item ->> 'sku'
  where p.active and p.price is not null;

  if v_found <> jsonb_array_length(p_items) then
    raise exception 'producto no disponible' using errcode = '22023';
  end if;

  -- Freno simple contra envíos repetidos.
  if (select count(*) from public.orders as o
      where o.customer_phone = p_phone and o.created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'demasiados pedidos seguidos' using errcode = '54000';
  end if;

  insert into public.orders
    (code, items, total, customer_name, customer_phone, city, address, notes, consent_at)
  values (
    p_code, v_items, v_total::integer, btrim(p_name), p_phone, btrim(p_city),
    btrim(p_address), nullif(btrim(p_notes), ''), now()
  );
  return p_code;
exception
  -- El mensaje original mostraría la fila completa.
  when check_violation or not_null_violation or unique_violation then
    raise exception 'datos del pedido invalidos' using errcode = '22023';
end;
$$;

-- Responde igual si el correo es nuevo, si ya estaba o si cayó en la trampa para robots.
create function public.subscribe(
  p_email text,
  p_consent boolean default false,
  p_website text default ''
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_website, '') <> '' then
    return;
  end if;
  if p_consent is not true then
    raise exception 'falta la autorizacion de datos' using errcode = '22023';
  end if;
  insert into public.subscribers (email, consent_at)
  values (lower(btrim(p_email)), now())
  on conflict (email) do nothing;
exception
  when check_violation or not_null_violation then
    raise exception 'correo invalido' using errcode = '22023';
end;
$$;

revoke execute on function public.create_order(text, jsonb, text, text, text, text, text, boolean)
  from public, authenticated;
revoke execute on function public.subscribe(text, boolean, text) from public, authenticated;
grant execute on function public.create_order(text, jsonb, text, text, text, text, text, boolean)
  to anon;
grant execute on function public.subscribe(text, boolean, text) to anon;
