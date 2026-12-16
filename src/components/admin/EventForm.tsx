import { useEffect, useRef, useState } from 'preact/hooks';
import {
  MAX,
  MIN_DATE,
  messageOf,
  photoUrl,
  preparePhoto,
  saveEvent,
  sessionEnded,
  today,
  uuid,
  validateEvent,
  type AdminEvent,
  type EventErrors,
  type EventInput,
  type PreparedPhoto,
  type SaveStep,
} from '@/lib/admin';
import { eventMeta } from '@/lib/events';
import { describe, FieldError } from './fields';

interface Props {
  /** `null` para crear uno nuevo. */
  event: AdminEvent | null;
  /** Recibe el evento guardado y cómo estaba antes (`null` si es nuevo). */
  onSaved: (saved: AdminEvent, before: AdminEvent | null) => void;
  /** Un intento de crear el evento llegó a enviarse y falló: puede que sí haya quedado. */
  onUnsure: (id: string, name: string) => void;
  onCancel: () => void;
  onSessionEnd: (message: string) => void;
}

type PhotoResult = { ok: true; photo: PreparedPhoto } | { ok: false; message: string };

const BUTTON: Record<SaveStep | 'preparando' | '', string> = {
  '': 'Guardar evento',
  preparando: 'Preparando la foto…',
  subiendo: 'Subiendo la foto…',
  guardando: 'Guardando…',
};

/**
 * Caracteres que se alcanzan a leer en la tarjeta de la web en un celular (TarjetaEvento.astro
 * corta el nombre en 2 líneas, «mes · ciudad · lugar» en 2 y la descripción en 3). Medido con
 * textos de ejemplo: a 390 px caben de 32 a 40 del nombre, de 60 a 69 de la línea del lugar y
 * de 98 a 105 de la descripción, menos los puntos suspensivos.
 */
const SEEN = { name: 35, meta: 58, summary: 95 } as const;

const text = (data: FormData, name: string) => String(data.get(name) ?? '');

/** Aviso suave si el texto no cabe entero en la tarjeta. La base acepta más. */
const cut = (value: string, seen: number) =>
  value.trim().length > seen
    ? `En la tarjeta se ven unos ${seen} caracteres; el resto queda cortado.`
    : '';

/** La línea de la tarjeta: «Diciembre de 2026 · Cali · Parque del Perro». */
function metaOf(data: FormData): { meta: string; place: string } {
  const place = text(data, 'place').trim();
  return { meta: eventMeta(place, text(data, 'city'), text(data, 'event_date') || null), place };
}

export default function EventForm({ event, onSaved, onUnsure, onCancel, onSessionEnd }: Props) {
  const form = useRef<HTMLFormElement>(null);
  /** La foto se prepara apenas se elige; al guardar se espera a que termine. */
  const job = useRef<Promise<PhotoResult> | null>(null);
  const working = useRef(false);
  /**
   * Uno por formulario abierto y nunca para otro: si un intento sí llegó a la base, el siguiente
   * lo actualiza en vez de duplicarlo.
   */
  const [id] = useState(() => event?.id ?? uuid());
  const [limit] = useState(today);
  const [errors, setErrors] = useState<EventErrors>({});
  const [name, setName] = useState(event?.name ?? '');
  const [summary, setSummary] = useState(event?.summary ?? '');
  const [where, setWhere] = useState(() => ({
    meta: event ? eventMeta(event.place, event.city, event.event_date) : '',
    place: event?.place ?? '',
  }));
  const [photo, setPhoto] = useState<PhotoResult | 'leyendo' | null>(null);
  const [step, setStep] = useState<SaveStep | 'preparando' | ''>('');
  const [problem, setProblem] = useState('');

  const ready = photo && photo !== 'leyendo' && photo.ok ? photo.photo : null;
  const preview = ready?.preview;
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  /** Al corregir un campo, su error se va: no queda un aviso viejo junto al dato bueno. */
  function forget(field: string) {
    if (!(field in errors)) return;
    setErrors((old) => Object.fromEntries(Object.entries(old).filter(([key]) => key !== field)));
  }

  function choose(change: Event) {
    const file = (change.currentTarget as HTMLInputElement).files?.[0];
    forget('photo');
    if (!file) {
      job.current = null;
      setPhoto(null);
      return;
    }
    setPhoto('leyendo');
    const next = preparePhoto(file).then(
      (prepared): PhotoResult => ({ ok: true, photo: prepared }),
      (error: unknown): PhotoResult => ({ ok: false, message: messageOf(error) }),
    );
    job.current = next;
    void next.then((result) => {
      // Si ya eligió otra foto, esta se descarta.
      if (job.current !== next) {
        if (result.ok) URL.revokeObjectURL(result.photo.preview);
        return;
      }
      setPhoto(result);
      if (!result.ok) setErrors((old) => ({ ...old, photo: result.message }));
    });
  }

  async function submit(submitEvent: Event) {
    submitEvent.preventDefault();
    const element = form.current;
    if (!element || working.current) return;
    working.current = true;
    const data = new FormData(element);
    const input: EventInput = {
      name: text(data, 'name'),
      city: text(data, 'city'),
      place: text(data, 'place'),
      event_date: text(data, 'event_date'),
      summary: text(data, 'summary'),
      photo_alt: text(data, 'photo_alt'),
      published: data.get('published') === 'on',
    };
    setProblem('');
    if (photo === 'leyendo') setStep('preparando');
    const result = job.current ? await job.current : null;
    const photoProblem = result
      ? result.ok
        ? undefined
        : result.message
      : event
        ? undefined
        : 'Elige una foto del evento.';
    const found = validateEvent(input, photoProblem, limit);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      setStep('');
      working.current = false;
      element.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const attempt = { sent: false };
    try {
      const saved = await saveEvent(id, input, result?.ok ? result.photo : null, event, (next) => {
        // Desde aquí el evento puede quedar en la base aunque después falle algo.
        if (next === 'guardando') attempt.sent = true;
        setStep(next);
      });
      onSaved(saved, event);
    } catch (error) {
      setStep('');
      working.current = false;
      if (!event && attempt.sent) onUnsure(id, input.name.trim());
      if (sessionEnded(error)) onSessionEnd(error.message);
      else setProblem(messageOf(error));
    }
  }

  /**
   * Mientras guarda no se sale del formulario: el guardado seguiría solo, y un evento nuevo que
   * aún no sale en la lista se podría crear dos veces. Ningún paso se queda colgado: la foto se
   * prepara en el navegador, y subirla y guardarla tienen tiempo límite.
   */
  function leave() {
    if (!working.current) onCancel();
  }

  const busy = step ? ('true' as const) : undefined;

  // El campo de foto no muestra su propio texto (en un celular se corta): lo dice este. Si la
  // foto elegida no sirve, lo anuncia; el porqué va en el error del campo. Si falta la foto al
  // guardar, basta el error.
  const status =
    photo === 'leyendo'
      ? 'Preparando la foto…'
      : ready
        ? `Foto lista: ${ready.width} × ${ready.height} px.`
        : photo
          ? 'No pudimos usar esa foto.'
          : event || errors.photo
            ? ''
            : 'Ninguna foto elegida.';

  const placeCut =
    where.place && where.meta.length > SEEN.meta
      ? 'En la tarjeta no cabe entero con la fecha y la ciudad; el final queda cortado.'
      : '';

  return (
    <section class="vista">
      <button type="button" class="enlace volver" aria-disabled={busy} onClick={leave}>
        Volver a los eventos
      </button>
      <h1 tabIndex={-1}>{event ? 'Editar evento' : 'Nuevo evento'}</h1>
      <p class="lead">Un evento fitness o acorde a la marca donde ya estuvo The Quinn Co.</p>

      <form
        ref={form}
        class="formulario evento-form"
        onSubmit={submit}
        onInput={(input) => {
          const field = (input.target as HTMLInputElement).name;
          forget(field);
          if (form.current && ['city', 'place', 'event_date'].includes(field))
            setWhere(metaOf(new FormData(form.current)));
        }}
        noValidate
      >
        <div class="campo">
          <label for="name">Nombre del evento</label>
          <input
            id="name"
            name="name"
            type="text"
            maxLength={MAX.name}
            value={name}
            onInput={(input) => setName(input.currentTarget.value)}
            aria-required="true"
            {...describe('name', errors.name, 'name-corte')}
          />
          <FieldError id="name" error={errors.name} />
          <p class="ayuda" id="name-corte" role="status">
            {cut(name, SEEN.name)}
          </p>
        </div>

        <div class="campo">
          <label for="city">Ciudad</label>
          <input
            id="city"
            name="city"
            type="text"
            maxLength={MAX.city}
            defaultValue={event?.city ?? ''}
            aria-required="true"
            {...describe('city', errors.city)}
          />
          <FieldError id="city" error={errors.city} />
        </div>

        <div class="campo">
          <label for="place">
            Lugar <span>(opcional)</span>
          </label>
          <input
            id="place"
            name="place"
            type="text"
            maxLength={MAX.place}
            defaultValue={event?.place ?? ''}
            {...describe('place', errors.place, 'place-ayuda', 'place-corte')}
          />
          <FieldError id="place" error={errors.place} />
          <p class="ayuda" id="place-ayuda">
            Un parque, un gimnasio, un centro de eventos.
          </p>
          <p class="ayuda" id="place-corte" role="status">
            {placeCut}
          </p>
        </div>

        <div class="campo">
          <label for="event_date">Fecha</label>
          <input
            id="event_date"
            name="event_date"
            type="date"
            min={MIN_DATE}
            max={limit}
            defaultValue={event?.event_date ?? ''}
            aria-required="true"
            {...describe('event_date', errors.event_date, 'event_date-ayuda')}
          />
          <FieldError id="event_date" error={errors.event_date} />
          <p class="ayuda" id="event_date-ayuda">
            Hoy o antes.
          </p>
        </div>

        <div class="campo completo">
          <label for="summary">
            Descripción corta <span>(opcional)</span>
          </label>
          <textarea
            id="summary"
            name="summary"
            rows={3}
            maxLength={MAX.summary}
            value={summary}
            onInput={(input) => setSummary(input.currentTarget.value)}
            {...describe('summary', errors.summary, 'summary-cuenta', 'summary-corte')}
          />
          <FieldError id="summary" error={errors.summary} />
          <p class="ayuda" id="summary-cuenta">
            {summary.length} de {MAX.summary} caracteres
          </p>
          <p class="ayuda" id="summary-corte" role="status">
            {cut(summary, SEEN.summary)}
          </p>
        </div>

        <div class="campo completo foto">
          <label for="photo">
            {event ? (
              <>
                Cambiar la foto <span>(opcional)</span>
              </>
            ) : (
              'Foto'
            )}
          </label>
          <input
            id="photo"
            name="photo"
            type="file"
            accept="image/*"
            onChange={choose}
            aria-required={event ? undefined : 'true'}
            {...describe('photo', errors.photo, 'photo-aviso', 'photo-estado')}
          />
          <FieldError id="photo" error={errors.photo} />
          <p class="aviso-foto" id="photo-aviso">
            Sube fotos donde no se reconozca a los asistentes, sin códigos QR de pago ni marcas de
            otras empresas.
          </p>
          <p class="ayuda" id="photo-estado" role="status">
            {status}
          </p>
          {ready ? (
            <figure class="miniatura">
              <img src={ready.preview} alt="" width={ready.width} height={ready.height} />
              <figcaption>Foto nueva</figcaption>
            </figure>
          ) : (
            event && (
              <figure class="miniatura">
                <img
                  src={photoUrl(event.photo_small)}
                  alt=""
                  width={event.photo_width}
                  height={event.photo_height}
                />
                <figcaption>Foto actual</figcaption>
              </figure>
            )
          )}
        </div>

        <div class="campo completo">
          <label for="photo_alt">Descripción de la foto</label>
          <textarea
            id="photo_alt"
            name="photo_alt"
            rows={2}
            maxLength={MAX.alt}
            defaultValue={event?.photo_alt ?? ''}
            aria-required="true"
            {...describe('photo_alt', errors.photo_alt, 'photo_alt-ayuda')}
          />
          <FieldError id="photo_alt" error={errors.photo_alt} />
          <p class="ayuda" id="photo_alt-ayuda">
            Para quien no puede verla. Por ejemplo: «Mesa de The Quinn Co con bolsas de cereal y
            muestras».
          </p>
        </div>

        <div class="campo completo">
          <label class="acepta">
            <input
              type="checkbox"
              name="published"
              defaultChecked={event ? event.published : true}
              aria-describedby="published-ayuda"
            />
            <span>Visible en la web</span>
          </label>
          <p class="ayuda" id="published-ayuda">
            Si la desmarcas, el evento queda guardado pero no sale en la web.
          </p>
        </div>

        <div class="botones completo">
          <button class="boton" type="submit" aria-disabled={busy}>
            {BUTTON[step]}
          </button>
          <button type="button" class="secundario" aria-disabled={busy} onClick={leave}>
            Cancelar
          </button>
        </div>
        <p class="error completo" role="alert">
          {problem}
        </p>
      </form>
    </section>
  );
}
