/**
 * Piezas de formulario del panel, con la misma validación accesible del checkout:
 * el error queda atado al campo con `aria-describedby` y el campo se marca inválido.
 */

/** Atributos ARIA de un campo. Lee primero el error y luego las ayudas que tenga. */
export function describe(id: string, error: string | undefined, ...notes: string[]) {
  const ids = [error ? `${id}-error` : '', ...notes].filter(Boolean).join(' ');
  return {
    'aria-invalid': error ? ('true' as const) : undefined,
    'aria-describedby': ids || undefined,
  };
}

export function FieldError({ id, error }: { id: string; error: string | undefined }) {
  if (!error) return null;
  return (
    <p class="error" id={`${id}-error`}>
      {error}
    </p>
  );
}
