-- Generada por scripts/sync-products.mjs desde src/data/products.ts y src/data/shipping.ts.
-- No se edita a mano.
insert into public.products (sku, name, size, price) values
  ('combo', 'Combo casa + contigo', '300 g + 50 g', 46000),
  ('familiar-300', 'Pack familiar', '300 g', 38000),
  ('mini-50', 'Baby pack', '50 g', 9500),
  ('pack-7', 'Pack 7 días', '7 × 50 g', 59800),
  ('scoop', 'Scoop medidor', '2 scoops = 30 g', 4000)
on conflict (sku) do update set
  name = excluded.name,
  size = excluded.size,
  price = excluded.price,
  active = true,
  updated_at = now();

update public.products set active = false, updated_at = now()
where active and sku not in ('combo', 'familiar-300', 'mini-50', 'pack-7', 'scoop');

-- Envíos. Sin precio: se cotiza por WhatsApp y no se puede pagar en línea.
insert into public.shipping_zones (zone, label, price, days) values
  ('bogota', 'Bogotá', 10000, '1 a 2 días hábiles'),
  ('principal', 'Ciudades principales', 18000, '2 a 3 días hábiles'),
  ('otra', 'Otro municipio', null, null)
on conflict (zone) do update set
  label = excluded.label,
  price = excluded.price,
  days = excluded.days,
  active = true;

update public.shipping_zones set active = false
where active and zone not in ('bogota', 'principal', 'otra');
