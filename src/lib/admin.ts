/**
 * Panel de eventos: sesión del admin, eventos y fotos, todo con fetch.
 * Quién puede escribir lo decide la base (RLS con `private.is_admin()`): aquí solo se lleva
 * la sesión y se preparan los datos. A la base van rutas de archivo, nunca URLs completas.
 */
import { authHeaders, hasBackend, publicFile, request, supabaseUrl } from './supabase';

export { hasBackend };

const STORE = 'tqc:admin';
/**
 * Fotos que este navegador dejó en duda: puede que ninguna fila las use. Van en localStorage
 * para que la próxima lista las borre aunque el admin haya cerrado la pestaña.
 */
const LOOSE = 'tqc:admin:fotos-sueltas';
const BUCKET = 'eventos';
/** Milisegundos de espera para la base. Las fotos tienen más tiempo: el celular puede ir lento. */
const TIMEOUT = 15_000;
const UPLOAD_TIMEOUT = 60_000;
/** Renueva la sesión cuando le falta menos de esto, en segundos. */
const MARGIN = 60;
const RETURN = { prefer: 'return=representation' };

/** Límites iguales a los de la tabla `events`. */
export const MAX = { name: 80, city: 60, place: 80, summary: 200, alt: 200 } as const;
/** Antes de esto no hubo eventos de la marca: una fecha menor es un error de tecleo. */
export const MIN_DATE = '2020-01-01';
const MIN_SIDE = 600;
/** La base pide que la foto grande mida al menos 200 px de cada lado. */
const MIN_SHORT = 200;
const SIDES = { big: 1600, small: 800 } as const;
/** El bucket acepta hasta 4 MB por archivo. */
const MAX_BYTES = 4 * 1024 * 1024;

export const OFFLINE = 'No pudimos conectar. Intenta de nuevo.';
export const NO_PERMISSION = 'Esta cuenta no tiene permiso para administrar eventos.';
const ENDED = 'Tu sesión terminó. Entra de nuevo.';
const SETUP = 'Falta preparar la base de datos. Mira docs/04-supabase-y-bold.md.';
const MISSING = 'Ese evento ya no existe. Recarga la página.';
const UNREADABLE = 'No pudimos leer esa foto. Prueba con una en JPG o PNG.';
const BAD_KEY =
  'La clave de Supabase del sitio no sirve. Mira docs/04-supabase-y-bold.md, paso 10.';

/**
 * Un error con el mensaje listo para mostrar. `sesion` pide volver a entrar. Con `red` no se
 * sabe si el cambio quedó. `repetido`: la base ya tiene un evento con ese id.
 */
export class AdminError extends Error {
  kind: 'sesion' | 'red' | 'datos' | 'repetido';

  constructor(message: string, kind: AdminError['kind'] = 'datos') {
    super(message);
    this.kind = kind;
  }
}

export const messageOf = (error: unknown): string =>
  error instanceof AdminError ? error.message : OFFLINE;

export const sessionEnded = (error: unknown): error is AdminError =>
  error instanceof AdminError && error.kind === 'sesion';

/**
 * Un id nuevo, UUID v4. `crypto.randomUUID` no existe fuera de https ni en navegadores viejos;
 * `getRandomValues` sí.
 */
export function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // Marca de la versión 4 y de la variante, como los de randomUUID.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/* ---------- Sesión ---------- */

export interface Session {
  access_token: string;
  refresh_token: string;
  /** Segundos desde 1970, como los da Supabase. */
  expires_at: number;
  email: string;
}

interface TokenReply {
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
  expires_in?: number;
  user?: { email?: string };
  error_code?: string;
  code?: string | number;
}

const seconds = () => Math.floor(Date.now() / 1000);

/** `undefined`: todavía no se leyó de sessionStorage. */
let current: Session | null | undefined;
let refreshing: Promise<Session | null> | null = null;

function stored(): Session | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as Partial<Session> | null;
    if (
      typeof value?.access_token === 'string' &&
      typeof value.refresh_token === 'string' &&
      typeof value.expires_at === 'number'
    )
      return {
        access_token: value.access_token,
        refresh_token: value.refresh_token,
        expires_at: value.expires_at,
        email: typeof value.email === 'string' ? value.email : '',
      };
  } catch {
    // Sin sessionStorage o con datos dañados: no hay sesión.
  }
  return null;
}

function keep(next: Session | null): void {
  current = next;
  try {
    if (next) sessionStorage.setItem(STORE, JSON.stringify(next));
    else sessionStorage.removeItem(STORE);
  } catch {
    // Navegador sin sessionStorage: la sesión dura lo que dure esta página.
  }
}

/** La sesión guardada en esta pestaña, si hay. */
export function readSession(): Session | null {
  if (current === undefined) current = stored();
  return current;
}

function toSession(reply: TokenReply | null, email: string): Session | null {
  if (!reply?.access_token || !reply.refresh_token) return null;
  return {
    access_token: reply.access_token,
    refresh_token: reply.refresh_token,
    expires_at:
      typeof reply.expires_at === 'number'
        ? reply.expires_at
        : seconds() + (reply.expires_in ?? 3600),
    email: reply.user?.email ?? email,
  };
}

/** Sin la cabecera de versión, Supabase manda el código en `error_code`. */
const codeOf = (reply: TokenReply | null) => reply?.error_code ?? String(reply?.code ?? '');

export async function signIn(email: string, password: string): Promise<Session> {
  const reply = await request<TokenReply>(
    '/auth/v1/token?grant_type=password',
    { email, password },
    { timeout: TIMEOUT },
  );
  const next = reply.ok ? toSession(reply.data, email) : null;
  if (next) {
    keep(next);
    return next;
  }
  if (reply.ok || reply.status === 0 || reply.status >= 500) throw new AdminError(OFFLINE, 'red');
  // Una contraseña mala da 400. Un 401 o un 403 es la clave del sitio: mal copiada, vieja o la
  // secreta, que Supabase bloquea en el navegador.
  if (reply.status === 401 || reply.status === 403) throw new AdminError(BAD_KEY);
  if (reply.status === 429)
    throw new AdminError(
      'Hiciste muchos intentos seguidos. Espera unos minutos y vuelve a probar.',
    );
  if (codeOf(reply.data) === 'email_not_confirmed')
    throw new AdminError('Esa cuenta no está confirmada. Mira docs/04-supabase-y-bold.md.');
  throw new AdminError('Correo o contraseña incorrectos.');
}

/** Cada refresh token sirve una vez: se guarda el nuevo apenas llega. */
async function refresh(old: Session): Promise<Session | null> {
  const reply = await request<TokenReply>(
    '/auth/v1/token?grant_type=refresh_token',
    { refresh_token: old.refresh_token },
    { timeout: TIMEOUT },
  );
  // Si salió mientras tanto, la sesión nueva no se guarda.
  if (current !== old) return null;
  const next = reply.ok ? toSession(reply.data, old.email) : null;
  if (next) {
    keep(next);
    return next;
  }
  if (reply.ok || reply.status === 0 || reply.status === 429 || reply.status >= 500)
    throw new AdminError(OFFLINE, 'red');
  keep(null);
  return null;
}

/** Token vigente para la próxima llamada. Lo renueva si está por vencer. */
async function token(): Promise<string> {
  const session = readSession();
  if (!session) throw new AdminError(ENDED, 'sesion');
  if (session.expires_at - seconds() > MARGIN) return session.access_token;
  // Dos llamadas a la vez comparten la misma renovación.
  refreshing ??= refresh(session).finally(() => {
    refreshing = null;
  });
  try {
    const next = await refreshing;
    if (!next) throw new AdminError(ENDED, 'sesion');
    return next.access_token;
  } catch (error) {
    // Sin red, el token viejo sirve mientras no venza.
    if (!sessionEnded(error) && session.expires_at - seconds() > 5) return session.access_token;
    throw error;
  }
}

/** Cierra la sesión en este navegador aunque la red falle. */
export async function signOut(): Promise<void> {
  const session = readSession();
  keep(null);
  if (session)
    await request('/auth/v1/logout?scope=local', undefined, {
      token: session.access_token,
      method: 'POST',
      timeout: 4000,
    });
}

/* ---------- Llamadas con la sesión ---------- */

interface CallOptions {
  method?: string;
  headers?: Record<string, string>;
  /** Mensaje si la base rechaza los datos. */
  rejected?: string;
}

async function call<T>(path: string, body?: unknown, options: CallOptions = {}): Promise<T | null> {
  const { rejected = OFFLINE, ...rest } = options;
  const reply = await request<T>(path, body, { ...rest, token: await token(), timeout: TIMEOUT });
  if (reply.ok) return reply.data;
  if (reply.status === 401) {
    keep(null);
    throw new AdminError(ENDED, 'sesion');
  }
  if (reply.status === 0 || reply.status >= 500) throw new AdminError(OFFLINE, 'red');
  if (reply.status === 403) throw new AdminError(NO_PERMISSION);
  // PostgREST responde 404 cuando falta la tabla o la función: la migración no ha corrido.
  if (reply.status === 404) throw new AdminError(SETUP);
  // 409: ese id ya existe. Pasa cuando un intento anterior sí llegó a la base.
  if (reply.status === 409) throw new AdminError(rejected, 'repetido');
  throw new AdminError(rejected);
}

export const isAdmin = async (): Promise<boolean> =>
  (await call<boolean>('/rest/v1/rpc/am_i_admin', {})) === true;

/* ---------- Eventos ---------- */

export interface AdminEvent {
  id: string;
  name: string;
  city: string;
  place: string | null;
  /** `AAAA-MM-DD` */
  event_date: string;
  summary: string | null;
  /** Rutas dentro del bucket `eventos`, no URLs. */
  photo: string;
  photo_small: string;
  photo_alt: string;
  photo_width: number;
  photo_height: number;
  published: boolean;
  created_at: string;
  updated_at: string;
}

/** Lo que escribe el formulario, sin limpiar. */
export interface EventInput {
  name: string;
  city: string;
  place: string;
  event_date: string;
  summary: string;
  photo_alt: string;
  published: boolean;
}

export const photoUrl = (path: string): string => publicFile(BUCKET, path);

/** Más reciente primero, como los muestra la web. */
export const byDate = (a: AdminEvent, b: AdminEvent): number =>
  b.event_date.localeCompare(a.event_date) || b.created_at.localeCompare(a.created_at);

/**
 * Todos los eventos. Con la lista completa se sabe qué fotos en duda no usa ninguna fila: esas
 * se borran. Una que use alguna fila nunca se borra.
 */
export async function listEvents(): Promise<AdminEvent[]> {
  // Solo las anotadas antes de pedir la lista: si una fila las usa, sale en esta respuesta.
  const suspects = loosePaths();
  const rows = await call<AdminEvent[]>(
    '/rest/v1/events?select=*&order=event_date.desc,created_at.desc',
  );
  if (!Array.isArray(rows)) return [];
  const used = new Set(rows.flatMap(photosOf));
  void removeFiles(suspects.filter((path) => !used.has(path)));
  return rows;
}

const single = (rows: AdminEvent[] | null): AdminEvent => {
  // Una respuesta que no se puede leer no dice si el cambio quedó: cuenta como falla de red.
  if (!Array.isArray(rows)) throw new AdminError(OFFLINE, 'red');
  const row = rows[0];
  if (!row) throw new AdminError(MISSING);
  return row;
};

const byId = (id: string) => `/rest/v1/events?id=eq.${encodeURIComponent(id)}`;

/** El evento como está en la base; `null` si no existe. */
export async function findEvent(id: string): Promise<AdminEvent | null> {
  const rows = await call<AdminEvent[]>(byId(id));
  if (!Array.isArray(rows)) throw new AdminError(OFFLINE, 'red');
  return rows[0] ?? null;
}

const photosOf = (event: AdminEvent): string[] => [event.photo, event.photo_small];

/**
 * Fotos que subió cada intento de guardar, por evento. Cada ruta lleva su propio id y solo pudo
 * ir a ese evento. Quedan las de intentos en duda y las que usa la fila tras el último guardado:
 * el próximo guardado que cambie la foto las borra, aunque el formulario muestre una de antes.
 */
const attempts = new Map<string, string[]>();

/** Eventos con un guardado en curso en esta pestaña. */
const saving = new Set<string>();

/** Sin respuesta, con un 5xx o con un id repetido no se sabe si el cambio llegó a la base. */
const unsure = (error: unknown): boolean =>
  !(error instanceof AdminError) || error.kind === 'red' || error.kind === 'repetido';

const REJECTED = 'La base no aceptó los datos. Revisa el formulario e intenta de nuevo.';
const BUSY = 'Este evento todavía se está guardando. Espera un momento e intenta de nuevo.';

export type SaveStep = 'subiendo' | 'guardando';

/**
 * Crea o edita un evento. Con foto nueva, sube las dos versiones primero. Al editar, las fotos
 * viejas se borran solo cuando el cambio quedó. `id` es el del evento; uno nuevo lo trae del
 * formulario, el mismo en cada intento: así un reintento no lo duplica.
 *
 * Cada evento se guarda de a uno. Dos guardados a la vez se pisan: la limpieza del que termina
 * primero borraría la foto que el otro deja en la fila.
 */
export async function saveEvent(
  id: string,
  input: EventInput,
  photo: PreparedPhoto | null,
  existing: AdminEvent | null,
  onStep: (step: SaveStep) => void = () => {},
): Promise<AdminEvent> {
  // Pasa si el admin cerró la sesión mientras guardaba y volvió a guardar el mismo evento.
  if (saving.has(id)) throw new AdminError(BUSY);
  saving.add(id);
  try {
    return await save(id, input, photo, existing, onStep);
  } finally {
    saving.delete(id);
  }
}

async function save(
  id: string,
  input: EventInput,
  photo: PreparedPhoto | null,
  existing: AdminEvent | null,
  onStep: (step: SaveStep) => void,
): Promise<AdminEvent> {
  const row = {
    name: input.name.trim(),
    city: input.city.trim(),
    place: input.place.trim() || null,
    event_date: input.event_date,
    summary: input.summary.trim() || null,
    photo_alt: input.photo_alt.trim(),
    published: input.published,
  };
  if (!existing && !photo) throw new AdminError('Elige una foto del evento.');
  let files: Uploaded | null = null;
  if (photo) {
    onStep('subiendo');
    files = await uploadPhoto(photo, input.event_date.slice(0, 4));
    attempts.set(id, [...(attempts.get(id) ?? []), ...files.paths]);
  }
  onStep('guardando');
  const body = files ? { ...row, ...files.fields } : row;
  if (existing) return update(id, body, files, existing);
  let saved: AdminEvent;
  try {
    saved = single(
      await call<AdminEvent[]>(
        '/rest/v1/events',
        { id, ...body },
        { headers: RETURN, rejected: REJECTED },
      ),
    );
  } catch (error) {
    // Un evento nuevo siempre trae foto.
    if (!files) throw error;
    const found = await settle(id, files, error, null);
    // La fila es de un intento anterior de este formulario: su id no se usa en otro. Este intento
    // se aplica como edición, para que quede lo que se ve en el formulario.
    if (found.photo !== files.fields.photo) return update(id, body, files, found);
    saved = found;
  }
  await tidy(id, saved, null);
  return saved;
}

/** Cambia un evento. Las fotos que tenía se borran solo si el cambio quedó. */
async function update(
  id: string,
  body: object,
  files: Uploaded | null,
  existing: AdminEvent,
): Promise<AdminEvent> {
  let saved: AdminEvent;
  try {
    saved = single(
      await call<AdminEvent[]>(byId(id), body, {
        method: 'PATCH',
        headers: RETURN,
        rejected: REJECTED,
      }),
    );
  } catch (error) {
    if (!files) throw error;
    saved = await settle(id, files, error, existing);
    // El cambio quedó solo si el evento tiene las fotos nuevas.
    if (saved.photo !== files.fields.photo) {
      await discard(id, files.paths);
      throw error;
    }
  }
  await tidy(id, saved, existing);
  return saved;
}

/**
 * El cambio no salió como se esperaba y ya se subieron fotos nuevas. Si la base lo rechazó, se
 * borran. Si no se sabe qué pasó, se pregunta por el evento y se devuelve como está: borrarlas
 * con el evento guardado dejaría la web con la foto rota. `existing` es el evento antes del
 * cambio, si lo había.
 */
async function settle(
  id: string,
  files: Uploaded,
  error: unknown,
  existing: AdminEvent | null,
): Promise<AdminEvent> {
  if (!unsure(error)) {
    await discard(id, files.paths);
    throw error;
  }
  let row: AdminEvent | null;
  try {
    row = await findEvent(id);
  } catch (problem) {
    // Tampoco se pudo preguntar: las fotos se quedan, por si el evento las usa. Se anotan, con
    // las que tenía antes, y la próxima lista borra las que ninguna fila use.
    markLoose([...files.paths, ...(existing ? photosOf(existing) : [])]);
    throw sessionEnded(problem) ? problem : new AdminError(OFFLINE, 'red');
  }
  if (row) return row;
  await discard(id, files.paths);
  throw error;
}

/**
 * El guardado quedó. Se borran las fotos que el evento tenía antes y las de intentos anteriores,
 * menos las que usa ahora. Así no queda en el bucket una foto que alcanzó a salir en la web.
 */
async function tidy(id: string, saved: AdminEvent, before: AdminEvent | null): Promise<void> {
  const used = new Set(photosOf(saved));
  const mine = attempts.get(id) ?? [];
  const old = new Set([...mine, ...(before ? photosOf(before) : [])]);
  // Las que usa la fila quedan anotadas. Si el próximo guardado parte de una lista cargada antes
  // de este, `before` trae la foto de antes y no esta.
  const kept = mine.filter((path) => used.has(path));
  if (kept.length > 0) attempts.set(id, kept);
  else attempts.delete(id);
  await removeFiles([...old].filter((path) => !used.has(path)));
}

/** Fotos de un intento que no quedó: no las usa nadie. */
async function discard(id: string, paths: string[]): Promise<void> {
  const left = (attempts.get(id) ?? []).filter((path) => !paths.includes(path));
  if (left.length > 0) attempts.set(id, left);
  else attempts.delete(id);
  await removeFiles(paths);
}

export const setPublished = async (event: AdminEvent, published: boolean): Promise<AdminEvent> =>
  single(
    await call<AdminEvent[]>(byId(event.id), { published }, { method: 'PATCH', headers: RETURN }),
  );

/** Borra el evento y después sus fotos. Si un intento anterior ya lo borró, termina igual. */
export async function deleteEvent(event: AdminEvent): Promise<void> {
  let rows: AdminEvent[] | null = null;
  try {
    rows = await call<AdminEvent[]>(byId(event.id), undefined, {
      method: 'DELETE',
      headers: RETURN,
    });
  } catch (error) {
    if (!(error instanceof AdminError) || error.kind !== 'red') throw error;
  }
  // Sin una respuesta que se pueda leer no se sabe si quedó: se pregunta por el evento.
  if (!Array.isArray(rows)) {
    let still: AdminEvent | null;
    try {
      still = await findEvent(event.id);
    } catch (problem) {
      // Si ya no está, sus fotos sobran: la próxima lista las borra.
      markLoose(photosOf(event));
      throw sessionEnded(problem) ? problem : new AdminError(OFFLINE, 'red');
    }
    if (still) throw new AdminError(OFFLINE, 'red');
  }
  // Ya no está: lo borró este intento o uno anterior. Sus fotos se borran igual, con las rutas
  // de la base si llegó la fila.
  await removeFiles(photosOf(rows?.[0] ?? event));
}

/* ---------- Fotos ---------- */

export interface Encoded {
  blob: Blob;
  ext: 'webp' | 'jpg';
}

export interface PreparedPhoto {
  big: Encoded;
  small: Encoded;
  /** Medidas de la versión grande, para reservar su espacio en la web. */
  width: number;
  height: number;
  /** Vista previa local. Quien la use la libera con `URL.revokeObjectURL`. */
  preview: string;
}

interface Uploaded {
  paths: string[];
  fields: Pick<AdminEvent, 'photo' | 'photo_small' | 'photo_width' | 'photo_height'>;
}

interface Loaded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

/** Lee la foto ya enderezada según su EXIF. */
async function load(file: File): Promise<Loaded> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  } catch {
    // Safari viejo no acepta las opciones o el formato: se intenta como imagen normal.
  }
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(address),
    };
  } catch {
    URL.revokeObjectURL(address);
    throw new AdminError(UNREADABLE);
  }
}

/** Copia la imagen con el lado mayor en `max` px, sin agrandarla. */
function draw(
  source: CanvasImageSource,
  width: number,
  height: number,
  max: number,
): HTMLCanvasElement {
  const scale = Math.min(1, max / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new AdminError(UNREADABLE);
  // Fondo blanco: si la foto trae transparencia y termina en JPEG, no queda negra.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

/** WebP si el navegador lo sabe escribir; si no, JPEG. */
async function encode(canvas: HTMLCanvasElement): Promise<Encoded> {
  const webp = await toBlob(canvas, 'image/webp', 0.82);
  const result: Encoded | null =
    webp?.type === 'image/webp'
      ? { blob: webp, ext: 'webp' }
      : await toBlob(canvas, 'image/jpeg', 0.85).then((jpeg) =>
          jpeg ? { blob: jpeg, ext: 'jpg' } : null,
        );
  if (!result) throw new AdminError(UNREADABLE);
  if (result.blob.size > MAX_BYTES)
    throw new AdminError('La foto quedó muy pesada. Prueba con otra más sencilla.');
  return result;
}

/** Endereza la foto, la achica a 1600 y 800 px de lado mayor y la comprime. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (file.type && !file.type.startsWith('image/'))
    throw new AdminError('Ese archivo no es una foto. Usa una en JPG, PNG o WebP.');
  const image = await load(file);
  try {
    const side = Math.max(image.width, image.height);
    if (side < MIN_SIDE)
      throw new AdminError(
        `La foto es muy pequeña: mide ${side} px de lado mayor y necesita al menos ${MIN_SIDE}.`,
      );
    const big = draw(image.source, image.width, image.height, SIDES.big);
    if (Math.min(big.width, big.height) < MIN_SHORT)
      throw new AdminError('La foto es muy alargada. Recórtala o usa otra.');
    // La pequeña sale de la grande: reducir a la mitad deja los bordes limpios.
    const small = draw(big, big.width, big.height, SIDES.small);
    const [bigFile, smallFile] = await Promise.all([encode(big), encode(small)]);
    return {
      big: bigFile,
      small: smallFile,
      width: big.width,
      height: big.height,
      preview: URL.createObjectURL(smallFile.blob),
    };
  } finally {
    image.close();
  }
}

/** Sube un archivo a una ruta nueva. Devuelve el estado HTTP; 0 si no hubo respuesta. */
async function upload(access: string, path: string, file: Encoded): Promise<number> {
  try {
    const response = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${path}`, {
      method: 'POST',
      headers: {
        ...authHeaders(access),
        'content-type': file.blob.type,
        // Cada versión tiene ruta propia, así que puede guardarse un año en caché.
        'cache-control': 'max-age=31536000',
      },
      body: file.blob,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT),
    });
    return response.status;
  } catch {
    return 0;
  }
}

async function uploadPhoto(photo: PreparedPhoto, year: string): Promise<Uploaded> {
  const id = uuid();
  const big = `${year}/${id}-${SIDES.big}.${photo.big.ext}`;
  const small = `${year}/${id}-${SIDES.small}.${photo.small.ext}`;
  const access = await token();
  const results = await Promise.all([
    upload(access, big, photo.big),
    upload(access, small, photo.small),
  ]);
  const ok = (status: number | undefined) => status !== undefined && status >= 200 && status < 300;
  if (results.every(ok))
    return {
      paths: [big, small],
      fields: {
        photo: big,
        photo_small: small,
        photo_width: photo.width,
        photo_height: photo.height,
      },
    };
  // Se borran las dos: una subida que no respondió pudo quedar guardada.
  await removeFiles([big, small]);
  if (results.includes(401)) {
    keep(null);
    throw new AdminError(ENDED, 'sesion');
  }
  if (results.includes(403)) throw new AdminError(NO_PERMISSION);
  throw new AdminError('No pudimos subir la foto. Revisa tu conexión e intenta de nuevo.', 'red');
}

/**
 * Borra archivos del bucket. Si no se puede, no frena nada: quedan anotados y la próxima lista
 * los borra.
 */
async function removeFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  let done = false;
  try {
    const reply = await request(
      `/storage/v1/object/${BUCKET}`,
      { prefixes: paths },
      { token: await token(), method: 'DELETE', timeout: TIMEOUT },
    );
    done = reply.ok;
  } catch {
    // Sin sesión no se puede borrar.
  }
  if (done) writeLoose(loosePaths().filter((path) => !paths.includes(path)));
  else markLoose(paths);
}

/* ---------- Fotos en duda ---------- */

function loosePaths(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LOOSE) ?? '[]');
    if (Array.isArray(value))
      return value.filter((path): path is string => typeof path === 'string');
  } catch {
    // Sin localStorage o con datos dañados: no hay nada anotado.
  }
  return [];
}

function writeLoose(paths: string[]): void {
  try {
    if (paths.length > 0) localStorage.setItem(LOOSE, JSON.stringify(paths));
    else localStorage.removeItem(LOOSE);
  } catch {
    // Sin localStorage no quedan anotadas: se quedan sin uso en el bucket.
  }
}

/**
 * Anota fotos que pueden haber quedado sin uso. Cada lista completa borra las que ninguna fila
 * use; las demás siguen anotadas, por si después dejan de usarse.
 */
function markLoose(paths: string[]): void {
  writeLoose([...new Set([...loosePaths(), ...paths])]);
}

/* ---------- Validación ---------- */

export type EventField =
  'name' | 'city' | 'place' | 'event_date' | 'summary' | 'photo' | 'photo_alt';
export type EventErrors = Partial<Record<EventField, string>>;

/**
 * Fecha de hoy en Colombia, `AAAA-MM-DD`: la misma con la que la base rechaza fechas futuras,
 * aunque el admin esté en otro país. Colombia no cambia de hora: siempre UTC−5.
 */
export function today(): string {
  return new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
}

/** Descarta también el 31 de febrero, que algunos navegadores pasan al 3 de marzo. */
function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Errores en el orden del formulario: el primero recibe el foco. */
export function validateEvent(
  input: EventInput,
  photoProblem: string | undefined,
  limit = today(),
): EventErrors {
  const errors: EventErrors = {};
  const name = input.name.trim().length;
  const city = input.city.trim().length;
  if (name < 2 || name > MAX.name) errors.name = 'Escribe el nombre del evento.';
  if (city < 2 || city > MAX.city) errors.city = 'Escribe la ciudad donde fue.';
  if (input.place.trim().length > MAX.place)
    errors.place = `El lugar puede tener hasta ${MAX.place} caracteres.`;
  if (!input.event_date) errors.event_date = 'Elige la fecha del evento.';
  else if (!validDate(input.event_date)) errors.event_date = 'Esa fecha no es válida.';
  else if (input.event_date > limit)
    errors.event_date = 'La fecha no puede ser futura: aquí van eventos donde la marca ya estuvo.';
  else if (input.event_date < MIN_DATE) errors.event_date = 'Revisa el año: es anterior a 2020.';
  if (input.summary.trim().length > MAX.summary)
    errors.summary = `La descripción puede tener hasta ${MAX.summary} caracteres.`;
  if (photoProblem) errors.photo = photoProblem;
  const alt = input.photo_alt.trim().length;
  if (alt < 5 || alt > MAX.alt)
    errors.photo_alt = 'Cuenta en pocas palabras qué se ve en la foto (mínimo 5 caracteres).';
  return errors;
}

export type LoginErrors = Partial<Record<'email' | 'password', string>>;

export function validateLogin(email: string, password: string): LoginErrors {
  const errors: LoginErrors = {};
  if (!email) errors.email = 'Escribe tu correo.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
    errors.email = 'Ese correo no está completo. Revisa que tenga @ y dominio.';
  if (!password) errors.password = 'Escribe tu contraseña.';
  return errors;
}

const dateFormat = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** `2026-11-20` → `20 de noviembre de 2026` */
export const formatDate = (value: string): string =>
  validDate(value) ? dateFormat.format(new Date(`${value}T00:00:00Z`)) : value;
