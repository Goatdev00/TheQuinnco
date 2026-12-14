import { defineConfig } from '@playwright/test';

const base = `/${(process.env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
const ci = Boolean(process.env.CI);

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
      testIgnore: 'registro.spec.ts',
      use: {
        baseURL: `http://localhost:4331${base}`,
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'escritorio',
      testIgnore: 'registro.spec.ts',
      use: { baseURL: `http://localhost:4331${base}`, viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'registro',
      testMatch: 'registro.spec.ts',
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
