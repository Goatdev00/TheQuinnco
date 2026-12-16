import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { loadEnv } from 'vite';

const base = `/${(process.env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
const ci = Boolean(process.env.CI);
/** Pruebas que necesitan el sitio construido con un Supabase de mentira (puerto 4332). */
const CON_SUPABASE = /(registro|admin|pagos|eventos)\.spec\.ts$/;

/** Encienden la base y el pago en el build. `telefono` y `escritorio` prueban dist/ sin ellas. */
const BACKEND = ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'PUBLIC_PAGOS_BOLD'];

/**
 * Por qué no se puede probar dist/ sin base, o null si se puede. Lee las variables como
 * `astro build` (el .env y el entorno) y busca la dirección de Supabase en el JavaScript de
 * dist/. Con la base real, las pruebas de compra crearían pedidos de prueba en ella.
 */
function backendProblem(root: string): string | null {
  const env = loadEnv('production', root, '');
  const set = BACKEND.filter((name) => env[name]?.trim());
  const assets = join(root, 'dist', '_astro');
  let built = false;
  try {
    built = readdirSync(assets, { encoding: 'utf8', recursive: true })
      .filter((file) => file.endsWith('.js'))
      .some((file) => readFileSync(join(assets, file), 'utf8').includes('.supabase.co'));
  } catch {
    // Sin dist/ todavía: el servidor de pruebas avisa.
  }
  if (!set.length && !built) return null;
  return [
    'Las pruebas esperan el sitio sin base de datos ni pago en línea. Con la base real ' +
      'crearían pedidos de prueba en ella. Este freno detiene todas las pruebas, también ' +
      'las de --project=registro.',
    set.length ? `Con valor en el .env o en el entorno: ${set.join(', ')}.` : '',
    built ? 'dist/ se construyó con Supabase.' : '',
    `Qué hacer: comenta en el .env las líneas ${BACKEND.join(', ')}, corre npm run build ` +
      'y vuelve a correr las pruebas.',
  ]
    .filter(Boolean)
    .join(' ');
}

// Va en la configuración y no en un proyecto de preparación: ese se salta con --no-deps o
// eligiendo proyectos en la interfaz de Playwright o en VS Code. Por eso detiene también a
// registro, que no usa dist/.
const problem = backendProblem(fileURLToPath(new URL('.', import.meta.url)));
if (problem) throw new Error(problem);

/**
 * Prueba el sitio ya construido, servido bajo BASE_PATH como en GitHub Pages.
 * El segundo servidor construye una copia con un Supabase de mentira.
 */
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { ...(ci ? {} : { channel: 'chrome' }), locale: 'es-CO', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'telefono',
      testIgnore: CON_SUPABASE,
      use: {
        baseURL: `http://localhost:4331${base}`,
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'escritorio',
      testIgnore: CON_SUPABASE,
      use: { baseURL: `http://localhost:4331${base}`, viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'registro',
      testMatch: CON_SUPABASE,
      use: { baseURL: `http://localhost:4332${base}`, viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: [
    { command: 'node scripts/serve.mjs 4331', url: `http://localhost:4331${base}` },
    {
      command: 'node scripts/serve-registro.mjs 4332',
      url: `http://localhost:4332${base}`,
      timeout: 600_000,
    },
  ],
});
