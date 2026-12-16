-- The Quinn Co: portafolio de eventos, envíos y pago en línea con Bold.
-- Mismas reglas de siempre: RLS activo, `anon` no lee tablas y el navegador nunca manda
-- precios. Cada función queda con permisos explícitos: primero se quitan a todos y luego se
-- dan solo a quien la usa.

-- ─── Admin ──────────────────────────────────────────────────────────────────────────────

-- La API no expone este esquema: aquí viven las tablas internas y lo que usan las políticas.
create schema if not exists private;

-- Quién administra los eventos. Se agrega a mano en el SQL Editor (docs/04-supabase-y-bold.md).
create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

-- ¿La sesión es de un admin? La usan las políticas de eventos y de fotos.
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.admins as a where a.user_id = (select auth.uid()));
$$;
revoke execute on function private.is_admin() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;

-- El panel la llama al entrar: muestra los eventos o el aviso de que falta permiso.
create function public.am_i_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin();
$$;
revoke execute on function public.am_i_admin() from public, anon, authenticated, service_role;
grant execute on function public.am_i_admin() to authenticated;

-- ─── Eventos ────────────────────────────────────────────────────────────────────────────

-- Portafolio: eventos donde la marca ya estuvo. Los escribe el admin desde /admin/.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  city text not null check (char_length(btrim(city)) between 2 and 60),
  place text check (place is null or char_length(place) <= 80),
  -- Solo eventos que ya pasaron, con la fecha de Colombia: es un portafolio, no una agenda.
  event_date date not null check (event_date <= (now() at time zone 'America/Bogota')::date),
  summary text check (summary is null or char_length(summary) <= 200),
  photo text not null check (photo ~ '^[0-9]{4}/[0-9a-f-]{36}-1600\.(webp|jpg)$'),
  photo_small text not null check (photo_small ~ '^[0-9]{4}/[0-9a-f-]{36}-800\.(webp|jpg)$'),
  photo_alt text not null check (char_length(btrim(photo_alt)) between 5 and 200),
  photo_width integer not null check (photo_width between 200 and 4000),
  photo_height integer not null check (photo_height between 200 and 4000),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.events is
  'Eventos donde la marca ya estuvo. Las fotos viven en el bucket eventos; aquí van sus rutas.';
create index events_published_date on public.events (event_date desc, created_at desc)
  where published;

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select, insert, update, delete on public.events to authenticated;

-- Una sola política: solo un admin ve o cambia filas. El público lee con public_events().
create policy "Eventos: solo admins" on public.events
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.touch_updated_at() from public, anon, authenticated;

create trigger events_updated_at
  before update on public.events
  for each row execute function private.touch_updated_at();

-- Lo que ve cualquiera: los eventos visibles, del más reciente al más viejo.
create function public.public_events()
returns table (
  id uuid,
  name text,
  city text,
  place text,
  event_date date,
  summary text,
  photo text,
  photo_small text,
  photo_alt text,
  photo_width integer,
  photo_height integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.name, e.city, e.place, e.event_date, e.summary,
         e.photo, e.photo_small, e.photo_alt, e.photo_width, e.photo_height
  from public.events as e
  where e.published
  order by e.event_date desc, e.created_at desc
  limit 60;
$$;
revoke execute on function public.public_events() from public, anon, authenticated, service_role;
grant execute on function public.public_events() to anon, authenticated;

-- Fotos de los eventos. El bucket es público: cada foto se descarga por su URL sin permisos.
-- No hay política de lectura para anon: dejaría listar todos los archivos del bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('eventos', 'eventos', true, 4194304, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create policy "Eventos: el admin sube fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'eventos' and (select private.is_admin()));
create policy "Eventos: el admin ve las fotos" on storage.objects
  for select to authenticated
  using (bucket_id = 'eventos' and (select private.is_admin()));
create policy "Eventos: el admin cambia fotos" on storage.objects
  for update to authenticated
  using (bucket_id = 'eventos' and (select private.is_admin()))
  with check (bucket_id = 'eventos' and (select private.is_admin()));
create policy "Eventos: el admin borra fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'eventos' and (select private.is_admin()));

-- ─── Envíos ─────────────────────────────────────────────────────────────────────────────

-- Copia de src/data/shipping.ts. Las filas las escribe scripts/sync-products.mjs; estas son
-- las iniciales, para que la base sirva aunque el script no haya corrido.
create table public.shipping_zones (
  zone text primary key check (zone ~ '^[a-z]{2,20}$'),
  label text not null,
  price integer check (price >= 0),
  days text,
  active boolean not null default true
);
comment on column public.shipping_zones.price is
  'Pesos. Nulo: el envío se cotiza por WhatsApp y el pedido no se puede pagar en línea.';

alter table public.shipping_zones enable row level security;
revoke all on public.shipping_zones from anon, authenticated;

insert into public.shipping_zones (zone, label, price, days) values
  ('bogota', 'Bogotá', 10000, '1 a 2 días hábiles'),
  ('principal', 'Ciudades principales', 18000, '2 a 3 días hábiles'),
  ('otra', 'Otro municipio', null, null)
on conflict (zone) do nothing;

-- ─── Pedidos y pagos ────────────────────────────────────────────────────────────────────

alter table public.orders
  add column zone text references public.shipping_zones (zone),
  add column shipping integer check (shipping >= 0),
  add column payment text not null default 'whatsapp' check (payment in ('whatsapp', 'bold')),
  add column payment_status text not null default 'no_aplica'
    check (payment_status in ('no_aplica', 'pendiente', 'pagado', 'rechazado', 'anulado')),
  add column paid_at timestamptz,
  add column bold_payment_id text;
comment on column public.orders.total is
  'Pesos, solo productos y con los precios de products. Nulo si alguno tiene el precio por confirmar.';
comment on column public.orders.shipping is
  'Pesos, con el precio de la zona al crear el pedido. Nulo: se cotiza por WhatsApp.';
comment on column public.orders.payment_status is
  'no_aplica: pedido por WhatsApp. Con Bold: pendiente, pagado, rechazado o anulado.';

-- Cada vez que alguien abre el pago de Bold nace un intento con su propia referencia.
create table public.payment_attempts (
  reference text primary key check (reference ~ '^[A-Za-z0-9_-]{1,60}$'),
  order_id bigint not null references public.orders (id) on delete cascade,
  amount integer not null check (amount >= 1000),
  created_at timestamptz not null default now()
);
create index payment_attempts_order on public.payment_attempts (order_id);

-- Todo aviso de Bold que llega bien firmado, con lo que se hizo con él (outcome).
create table public.payment_events (
  event_key text primary key,
  reference text,
  type text not null,
  payment_id text,
  amount numeric,
  currency text,
  received_at timestamptz not null default now(),
  outcome text
);
comment on table public.payment_events is
  'Avisos del webhook de Bold. event_key evita procesar dos veces el mismo aviso.';

alter table public.payment_attempts enable row level security;
alter table public.payment_events enable row level security;
revoke all on public.payment_attempts, public.payment_events from anon, authenticated;

-- Versión 3: igual a la 2, más la zona de envío y el medio de pago. Devuelve solo el código.
drop function public.create_order(text, jsonb, text, text, text, text, text, boolean);

create function public.create_order(
  p_code text,
  p_items jsonb,
  p_name text,
  p_phone text,
  p_city text,
  p_address text,
  p_notes text default null,
  p_consent boolean default false,
  p_zone text default 'otra',
  p_payment text default 'whatsapp'
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_items jsonb;
  v_total bigint;
  v_found integer;
  v_shipping integer;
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
  if p_payment is null or p_payment not in ('whatsapp', 'bold') then
    raise exception 'medio de pago invalido' using errcode = '22023';
  end if;

  -- El envío sale de la tabla de zonas, nunca del navegador.
  select z.price into v_shipping
  from public.shipping_zones as z
  where z.zone = p_zone and z.active;
  if not found then
    raise exception 'zona de envio invalida' using errcode = '22023';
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

  -- En línea se cobra productos más envío: todo con precio y desde $1.000, el mínimo de Bold.
  if p_payment = 'bold'
     and (v_total is null or v_shipping is null or v_total + v_shipping < 1000) then
    raise exception 'el pedido no se puede pagar en linea' using errcode = '22023';
  end if;

  -- Freno simple contra envíos repetidos.
  if (select count(*) from public.orders as o
      where o.customer_phone = p_phone and o.created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'demasiados pedidos seguidos' using errcode = '54000';
  end if;

  insert into public.orders
    (code, items, total, customer_name, customer_phone, city, address, notes, consent_at,
     zone, shipping, payment, payment_status)
  values (
    p_code, v_items, v_total::integer, btrim(p_name), p_phone, btrim(p_city),
    btrim(p_address), nullif(btrim(p_notes), ''), now(),
    p_zone, v_shipping, p_payment,
    case when p_payment = 'bold' then 'pendiente' else 'no_aplica' end
  );
  return p_code;
exception
  -- El mensaje original mostraría la fila completa.
  when check_violation or not_null_violation or unique_violation or foreign_key_violation then
    raise exception 'datos del pedido invalidos' using errcode = '22023';
end;
$$;
revoke execute on function
  public.create_order(text, jsonb, text, text, text, text, text, boolean, text, text)
  from public, anon, authenticated, service_role;
grant execute on function
  public.create_order(text, jsonb, text, text, text, text, text, boolean, text, text)
  to anon;

-- La llama solo la Edge Function bold-checkout, con la clave secreta. Busca el pedido por
-- código y celular, y crea un intento con el valor que dice la base. Si el pago anterior se
-- rechazó, el pedido vuelve a 'pendiente': desde ahí, su estado es el del intento nuevo.
-- Errores: 22023 datos malos (400), PT404 no existe (404), PT409 no se puede pagar (409),
-- PT429 demasiados intentos (429). Con PTxxx, la API responde con ese estado HTTP.
create function public.start_bold_payment(p_code text, p_phone text)
returns table (reference text, amount integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_order_id bigint;
  v_amount bigint;
  v_payment text;
  v_status text;
  v_created timestamptz;
  v_reference text;
begin
  if p_code is null or p_code !~ '^TQC-[2-9A-HJKMNP-Z]{6}$'
     or p_phone is null or p_phone !~ '^3[0-9]{9}$' then
    raise exception 'datos invalidos' using errcode = '22023';
  end if;

  -- Bloquea el pedido: si llegan dos intentos al tiempo, se cuentan bien.
  select o.id, o.total::bigint + o.shipping, o.payment, o.payment_status, o.created_at
  into v_order_id, v_amount, v_payment, v_status, v_created
  from public.orders as o
  where o.code = p_code and o.customer_phone = p_phone
  for update;
  if not found then
    raise exception 'pedido no encontrado' using errcode = 'PT404';
  end if;

  if v_payment <> 'bold'
     or v_status not in ('pendiente', 'rechazado')
     or v_created < now() - interval '24 hours'
     or v_amount is null or v_amount < 1000 then
    raise exception 'el pedido no se puede pagar' using errcode = 'PT409';
  end if;

  if (select count(*) from public.payment_attempts as a where a.order_id = v_order_id) >= 10 then
    raise exception 'demasiados intentos de pago' using errcode = 'PT429';
  end if;

  -- Referencia nueva en cada intento. Termina en letra porque Bold firma referencia y monto
  -- pegados: «...-12» + «34000» no debe confundirse con «...-123» + «4000».
  v_reference := p_code || '-' || (
    select string_agg(
      substr('abcdefghijklmnopqrstuvwxyz0123456789', get_byte(r.bytes, n) % 36 + 1, 1),
      '' order by n
    )
    from (select decode(md5(gen_random_uuid()::text), 'hex') as bytes) as r,
      generate_series(0, 7) as n
  ) || '-p';

  -- La hora real y no la del inicio de la transacción: con el pedido bloqueado, el último
  -- intento en crearse es siempre el más nuevo (record_bold_event lo necesita).
  insert into public.payment_attempts (reference, order_id, amount, created_at)
  values (v_reference, v_order_id, v_amount, clock_timestamp());

  -- Sin esto, la página de gracias vería el rechazo anterior mientras llega el aviso nuevo.
  if v_status = 'rechazado' then
    update public.orders as o set payment_status = 'pendiente' where o.id = v_order_id;
  end if;

  return query select v_reference, v_amount::integer;
end;
$$;
revoke execute on function public.start_bold_payment(text, text)
  from public, anon, authenticated;
grant execute on function public.start_bold_payment(text, text) to service_role;

-- La llama solo la Edge Function bold-webhook, después de revisar la firma de Bold.
-- Las mismas reglas del plugin oficial de Bold. Devuelve qué hizo con el aviso: pagado,
-- confirmado, rechazado, anulado, registrado, ya_pagado, monto_distinto, rechazo_viejo,
-- rechazo_tardio, ignorado o duplicado. Los avisos pueden llegar tarde y en otro orden.
create function public.record_bold_event(
  p_event_key text,
  p_type text,
  p_reference text,
  p_payment_id text,
  p_amount numeric,
  p_currency text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id bigint;
  v_expected integer;
  v_status text;
  v_paid_with text;
  v_outcome text;
begin
  if p_event_key is null or char_length(p_event_key) not between 1 and 200
     or p_type is null or char_length(p_type) not between 1 and 60
     or char_length(p_reference) > 200
     or char_length(p_payment_id) > 200
     or char_length(p_currency) > 10 then
    raise exception 'aviso invalido' using errcode = '22023';
  end if;

  -- Bold reintenta y repite avisos: cuenta el primero y los demás no cambian nada.
  insert into public.payment_events (event_key, reference, type, payment_id, amount, currency)
  values (p_event_key, p_reference, p_type, p_payment_id, p_amount, p_currency)
  on conflict (event_key) do nothing;
  if not found then
    return 'duplicado';
  end if;

  select a.order_id, a.amount into v_order_id, v_expected
  from public.payment_attempts as a
  where a.reference = p_reference;

  if not found then
    -- Ventas del datáfono, del QR o de links llegan al mismo webhook: no son de la web.
    v_outcome := 'ignorado';
  else
    select o.payment_status, o.bold_payment_id into v_status, v_paid_with
    from public.orders as o
    where o.id = v_order_id
    for update;

    if p_type = 'SALE_APPROVED' then
      if v_status = 'pagado' then
        if p_payment_id is not null and p_payment_id = v_paid_with then
          -- El mismo pago, ya contado.
          v_outcome := 'duplicado';
        elsif exists (
          select 1 from public.payment_events as e
          where e.payment_id = p_payment_id and e.type = 'VOID_APPROVED'
        ) then
          -- Una venta que ya estaba anulada: no hay nada que devolver.
          v_outcome := 'registrado';
        elsif v_paid_with is null and p_payment_id is not null then
          -- El pedido se marcó pagado a mano: se guarda el número de este pago.
          update public.orders as o set bold_payment_id = p_payment_id where o.id = v_order_id;
          v_outcome := 'confirmado';
        else
          -- Otro pago aprobado para un pedido ya pagado: es un cobro doble.
          v_outcome := 'ya_pagado';
        end if;
      elsif p_amount is distinct from v_expected or p_currency is distinct from 'COP' then
        v_outcome := 'monto_distinto';
      elsif exists (
        select 1 from public.payment_events as e
        where e.payment_id = p_payment_id and e.type = 'VOID_APPROVED'
      ) then
        -- La anulación de este pago llegó antes que su venta: el pedido queda anulado.
        update public.orders as o
        set payment_status = 'anulado', paid_at = now(), bold_payment_id = p_payment_id
        where o.id = v_order_id;
        v_outcome := 'anulado';
      else
        update public.orders as o
        set payment_status = 'pagado', paid_at = now(), bold_payment_id = p_payment_id
        where o.id = v_order_id;
        v_outcome := 'pagado';
      end if;
    elsif p_type = 'SALE_REJECTED' then
      if v_status = 'pagado' then
        -- Un rechazo que llega después del pago: no hubo cobro doble.
        v_outcome := 'rechazo_tardio';
      elsif v_status not in ('pendiente', 'rechazado') then
        v_outcome := 'ignorado';
      elsif p_reference = (
        select a.reference from public.payment_attempts as a
        where a.order_id = v_order_id
        order by a.created_at desc, a.reference desc
        limit 1
      ) then
        update public.orders as o set payment_status = 'rechazado' where o.id = v_order_id;
        v_outcome := 'rechazado';
      else
        -- Es de un intento anterior: el pedido sigue con el intento más nuevo.
        v_outcome := 'rechazo_viejo';
      end if;
    elsif p_type = 'VOID_APPROVED' then
      if p_payment_id is not null and v_paid_with = p_payment_id then
        update public.orders as o set payment_status = 'anulado' where o.id = v_order_id;
        v_outcome := 'anulado';
      else
        v_outcome := 'ignorado';
      end if;
    elsif p_type = 'VOID_REJECTED' then
      v_outcome := 'registrado';
    else
      v_outcome := 'ignorado';
    end if;
  end if;

  update public.payment_events as e set outcome = v_outcome where e.event_key = p_event_key;
  return v_outcome;
end;
$$;
revoke execute on function
  public.record_bold_event(text, text, text, text, numeric, text)
  from public, anon, authenticated;
grant execute on function
  public.record_bold_event(text, text, text, text, numeric, text)
  to service_role;

-- La página de gracias pregunta cómo va el pago de un intento. Solo devuelve el estado.
create function public.payment_status(p_reference text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_reference is null or p_reference !~ '^[A-Za-z0-9_-]{1,60}$' then
    raise exception 'referencia invalida' using errcode = '22023';
  end if;
  return (
    select o.payment_status
    from public.payment_attempts as a
    join public.orders as o on o.id = a.order_id
    where a.reference = p_reference
  );
end;
$$;
revoke execute on function public.payment_status(text)
  from public, anon, authenticated, service_role;
grant execute on function public.payment_status(text) to anon, authenticated;

-- Que la API vea ya las funciones nuevas.
notify pgrst, 'reload schema';
