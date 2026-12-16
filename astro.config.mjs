import { Buffer } from 'node:buffer';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import { loadEnv } from 'vite';

const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

/** Rol de cada JWT que aparezca en el valor, aunque venga entre comillas o con algo delante. */
function jwtRoles(value) {
  return [...value.matchAll(/[\w-]+\.([\w-]+)\.[\w-]+/g)].flatMap(([, payload]) => {
    try {
      const role = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))?.role;
      return typeof role === 'string' ? [role] : [];
    } catch {
      return [];
    }
  });
}

/**
 * ¿Sirve como clave del sitio? Solo vacía, una publishable o un JWT heredado con rol `anon`.
 * `secreta`: hay una `sb_secret_…` o un JWT `service_role` en cualquier parte del valor.
 */
function keyProblem(value) {
  const key = value.trim();
  if (/sb_secret_/i.test(key) || jwtRoles(key).includes('service_role')) return 'secreta';
  if (!key || /^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return null;
  const anon = /^[\w-]+\.[\w-]+\.[\w-]+$/.test(key) && jwtRoles(key).join() === 'anon';
  return anon ? null : 'otra';
}

// La clave del sitio termina en el JavaScript público. Con la secreta, cualquiera leería todos
// los pedidos: el build se detiene con cualquier valor que no sea una clave publishable. El
// mensaje no muestra la clave.
const problem = keyProblem(env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '');
if (problem === 'secreta') {
  throw new Error(
    'PUBLIC_SUPABASE_PUBLISHABLE_KEY tiene la clave secreta de Supabase. Con ella cualquiera ' +
      'leería todos los pedidos, así que no puede ir en la web. Si la pusiste en GitHub, quedó ' +
      'a la vista en sus registros: cámbiala en Supabase. Luego pon la clave publishable ' +
      '(sb_publishable_…) y publica de nuevo: docs/04-supabase-y-bold.md, «Si algo no funciona».',
  );
}
if (problem) {
  throw new Error(
    'PUBLIC_SUPABASE_PUBLISHABLE_KEY no es una clave publishable de Supabase. Debe ser solo la ' +
      'clave, que empieza por sb_publishable_, sin comillas ni nada más. Cópiala de nuevo y ' +
      'publica otra vez: docs/04-supabase-y-bold.md, paso 10.',
  );
}

/** `repo`, `/repo` y `/repo/` quedan igual: `/repo`. Vacío es la raíz. */
const base = `/${(env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, '')}`;

export default defineConfig({
  site: env.SITE_URL || 'http://localhost:4321',
  base,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'always' },
  prefetch: { defaultStrategy: 'hover' },
  integrations: [
    preact(),
    sitemap({ filter: (page) => !/\/(admin|checkout|gracias|legal\/\w+)\/$/.test(page) }),
  ],
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Anybody',
      cssVariable: '--fuente-titular',
      fallbacks: ['Arial Black', 'sans-serif'],
      options: {
        variants: [
          {
            src: ['./src/assets/fonts/anybody.woff2'],
            weight: '100 900',
            stretch: '50% 150%',
            style: 'normal',
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Figtree',
      cssVariable: '--fuente-texto',
      fallbacks: ['Arial', 'sans-serif'],
      options: {
        variants: [
          { src: ['./src/assets/fonts/figtree.woff2'], weight: '300 900', style: 'normal' },
        ],
      },
    },
  ],
  vite: {
    // El navegador interno de Instagram en iOS usa el WebKit del sistema.
    build: { cssTarget: ['chrome109', 'safari16', 'firefox115'] },
  },
});
