import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  byDate,
  deleteEvent,
  findEvent,
  hasBackend,
  isAdmin,
  listEvents,
  messageOf,
  NO_PERMISSION,
  readSession,
  sessionEnded,
  setPublished,
  signOut,
  type AdminEvent,
} from '@/lib/admin';
import { absoluteUrl } from '@/lib/url';
import EventForm from './EventForm';
import EventList from './EventList';
import Login from './Login';
import './admin.css';

type View =
  | { name: 'cargando' }
  | { name: 'inseguro' }
  | { name: 'entrar'; notice: string }
  | { name: 'sin-permiso' }
  | { name: 'problema'; message: string }
  | { name: 'lista' }
  | { name: 'formulario'; event: AdminEvent | null };

interface Props {
  /** La marca, que llega desde Astro. */
  children?: ComponentChildren;
}

/** Un evento nuevo que quedó sin saber si llegó a la base. */
interface Doubt {
  id: string;
  name: string;
  /** Cargas de la lista hasta ese momento: solo una que empiece después lo resuelve. */
  since: number;
}

/** La duda sobrevive a recargar la página: sin lista, «Agregar evento» revisa igual. */
const DOUBT = 'tqc:admin:duda';

function storedDoubt(): Doubt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(DOUBT) ?? 'null') as Partial<Doubt> | null;
    // Cualquier carga de esta página empieza después de la duda: la primera que sale bien la
    // resuelve.
    if (typeof value?.id === 'string' && typeof value.name === 'string')
      return { id: value.id, name: value.name, since: 0 };
  } catch {
    // Sin sessionStorage o con datos dañados: no hay duda anotada.
  }
  return null;
}

function storeDoubt(next: Doubt | null): void {
  try {
    if (next) sessionStorage.setItem(DOUBT, JSON.stringify({ id: next.id, name: next.name }));
    else sessionStorage.removeItem(DOUBT);
  } catch {
    // Sin sessionStorage, la duda dura lo que dure esta página.
  }
}

/** Aviso si no se pudo revisar la duda. Lo quita la lista cuando carga bien. */
const unchecked = (name: string) =>
  `No pudimos revisar si «${name}» quedó guardado. Intenta de nuevo.`;

/**
 * Quien visita la web ve los cambios enseguida: el navegador vuelve a pedir los eventos. La copia
 * publicada, la que leen los buscadores y la que carga sin JavaScript, se rehace cada mañana.
 */
const DAILY =
  'La copia que leen los buscadores se actualiza en la publicación diaria de las 6:00 a. m.';

/** El panel con candado, en la dirección publicada del sitio. */
const SECURE = absoluteUrl('admin/').replace(/^http:/, 'https:');

/** Aviso al guardar. Si el evento ya salía en la web, dice cuándo cambia la copia publicada. */
function savedNotice(next: AdminEvent, before: AdminEvent | null): string {
  if (before?.published)
    return next.published
      ? `Guardado: quien visita la web ve el cambio enseguida. ${DAILY}`
      : `Guardado y oculto: quien visita la web deja de verlo enseguida. ${DAILY}`;
  return next.published
    ? 'Guardado. Ya aparece en la sección de eventos de la web.'
    : 'Guardado. Está oculto: sale en la web cuando lo muestres.';
}

/** Panel para subir el portafolio de eventos. La base decide quién puede escribir. */
export default function Admin({ children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  /** Si el cambio de vista vino de una acción, el foco pasa al titular nuevo. */
  const moved = useRef(false);
  const [view, setView] = useState<View>({ name: 'cargando' });
  const [email, setEmail] = useState('');
  const [events, setEvents] = useState<AdminEvent[] | null>(null);
  const [listProblem, setListProblem] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);
  /** Cuenta las cargas de la lista: si hay dos en camino, vale solo la última. */
  const loads = useRef(0);
  /** Cuenta los cambios hechos a la lista sin pedirla: una carga de antes no los pisa. */
  const changes = useRef(0);
  /** Evento nuevo que quizá quedó en la base y no sale en la lista. Se revisa antes de otro. */
  const doubt = useRef<Doubt | null>(null);
  /** La revisión en curso. Si el admin hace otra cosa, su respuesta ya no cuenta. */
  const check = useRef<object | null>(null);
  const [checking, setChecking] = useState(false);
  /** La vista en pantalla. Un guardado que termina fuera de su formulario no la cambia. */
  const shown = useRef(view);
  shown.current = view;

  useEffect(() => {
    if (!moved.current || view.name === 'cargando') return;
    moved.current = false;
    // Cada vista empieza arriba, con el aviso y el titular a la vista.
    window.scrollTo({ top: 0 });
    root.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    if (!hasBackend) return;
    doubt.current = storedDoubt();
    // Sin https, quien controle la red podría ver la contraseña: el panel no la pide.
    if (!isSecureContext) setView({ name: 'inseguro' });
    else if (readSession()) void open();
    else setView({ name: 'entrar', notice: '' });
  }, []);

  const go = (next: View) => {
    moved.current = true;
    setView(next);
  };

  const clear = () => {
    setNotice('');
    setFailed(null);
  };

  function stopCheck() {
    check.current = null;
    setChecking(false);
  }

  function setDoubt(next: Doubt | null) {
    doubt.current = next;
    storeDoubt(next);
  }

  function toLogin(message: string) {
    // Una carga que iba en camino ya no vale: la lista se pide de nuevo al entrar.
    loads.current += 1;
    stopCheck();
    setEvents(null);
    clear();
    go({ name: 'entrar', notice: message });
  }

  /** Pide la lista. La que había sigue a la vista mientras carga, y también si falla. */
  async function reload() {
    const load = ++loads.current;
    const seen = changes.current;
    setListProblem('');
    try {
      const list = (await listEvents()).sort(byDate);
      if (load !== loads.current) return;
      // Si la lista cambió mientras cargaba, esta respuesta puede ser de antes: se pide otra.
      if (seen !== changes.current) {
        void reload();
        return;
      }
      // Se pidió después de la duda: si ese evento quedó, está aquí.
      const solved = doubt.current;
      if (solved && load > solved.since) {
        setDoubt(null);
        // El aviso de una revisión que falló ya no vale: la lista dice lo que hay.
        setNotice((text) => (text === unchecked(solved.name) ? '' : text));
      }
      setEvents(list);
    } catch (error) {
      if (load !== loads.current) return;
      if (sessionEnded(error)) toLogin(error.message);
      else setListProblem(messageOf(error));
    }
  }

  /** Cambia la lista a la vista sin pedirla de nuevo. */
  function change(next: (list: AdminEvent[]) => AdminEvent[]) {
    changes.current += 1;
    setEvents((list) => list && next(list));
  }

  async function open() {
    setView({ name: 'cargando' });
    setEmail(readSession()?.email ?? '');
    try {
      if (!(await isAdmin())) {
        setView({ name: 'sin-permiso' });
        return;
      }
      setView({ name: 'lista' });
      await reload();
    } catch (error) {
      if (sessionEnded(error)) setView({ name: 'entrar', notice: error.message });
      else setView({ name: 'problema', message: messageOf(error) });
    }
  }

  function leave() {
    void signOut();
    toLogin('');
  }

  async function toggle(event: AdminEvent) {
    if (busy) return;
    setBusy(event.id);
    clear();
    try {
      const next = await setPublished(event, !event.published);
      change((list) => list.map((item) => (item.id === next.id ? next : item)));
      setNotice(
        next.published
          ? `«${next.name}» ya se ve en la web.`
          : `«${next.name}» quedó oculto: quien visita la web deja de verlo enseguida. ${DAILY}`,
      );
    } catch (error) {
      if (sessionEnded(error)) toLogin(error.message);
      else setFailed({ id: event.id, message: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  async function remove(event: AdminEvent) {
    if (busy) return;
    setBusy(event.id);
    clear();
    try {
      await deleteEvent(event);
      // La lista pasa el foco al evento vecino cuando este desaparece.
      change((list) => list.filter((item) => item.id !== event.id));
      setNotice(
        event.published
          ? `Borraste «${event.name}»: quien visita la web deja de verlo enseguida. ${DAILY}`
          : `Borraste «${event.name}».`,
      );
    } catch (error) {
      if (sessionEnded(error)) toLogin(error.message);
      else setFailed({ id: event.id, message: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  /** `from` es la vista del formulario que guardó. */
  function saved(next: AdminEvent, before: AdminEvent | null, from: View) {
    if (doubt.current?.id === next.id) setDoubt(null);
    change((list) => [...list.filter((item) => item.id !== next.id), next].sort(byDate));
    // Si el admin cerró la sesión mientras guardaba, la lista queda al día y la vista no cambia:
    // no lo saca del formulario que esté llenando.
    if (shown.current !== from) return;
    // Si la lista no había cargado o falló la última vez, se pide entera: con solo este evento,
    // los demás parecerían perdidos.
    if (events === null || listProblem) void reload();
    setNotice(savedNotice(next, before));
    go({ name: 'lista' });
  }

  /**
   * Sale del formulario sin un guardado confirmado. La lista se pide de nuevo: si un intento sí
   * quedó, el evento aparece y nadie lo crea dos veces.
   */
  function back() {
    go({ name: 'lista' });
    void reload();
  }

  const edit = (event: AdminEvent | null) => {
    stopCheck();
    clear();
    go({ name: 'formulario', event });
  };

  /**
   * «Agregar evento». Si un evento nuevo quedó en duda y la lista no cargó desde entonces, antes
   * se pregunta por él: si quedó, aparece en la lista en vez de crearse dos veces.
   */
  async function add() {
    const pending = doubt.current;
    if (!pending) {
      edit(null);
      return;
    }
    if (check.current) return;
    const mine = {};
    check.current = mine;
    setChecking(true);
    clear();
    try {
      const found = await findEvent(pending.id);
      if (check.current !== mine) return;
      setDoubt(null);
      if (!found) {
        edit(null);
        return;
      }
      change((list) => [...list.filter((item) => item.id !== found.id), found].sort(byDate));
      setNotice(`«${found.name}» sí quedó guardado.`);
      void reload();
    } catch (error) {
      if (check.current !== mine) return;
      if (sessionEnded(error)) toLogin(error.message);
      // Si mientras tanto cargó la lista, ya no hay duda y el aviso sobra.
      else if (doubt.current === pending) setNotice(unchecked(pending.name));
    } finally {
      if (check.current === mine) stopCheck();
    }
  }

  // Sin permiso, el botón para salir va en el cuerpo de la página.
  const inside = ['lista', 'formulario', 'problema'].includes(view.name);

  return (
    <div class="admin" ref={root}>
      <header class="admin-barra">
        {children}
        {inside && (
          <button type="button" class="secundario" onClick={leave}>
            Salir
          </button>
        )}
      </header>

      {/* Fuera de cada vista para que el lector de pantalla lo anuncie al cambiar de vista. */}
      <p class="aviso" role="status">
        {notice}
      </p>

      {!hasBackend ? (
        <section class="vista">
          <h1>Panel de eventos</h1>
          <p class="lead">El panel necesita Supabase. Mira docs/04-supabase-y-bold.md.</p>
        </section>
      ) : view.name === 'cargando' ? (
        <section class="vista">
          <h1 tabIndex={-1}>Panel de eventos</h1>
          <p class="lead">Cargando el panel…</p>
        </section>
      ) : view.name === 'inseguro' ? (
        <section class="vista">
          <h1 tabIndex={-1}>Panel de eventos</h1>
          <p class="lead seguro">Entra por {SECURE}</p>
          <p>Sin el candado de https, tu contraseña viajaría sin protección.</p>
          {/* Si el panel está dentro de otra página, el enlace la reemplaza entera. */}
          <a class="boton" href={SECURE} target="_top">
            Abrir el panel seguro
          </a>
        </section>
      ) : view.name === 'entrar' ? (
        <Login
          notice={view.notice}
          onEnter={() => {
            moved.current = true;
            void open();
          }}
        />
      ) : view.name === 'sin-permiso' ? (
        <section class="vista">
          <h1 tabIndex={-1}>Panel de eventos</h1>
          <p class="lead">{NO_PERMISSION}</p>
          {email && (
            <p>
              Entraste como <strong>{email}</strong>.
            </p>
          )}
          <button type="button" class="boton" onClick={leave}>
            Salir
          </button>
        </section>
      ) : view.name === 'problema' ? (
        <section class="vista">
          <h1 tabIndex={-1}>Panel de eventos</h1>
          <p class="error" role="alert">
            {view.message}
          </p>
          <button
            type="button"
            class="boton"
            onClick={() => {
              moved.current = true;
              void open();
            }}
          >
            Intentar de nuevo
          </button>
        </section>
      ) : view.name === 'formulario' ? (
        <EventForm
          key={view.event?.id ?? 'nuevo'}
          event={view.event}
          onSaved={(next, before) => saved(next, before, view)}
          onUnsure={(id, name) => setDoubt({ id, name, since: loads.current })}
          onCancel={back}
          onSessionEnd={toLogin}
        />
      ) : (
        <section class="vista">
          <h1 tabIndex={-1}>Eventos</h1>
          <p class="lead">
            El portafolio de eventos fitness y acordes a la marca donde ya estuvo The Quinn Co. Los
            visibles salen en la web.
          </p>
          <button
            type="button"
            id="agregar-evento"
            class="boton"
            aria-disabled={checking ? 'true' : undefined}
            onClick={() => void add()}
          >
            {checking ? 'Revisando…' : 'Agregar evento'}
          </button>
          <EventList
            events={events}
            problem={listProblem}
            busy={busy}
            failed={failed}
            fallback="agregar-evento"
            onRetry={() => void reload()}
            onEdit={edit}
            onToggle={(event) => void toggle(event)}
            onDelete={(event) => void remove(event)}
          />
          {email && (
            <p class="cuenta">
              Entraste como <strong>{email}</strong>.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
