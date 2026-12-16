/**
 * Acceso a Supabase con fetch y la clave publishable, sin la librería oficial.
 * Sin las dos variables públicas el sitio no hace ninguna llamada y sigue vendiendo
 * por WhatsApp. En el navegador solo puede ir la clave publishable.
 */
export const supabaseUrl = (import.meta.env.PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
export const publishableKey = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

export const hasBackend = Boolean(supabaseUrl && publishableKey);

export interface Reply<T> {
  ok: boolean;
  status: number;
  data: T | null;
}

interface CallOptions {
  /** Token de la sesión del admin. Sin él, la llamada va como `anon`. */
  token?: string;
  /** Milisegundos antes de rendirse. */
  timeout?: number;
  method?: string;
  headers?: Record<string, string>;
  /** Para que el registro termine aunque la página se vaya a WhatsApp. */
  keepalive?: boolean;
}

/** `apikey` siempre; `Authorization` solo con el token de una sesión, nunca con la clave. */
export function authHeaders(token?: string): Record<string, string> {
  return { apikey: publishableKey, ...(token && { authorization: `Bearer ${token}` }) };
}

/** Llama una ruta de Supabase y lee la respuesta. Nunca lanza: si algo falla, `ok` es falso. */
export async function request<T>(
  path: string,
  body?: unknown,
  { token, timeout = 8000, method, headers, keepalive }: CallOptions = {},
): Promise<Reply<T>> {
  if (!hasBackend) return { ok: false, status: 0, data: null };
  try {
    const response = await fetch(`${supabaseUrl}${path}`, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: {
        ...authHeaders(token),
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...headers,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeout),
      ...(keepalive && { keepalive }),
    });
    const text = await response.text();
    let data: T | null = null;
    try {
      data = text ? (JSON.parse(text) as T) : null;
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

/** Una función de la base (`/rest/v1/rpc/<nombre>`). */
export const rpc = <T>(name: string, body: unknown = {}, options?: CallOptions) =>
  request<T>(`/rest/v1/rpc/${name}`, body, options);

/** Una Edge Function (`/functions/v1/<nombre>`). */
export const edge = <T>(name: string, body: unknown, options?: CallOptions) =>
  request<T>(`/functions/v1/${name}`, body, options);

/** Dirección pública de un archivo en un bucket público. */
export const publicFile = (bucket: string, path: string): string =>
  `${supabaseUrl}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
