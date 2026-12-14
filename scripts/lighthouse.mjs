/**
 * Lighthouse en modo teléfono sobre `dist/`. Guarda los informes en `.lighthouse/`.
 * Uso: node scripts/lighthouse.mjs [ruta ...]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { basePath, serve } from './serve.mjs';

const goals = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 95 };
const paths = process.argv.slice(2);
if (!paths.length) paths.push('', 'producto/combo/', 'producto/familiar-300/', 'checkout/');

mkdirSync('.lighthouse', { recursive: true });
const { server, origin } = await serve();
const chrome = await launch({ chromeFlags: ['--headless=new'] });
let failed = false;

for (const path of paths) {
  const run = await lighthouse(`${origin}${basePath}${path}`, {
    port: chrome.port,
    output: ['html', 'json'],
    logLevel: 'error',
  });
  if (!run) throw new Error(`Lighthouse no respondió en ${path}`);
  const name = path.replaceAll('/', '-') || 'inicio';
  writeFileSync(`.lighthouse/${name}.html`, run.report[0] ?? '');
  writeFileSync(`.lighthouse/${name}.json`, run.report[1] ?? '');
  const { categories, audits } = run.lhr;
  const scores = Object.entries(goals).map(([key, goal]) => {
    const score = Math.round((categories[key]?.score ?? 0) * 100);
    // Checkout y gracias llevan noindex a propósito: ahí el SEO no cuenta.
    if (score < goal && !(key === 'seo' && /^(checkout|gracias)/.test(path))) failed = true;
    return `${key} ${score}`;
  });
  const metric = (id) => audits[id]?.displayValue ?? '–';
  console.log(
    `/${path}\n  ${scores.join('  ')}\n  LCP ${metric('largest-contentful-paint')}  CLS ${metric('cumulative-layout-shift')}  TBT ${metric('total-blocking-time')}  peso ${metric('total-byte-weight')}`,
  );
}
try {
  chrome.kill();
} catch {
  // En Windows a veces no puede borrar su carpeta temporal. No afecta el resultado.
}
server.close();
process.exit(failed ? 1 : 0);
