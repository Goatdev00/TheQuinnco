/**
 * Portafolio de eventos. Los que sube el admin viven en Supabase (`public_events`, solo los
 * visibles). Se leen al construir el sitio, para que se vean sin JavaScript, y otra vez en el
 * navegador, para que un evento nuevo aparezca sin esperar la próxima publicación.
 */
import { publicFile, rpc } from './supabase';

export interface PublicEvent {
  id: string;
  name: string;
  city: string;
  place: string | null;
  /** `AAAA-MM-DD`. */
  event_date: string;
  summary: string | null;
  photo: string;
  photo_small: string;
  photo_alt: string;
  photo_width: number;
  photo_height: number;
}

const PHOTO = /^[0-9]{4}\/[0-9a-f-]{36}-(1600|800)\.(webp|jpg)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Largo sin los espacios de los lados y por caracteres, como `char_length`: un emoji cuenta uno. */
const length = (value: string) => [...value.trim()].length;
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && length(value) > 0 && length(value) <= max;
/** Lugar y descripción son opcionales: vacíos cuentan como nulos, igual que en la tabla. */
const optional = (value: unknown, max: number) =>
  value == null || (typeof value === 'string' && length(value) <= max);
const size = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 200 && (value as number) <= 4000;

/**
 * La base ya valida todo; esto cuida que una respuesta rara no rompa la página. Acepta todo lo
 * que acepta la tabla: un evento que la base guarda no puede desaparecer de la web.
 */
function isEvent(value: unknown): value is PublicEvent {
  const e = value as Partial<PublicEvent> | null;
  return (
    typeof e === 'object' &&
    e !== null &&
    text(e.id, 64) &&
    text(e.name, 80) &&
    text(e.city, 60) &&
    optional(e.place, 80) &&
    text(e.event_date, 10) &&
    DATE.test(e.event_date) &&
    optional(e.summary, 200) &&
    text(e.photo, 80) &&
    PHOTO.test(e.photo) &&
    text(e.photo_small, 80) &&
    PHOTO.test(e.photo_small) &&
    text(e.photo_alt, 200) &&
    size(e.photo_width) &&
    size(e.photo_height)
  );
}

/** Sin espacios de sobra; lugar y descripción vacíos pasan a nulos, como los guarda el panel. */
const tidy = (event: PublicEvent): PublicEvent => ({
  ...event,
  name: event.name.trim(),
  city: event.city.trim(),
  place: event.place?.trim() || null,
  summary: event.summary?.trim() || null,
  photo_alt: event.photo_alt.trim(),
});

/** Los eventos visibles, del más reciente al más viejo. `null`: no se pudo leer la base. */
export async function fetchEvents(timeout = 6000): Promise<PublicEvent[] | null> {
  const reply = await rpc<unknown>('public_events', {}, { timeout });
  return reply.ok && Array.isArray(reply.data) ? reply.data.filter(isEvent).map(tidy) : null;
}

/**
 * La foto en dos tamaños: la chica (800 px de lado mayor) y la grande (1600). La tarjeta la
 * recorta (`object-fit: cover`) en un espacio más alto que ancho, que una foto horizontal o
 * cuadrada llena por el alto: con su lado corto se marca cada versión, y el `sizes` de la
 * tarjeta da el alto mayor que puede tener ese espacio. Así el navegador no estira la chica en
 * una pantalla densa. Una vertical lo llena por el ancho, que es menor: a lo sumo baja la
 * grande sin necesidad.
 */
export function eventPhoto(event: PublicEvent) {
  const short = Math.min(event.photo_width, event.photo_height);
  const long = Math.max(event.photo_width, event.photo_height);
  const small = Math.round(short * Math.min(1, 800 / long));
  const chica = publicFile('eventos', event.photo_small);
  const grande = publicFile('eventos', event.photo);
  return {
    src: chica,
    // Si la original no pasaba de 800 px, las dos miden lo mismo: basta la grande.
    srcset: small < short ? `${chica} ${small}w, ${grande} ${short}w` : `${grande} ${short}w`,
  };
}

const month = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * «Diciembre de 2026 · Cali · Parque del Perro». Vacío si no hay fecha, ciudad ni lugar. La
 * tarjeta la corta en dos líneas: primero va lo corto y lo que más importa, y si algo se corta
 * es el final del lugar.
 */
export function eventMeta(place: string | null, city: string | null, date: string | null): string {
  const day = date ? new Date(`${date}T00:00:00Z`) : null;
  // Solo una fecha que existe: «2026-02-30» no sale, y el formato no falla con una inválida.
  const when =
    day && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(date ?? '')
      ? month.format(day)
      : '';
  const line = [when, city?.trim(), place?.trim()].filter(Boolean).join(' · ');
  // Mayúscula inicial, como todo comienzo de texto. Casi siempre empieza con el mes.
  return line.charAt(0).toLocaleUpperCase('es-CO') + line.slice(1);
}

/** Cambia si el admin cambia algo del evento: así se sabe qué tarjeta rehacer. */
export const eventSignature = (event: PublicEvent): string =>
  [
    event.name,
    event.city,
    event.place,
    event.event_date,
    event.summary,
    event.photo,
    event.photo_alt,
  ].join('|');
