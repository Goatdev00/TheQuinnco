import type { APIRoute } from 'astro';
import { absoluteUrl, url } from '@/lib/url';

/**
 * Solo cuenta en la raíz del dominio. Bajo `usuario.github.io/repo/` los
 * buscadores no lo leen, y por eso checkout y gracias llevan además `noindex`.
 */
export const GET: APIRoute = () =>
  new Response(
    [
      'User-agent: *',
      `Allow: ${url()}`,
      '',
      `Sitemap: ${absoluteUrl('sitemap-index.xml')}`,
      '',
    ].join('\n'),
    { headers: { 'content-type': 'text/plain; charset=utf-8' } },
  );
