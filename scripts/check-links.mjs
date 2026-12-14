/**
 * Recorre `dist/` como lo sirve GitHub Pages, bajo BASE_PATH, y falla si algún
 * enlace, imagen, fuente, video o ancla interna no existe.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { basePath, serve } from './serve.mjs';

const root = resolve('dist');
const files = readdirSync(root, { recursive: true })
  .map(String)
  .filter((file) => /\.(html|css|xml|txt)$/.test(file));

const { server, origin } = await serve(0, root);
const site = new URL(
  /<link rel="canonical" href="([^"]+)"/.exec(
    readFileSync(join(root, 'index.html'), 'utf8'),
  )?.[1] ?? origin,
);

/** Las anclas que existen en cada página. */
const anchors = new Map();
const refs = new Map();
const add = (ref, from) => {
  if (!refs.has(ref)) refs.set(ref, new Set());
  refs.get(ref).add(from);
};

for (const file of files) {
  const text = readFileSync(join(root, file), 'utf8');
  const path = relative(root, join(root, file))
    .split(sep)
    .join('/')
    .replace(/index\.html$/, '');
  const here = `${origin}${basePath}${path}`;
  if (file.endsWith('.html')) {
    anchors.set(here, new Set([...text.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
    for (const [, value] of text.matchAll(/\s(?:href|src|poster|data-src|data-vuela)="([^"]+)"/g))
      add(value, here);
    for (const [, value] of text.matchAll(/\s(?:srcset|imagesrcset)="([^"]+)"/g))
      for (const part of value.split(/,\s+/)) add(part.trim().split(/\s+/)[0], here);
    for (const [, value] of text.matchAll(/(?:og:image|og:url)" content="([^"]+)"/g))
      add(value, here);
  }
  for (const [, value] of text.matchAll(/url\(["']?([^"')]+)["']?\)/g)) add(value, here);
  for (const [, value] of text.matchAll(/<loc>([^<]+)<\/loc>/g)) add(value, here);
}

const broken = [];
const seen = new Map();
let external = 0;
for (const [ref, from] of refs) {
  if (/^(data:|mailto:|tel:|#$)/.test(ref)) continue;
  for (const page of from) {
    const target = new URL(ref.replaceAll('&amp;', '&'), page);
    // Canonical, Open Graph y sitemap usan el dominio público: se prueban aquí mismo.
    if (target.origin === site.origin) target.host = new URL(origin).host;
    if (target.host === new URL(origin).host) target.protocol = 'http:';
    if (target.origin !== origin) {
      external++;
      continue;
    }
    const { hash } = target;
    target.hash = '';
    if (!seen.has(target.href))
      seen.set(target.href, (await fetch(target, { method: 'HEAD' })).status);
    const status = seen.get(target.href);
    const is404 = page.endsWith('/404.html') || target.pathname.endsWith('/404.html');
    if (status !== 200 && !is404) broken.push(`${status}  ${ref}  en ${page}`);
    else if (hash && !anchors.get(target.href)?.has(decodeURIComponent(hash.slice(1))))
      broken.push(`ancla  ${ref}  en ${page}`);
  }
}
server.close();

if (broken.length) {
  console.error(`Enlaces rotos: ${broken.length}\n${broken.join('\n')}`);
  process.exit(1);
}
console.log(
  `Enlaces: ${seen.size} internos bien bajo ${basePath}, ${external} externos sin probar.`,
);
