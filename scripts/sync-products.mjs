/**
 * Lleva src/data/products.ts a la tabla `products` con una migración nueva.
 *   node scripts/sync-products.mjs          crea la migración si algo cambió
 *   node scripts/sync-products.mjs --check  falla si la base quedó atrás del catálogo
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { products } from '../src/data/products.ts';

const dir = 'supabase/migrations';
const text = (value) => `'${value.replaceAll("'", "''")}'`;

const rows = products.map(
  ({ sku, name, size, price }) =>
    `  (${text(sku)}, ${text(name)}, ${text(size)}, ${price ?? 'null'})`,
);
const sql = `-- Generada por scripts/sync-products.mjs desde src/data/products.ts. No se edita a mano.
insert into public.products (sku, name, size, price) values
${rows.join(',\n')}
on conflict (sku) do update set
  name = excluded.name,
  size = excluded.size,
  price = excluded.price,
  active = true,
  updated_at = now();

update public.products set active = false, updated_at = now()
where active and sku not in (${products.map((p) => text(p.sku)).join(', ')});
`;

const last = readdirSync(dir)
  .filter((file) => file.endsWith('_productos.sql'))
  .sort()
  .at(-1);
const same = last && readFileSync(join(dir, last), 'utf8').replaceAll('\r\n', '\n') === sql;

if (same) {
  console.log(`Productos al día: ${last}`);
} else if (process.argv.includes('--check')) {
  console.error('Los productos cambiaron. Corre: npm run sync:products');
  process.exit(1);
} else {
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const file = `${stamp}_productos.sql`;
  writeFileSync(join(dir, file), sql);
  console.log(`Migración creada: ${join(dir, file)}`);
}
