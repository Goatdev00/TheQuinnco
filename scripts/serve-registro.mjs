/** Construye el sitio con un Supabase de mentira en `dist-registro/` y lo sirve para las pruebas. */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { serve } from './serve.mjs';

execFileSync(
  process.execPath,
  ['node_modules/astro/bin/astro.mjs', 'build', '--outDir', 'dist-registro'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      PUBLIC_SUPABASE_URL: 'https://prueba.supabase.test',
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_prueba',
    },
  },
);
await serve(Number(process.argv[2]) || 4332, resolve('dist-registro'));
