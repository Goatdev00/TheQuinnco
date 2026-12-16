/**
 * Lo que comparten las Edge Functions de Bold, sin imports: solo WebCrypto, TextEncoder y btoa.
 * Así corre igual en Supabase (Deno) y en las pruebas (Node, tests/bold.spec.ts).
 */

const encoder = new TextEncoder();

/** Referencia de Bold: letras, números, `_` y `-`, hasta 60. */
export const REFERENCE = /^[A-Za-z0-9_-]{1,60}$/;
/** Código del pedido, igual al de la base: sin 0/O ni 1/I/L. */
export const ORDER_CODE = /^TQC-[2-9A-HJKMNP-Z]{6}$/;
/** Celular colombiano sin indicativo. */
export const PHONE = /^3\d{9}$/;
const SIGNATURE = /^[0-9a-f]{64}$/;

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : null;

// ─── Firmas ──────────────────────────────────────────────────────────────────────────────

/**
 * Firma de integridad del pago: SHA-256 en hexadecimal de referencia + monto + moneda + llave
 * secreta, pegados y en ese orden. El monto va como lo recibe Bold: pesos enteros, sin puntos.
 */
export async function integritySignature(
  reference: string,
  amount: string | number,
  currency: string,
  secret: string,
): Promise<string> {
  const data = encoder.encode(`${reference}${amount}${currency}${secret}`);
  return toHex(await crypto.subtle.digest('SHA-256', data));
}

/** Base64 de los bytes tal como llegaron, por trozos para no llenar la pila con cuerpos grandes. */
export function toBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let start = 0; start < bytes.length; start += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK));
  }
  return btoa(binary);
}

/**
 * Firma de un aviso del webhook: HMAC-SHA256 con la llave secreta sobre el Base64 del cuerpo
 * crudo, en hexadecimal. Los avisos de prueba se firman con llave vacía; WebCrypto no acepta
 * llaves de largo cero, pero 64 bytes en cero dan el mismo resultado (el HMAC rellena con ceros).
 */
export async function webhookSignature(bytes: Uint8Array, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    secret ? encoder.encode(secret) : new Uint8Array(64),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(toBase64(bytes))));
}

/** Compara dos firmas sin cortar en la primera diferencia: el tiempo no revela cuánto acertó. */
export function equalHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * ¿El aviso viene de Bold? Compara el encabezado `x-bold-signature` con la firma esperada.
 * `allowTestKey` acepta además la llave vacía de pruebas: nunca en producción, porque con ella
 * cualquiera puede firmar un aviso.
 */
export async function verifyWebhook(
  bytes: Uint8Array,
  header: string | null | undefined,
  secret: string,
  { allowTestKey = false }: { allowTestKey?: boolean } = {},
): Promise<boolean> {
  const received = (header ?? '').trim().toLowerCase();
  if (!SIGNATURE.test(received)) return false;
  if (secret && equalHex(await webhookSignature(bytes, secret), received)) return true;
  return allowTestKey && equalHex(await webhookSignature(bytes, ''), received);
}

/** Días que puede durar el modo de pruebas, contando el primero y el último. */
export const TEST_DAYS = 7;

const DAY = 86_400_000;

/** Fecha de hoy en Colombia, `AAAA-MM-DD`. Colombia no cambia de hora: siempre UTC−5. */
export const bogotaDate = (now: Date): string =>
  new Date(now.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);

/** `AAAA-MM-DD` en milisegundos, a medianoche UTC. Nulo si no es una fecha que exista. */
function dayTime(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  // Descarta fechas que no existen, como el 31 de febrero.
  return Number.isNaN(time) || !new Date(time).toISOString().startsWith(value) ? null : time;
}

/**
 * Cómo está hoy el modo de pruebas. `apagado`: sin valor. `abierto`: hoy cae en el tramo.
 * `antes`: el tramo empieza el día `start`. `vencido`: el tramo ya pasó. `invalido`: mal
 * escrito, al revés o de más de `TEST_DAYS` días; no vale nunca.
 */
export type TestMode =
  { state: 'apagado' | 'abierto' | 'vencido' | 'invalido' } | { state: 'antes'; start: string };

/**
 * Lee `BOLD_MODO_PRUEBAS`: un tramo `AAAA-MM-DD..AAAA-MM-DD` con los dos días incluidos, o un
 * solo día `AAAA-MM-DD`. Fechas de Colombia. El valor fija cuándo abre y cuándo cierra, y el
 * tramo dura como mucho `TEST_DAYS` días: nada se abre solo ni queda abierto por olvido.
 */
export function testMode(value: string | null | undefined, now: Date = new Date()): TestMode {
  const raw = (value ?? '').trim();
  if (!raw) return { state: 'apagado' };
  const parts = raw.split('..').map((part) => part.trim());
  const [start = '', end = start] = parts;
  const first = dayTime(start);
  const last = dayTime(end);
  if (parts.length > 2 || first === null || last === null) return { state: 'invalido' };
  const span = (last - first) / DAY;
  if (span < 0 || span > TEST_DAYS - 1) return { state: 'invalido' };
  const today = Date.parse(`${bogotaDate(now)}T00:00:00Z`);
  if (today < first) return { state: 'antes', start };
  if (today > last) return { state: 'vencido' };
  return { state: 'abierto' };
}

/** ¿Se acepta hoy la firma de prueba? Solo con el modo de pruebas abierto. */
export const testModeOpen = (value: string | null | undefined, now: Date = new Date()): boolean =>
  testMode(value, now).state === 'abierto';

/** La línea para los Logs cuando `BOLD_MODO_PRUEBAS` tiene valor pero no vale hoy. */
export function testModeWarning(mode: TestMode): string | null {
  if (mode.state === 'invalido') {
    return `BOLD_MODO_PRUEBAS está mal escrito o es de más de ${TEST_DAYS} días: nunca vale; corrígelo o bórralo`;
  }
  if (mode.state === 'antes') return `BOLD_MODO_PRUEBAS todavía no empieza (abre el ${mode.start})`;
  if (mode.state === 'vencido') return 'BOLD_MODO_PRUEBAS ya terminó: bórralo';
  return null;
}

// ─── Avisos ──────────────────────────────────────────────────────────────────────────────

export interface BoldEvent {
  /** Para no procesar dos veces el mismo aviso: `payment_id:tipo`, o el id del aviso. */
  eventKey: string;
  /** SALE_APPROVED, SALE_REJECTED, VOID_APPROVED o VOID_REJECTED. */
  type: string;
  /** La referencia que mandó la web. Nula en ventas del datáfono o del QR. */
  reference: string | null;
  paymentId: string | null;
  /** Total cobrado, con impuestos y propina. */
  amount: number | null;
  currency: string | null;
}

/** Saca de un aviso de Bold lo que necesita la base. Nulo si no parece un aviso. */
export function readBoldEvent(json: unknown): BoldEvent | null {
  if (!isRecord(json)) return null;
  const type = text(json['type']);
  if (!type) return null;
  const data = isRecord(json['data']) ? json['data'] : {};
  const metadata = isRecord(data['metadata']) ? data['metadata'] : {};
  const amount = isRecord(data['amount']) ? data['amount'] : {};
  const paymentId = text(data['payment_id']);
  const eventKey = paymentId ? `${paymentId}:${type}` : text(json['id']);
  if (!eventKey) return null;
  const total = amount['total'];
  return {
    eventKey,
    type,
    reference: text(metadata['reference']),
    paymentId,
    amount: typeof total === 'number' && Number.isFinite(total) ? total : null,
    currency: text(amount['currency']),
  };
}

// ─── Edge Functions ──────────────────────────────────────────────────────────────────────

export const DEFAULT_ORIGIN = 'https://thequinnco.co';

/** Orígenes que pueden pedir un pago, separados por coma. Sin valor: el dominio de la tienda. */
export function allowedOrigins(value: string | undefined): string[] {
  const list = (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length ? list : [DEFAULT_ORIGIN];
}

/** Encabezados CORS para un origen permitido. Nulo si el origen no está en la lista. */
export function corsHeaders(
  origin: string | null,
  allowed: readonly string[],
): Record<string, string> | null {
  if (!origin || !allowed.includes(origin)) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'apikey, content-type, authorization, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-max-age': '7200',
    vary: 'Origin',
  };
}

/** Lo único que manda el navegador: código y celular del pedido. Nunca precios. */
export function readCheckoutRequest(json: unknown): { code: string; phone: string } | null {
  if (!isRecord(json)) return null;
  const code = json['code'];
  const phone = json['phone'];
  return typeof code === 'string' &&
    ORDER_CODE.test(code) &&
    typeof phone === 'string' &&
    PHONE.test(phone)
    ? { code, phone }
    : null;
}

/**
 * Encabezados para llamar la base con permisos de servidor (rol `service_role`). Primero la
 * clave secreta nueva (`sb_secret_…`, solo en `apikey`): la que se llama `default` o, si no
 * existe, la primera `sb_secret_…` de la lista. Al cambiar la clave en Supabase, la nueva
 * lleva otro nombre y la vieja se borra. Sin ninguna, la heredada, que es un JWT y va también
 * en `Authorization`.
 */
export function serviceHeaders(
  env: (name: string) => string | undefined,
): Record<string, string> | null {
  try {
    const keys: unknown = JSON.parse(env('SUPABASE_SECRET_KEYS') ?? 'null');
    if (isRecord(keys)) {
      const named = keys['default'];
      if (typeof named === 'string' && named) return { apikey: named };
      const other = Object.values(keys).find(
        (value): value is string => typeof value === 'string' && value.startsWith('sb_secret_'),
      );
      if (other) return { apikey: other };
    }
  } catch {
    // Sin claves nuevas legibles: sigue con la heredada.
  }
  const legacy = env('SUPABASE_SERVICE_ROLE_KEY');
  return legacy ? { apikey: legacy, authorization: `Bearer ${legacy}` } : null;
}

const CHECKOUT_ERRORS: Record<string, { status: number; error: string }> = {
  '22023': { status: 400, error: 'datos' },
  PT404: { status: 404, error: 'pedido' },
  PT409: { status: 409, error: 'no_pagable' },
  PT429: { status: 429, error: 'intentos' },
};

/** Traduce el error de `start_bold_payment` a la respuesta para el navegador. */
export function checkoutError(body: unknown): { status: number; error: string } {
  const code = isRecord(body) ? text(body['code']) : null;
  return (code && CHECKOUT_ERRORS[code]) || { status: 502, error: 'base' };
}

/** Lee la fila que devuelve `start_bold_payment`. Nulo si no trae una referencia y un monto válidos. */
export function readAttempt(body: unknown): { reference: string; amount: number } | null {
  const row: unknown = Array.isArray(body) ? body[0] : body;
  if (!isRecord(row)) return null;
  const reference = row['reference'];
  const amount = row['amount'];
  return typeof reference === 'string' &&
    REFERENCE.test(reference) &&
    /[A-Za-z]$/.test(reference) &&
    typeof amount === 'number' &&
    Number.isInteger(amount) &&
    amount >= 1000
    ? { reference, amount }
    : null;
}
