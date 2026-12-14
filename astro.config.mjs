import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import { loadEnv } from 'vite';

const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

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
    sitemap({ filter: (page) => !/\/(checkout|gracias|legal\/\w+)\/$/.test(page) }),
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
