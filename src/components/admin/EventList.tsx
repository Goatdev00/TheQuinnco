import { useEffect, useRef, useState } from 'preact/hooks';
import { formatDate, photoUrl, type AdminEvent } from '@/lib/admin';

interface Props {
  events: AdminEvent[] | null;
  /** Por qué no se pudo cargar la lista. */
  problem: string;
  /** Evento con un cambio en curso. */
  busy: string | null;
  /** El último cambio que falló, para mostrarlo junto a su evento. */
  failed: { id: string; message: string } | null;
  /** Lo que recibe el foco si se borra el último evento. */
  fallback: string;
  onRetry: () => void;
  onEdit: (event: AdminEvent) => void;
  onToggle: (event: AdminEvent) => void;
  onDelete: (event: AdminEvent) => void;
}

export default function EventList({
  events,
  problem,
  busy,
  failed,
  fallback,
  onRetry,
  onEdit,
  onToggle,
  onDelete,
}: Props) {
  /** Evento que pide confirmar el borrado. */
  const [asking, setAsking] = useState<string | null>(null);
  /** Elemento que debe recibir el foco después de pintar. */
  const focus = useRef<string | null>(null);
  /** Vecino que recibe el foco cuando el evento borrado desaparece. */
  const next = useRef<string | null>(null);

  useEffect(() => {
    if (asking && events && !events.some((event) => event.id === asking)) {
      setAsking(null);
      focus.current = next.current ? `editar-${next.current}` : fallback;
    }
    if (!focus.current) return;
    document.getElementById(focus.current)?.focus();
    focus.current = null;
  });

  // Si falla una carga, la lista que había sigue a la vista debajo del aviso.
  const trouble = problem ? (
    <div class="vacio">
      <p class="error">{problem}</p>
      <button type="button" class="secundario" onClick={onRetry}>
        Intentar de nuevo
      </button>
    </div>
  ) : null;

  if (!events) return trouble ?? <p class="vacio">Cargando los eventos…</p>;

  // Si la carga falló, no se sabe si hay eventos: decir que no hay invitaría a crearlos otra vez.
  if (events.length === 0)
    return (
      trouble ?? (
        <p class="vacio lead">
          Todavía no hay eventos. Agrega el primero con una foto de la marca en ese evento.
        </p>
      )
    );

  const ask = (id: string | null, target: string) => {
    focus.current = target;
    setAsking(id);
  };

  return (
    <>
      {trouble}
      <ul class="eventos">
        {events.map((event, index) => {
          const { id, name } = event;
          const working = busy === id;
          const disabled = working ? ('true' as const) : undefined;
          // Cada botón dice de qué evento es, aunque en pantalla solo se lea la acción.
          const which = () => <span class="oculto"> {name}</span>;
          return (
            <li key={id} class="evento" aria-busy={disabled}>
              <img
                src={photoUrl(event.photo_small)}
                alt={event.photo_alt}
                width={event.photo_width}
                height={event.photo_height}
                loading="lazy"
                decoding="async"
              />
              <div class="evento-datos">
                <h2>{name}</h2>
                <p class="evento-meta">
                  {event.city} · <span>{formatDate(event.event_date)}</span>
                </p>
                <p class="estado" data-visible={event.published ? 'si' : 'no'}>
                  {event.published ? 'Visible en la web' : 'Oculto'}
                </p>
              </div>
              {asking === id ? (
                <div class="confirma" role="group" aria-labelledby={`pregunta-${id}`}>
                  <p id={`pregunta-${id}`}>
                    ¿Borrar «{name}»? También se borran sus fotos. No se puede deshacer.
                  </p>
                  <div class="acciones">
                    <button
                      type="button"
                      class="secundario peligro"
                      aria-disabled={disabled}
                      onClick={() => {
                        if (working) return;
                        next.current = (events[index + 1] ?? events[index - 1])?.id ?? null;
                        onDelete(event);
                      }}
                    >
                      {working ? 'Borrando…' : 'Sí, borrar'}
                    </button>
                    <button
                      type="button"
                      id={`cancelar-${id}`}
                      class="secundario"
                      aria-disabled={disabled}
                      onClick={() => !working && ask(null, `borrar-${id}`)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div class="acciones">
                  <button
                    type="button"
                    id={`editar-${id}`}
                    class="secundario"
                    aria-disabled={disabled}
                    onClick={() => !working && onEdit(event)}
                  >
                    Editar{which()}
                  </button>
                  <button
                    type="button"
                    class="secundario"
                    aria-disabled={disabled}
                    onClick={() => !working && onToggle(event)}
                  >
                    {event.published ? 'Ocultar' : 'Mostrar'}
                    {which()}
                  </button>
                  <button
                    type="button"
                    id={`borrar-${id}`}
                    class="secundario"
                    aria-disabled={disabled}
                    onClick={() => !working && ask(id, `cancelar-${id}`)}
                  >
                    Borrar{which()}
                  </button>
                </div>
              )}
              <p class="error evento-error" role="alert">
                {failed?.id === id ? failed.message : ''}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
