const base = import.meta.env.BASE_URL.replace(/\/*$/, '/');

/**
 * Enlace interno con la base del sitio. Nunca escribas rutas absolutas a mano.
 * `url('producto/combo')` → `/repo/producto/combo/`; `url('#tienda')` → `/repo/#tienda`
 */
export function url(path = ''): string {
  const [, route = '', suffix = ''] = /^\/?([^?#]*)(.*)$/.exec(path) ?? [];
  const isFile = /\.[a-z0-9]+$/i.test(route);
  const clean = route === '' || isFile || route.endsWith('/') ? route : `${route}/`;
  return `${base}${clean}${suffix}`;
}

/** Dirección completa, para canonical, Open Graph y datos estructurados. */
export const absoluteUrl = (path = ''): string => new URL(url(path), import.meta.env.SITE).href;
