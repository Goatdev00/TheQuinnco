/** Pesos de `dist/`: falla si algo se pasa de lo acordado. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = resolve('dist');
const KB = 1024;
const MB = KB * KB;
const files = readdirSync(root, { recursive: true })
  .map((file) => join(root, String(file)))
  .filter((file) => statSync(file).isFile());
const size = (file) => statSync(file).size;
const zip = (file) => gzipSync(readFileSync(file)).length;

const problems = [];
const row = (name, value, limit, unit = KB, label = 'KB') => {
  const ok = value <= limit;
  console.log(
    `${ok ? 'ok ' : 'MAL'}  ${name.padEnd(44)} ${(value / unit).toFixed(1).padStart(7)} de ${(limit / unit).toFixed(0)} ${label}`,
  );
  if (!ok) problems.push(name);
};

const heaviest = files.toSorted((a, b) => size(b) - size(a))[0];
row(
  'dist/ completo',
  files.reduce((sum, f) => sum + size(f), 0),
  80 * MB,
  MB,
  'MB',
);
row(`Archivo más pesado (${basename(heaviest)})`, size(heaviest), 10 * MB, MB, 'MB');
for (const file of files.filter((f) => f.endsWith('.mp4')))
  row(`Video ${basename(file)}`, size(file), (file.includes('loop') ? 2.5 : 8) * MB, MB, 'MB');

/** JavaScript que la portada pide sin que nadie toque nada, salvo la física. */
const html = readFileSync(join(root, 'index.html'), 'utf8');
const bundle = readdirSync(join(root, '_astro'));
const inlineJs = [...html.matchAll(/<script(?![^>]*ld\+json)[^>]*>([\s\S]+?)<\/script>/g)]
  .map((m) => m[1])
  .join('\n');
const entry = new Set(
  [...html.matchAll(/(?:src|href|component-url|renderer-url)="([^"]+\.js)"/g)].map((m) =>
    basename(m[1]),
  ),
);
const LAZY = /^(scoop|crunch|media)\./;
const visit = (name) => {
  const file = join(root, '_astro', name);
  if (!existsSync(file)) return;
  for (const [, next] of readFileSync(file, 'utf8').matchAll(
    /["'`](?:\.\/|_astro\/|[^"'`]*\/_astro\/)?([\w.-]+\.js)["'`]/g,
  ))
    if (bundle.includes(next) && !entry.has(next) && !LAZY.test(next)) {
      entry.add(next);
      visit(next);
    }
};
for (const [, next] of inlineJs.matchAll(/([\w.-]+\.js)["'`]/g))
  if (bundle.includes(next)) entry.add(next);
for (const name of [...entry]) visit(name);
const js = [...entry].filter((name) => bundle.includes(name));
const weight = js.reduce((sum, name) => sum + zip(join(root, '_astro', name)), 0);
row('JavaScript de la portada, gzip', weight + gzipSync(inlineJs).length, 130 * KB);
console.log(
  `     ${js.map((n) => `${n.split('.')[0]} ${(zip(join(root, '_astro', n)) / KB).toFixed(1)}`).join(', ')}`,
);
for (const name of bundle.filter((n) => LAZY.test(n) && n.endsWith('.js')))
  console.log(
    `     diferido: ${name.split('.')[0]} ${(zip(join(root, '_astro', name)) / KB).toFixed(1)} KB`,
  );
row('HTML de la portada con su CSS, gzip', gzipSync(html).length, 60 * KB);

/** La imagen grande del primer pantallazo, en el corte más ancho de teléfono. */
const lcp =
  /<source[^>]+srcset="([^"]+)"[^>]*type="image\/avif"|<source[^>]+type="image\/avif"[^>]*srcset="([^"]+)"/.exec(
    html.slice(html.indexOf('data-hero')),
  );
const largest = (lcp?.[1] ?? lcp?.[2] ?? '')
  .split(/,\s+/)
  .map((part) => join(root, '_astro', basename(part.trim().split(/\s+/)[0] ?? '')))
  .filter((file) => existsSync(file) && dirname(file) !== file);
if (largest.length) row('Imagen principal, corte mayor', Math.max(...largest.map(size)), 180 * KB);
else problems.push('No encontré la imagen principal');

if (problems.length) {
  console.error(`\nFuera de presupuesto: ${problems.join(', ')}`);
  process.exit(1);
}
