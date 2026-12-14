-- Un producto activo sin precio se puede pedir: el precio se confirma por WhatsApp.
-- Mientras falte alguno, el pedido queda con total nulo.
alter table public.orders alter column total drop not null;
comment on column public.orders.total is
  'Pesos, con los precios de products. Nulo si algún producto tiene el precio por confirmar.';

-- Igual a la anterior, salvo el total y el filtro de precio. Conserva sus permisos.
create or replace function public.create_order(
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
    case when bool_and(p.price is not null)
      then sum(p.price::bigint * (i.item ->> 'quantity')::integer)
    end,
    count(*)
  into v_items, v_total, v_found
  from jsonb_array_elements(p_items) as i(item)
  join public.products as p on p.sku = i.item ->> 'sku'
  where p.active;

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
