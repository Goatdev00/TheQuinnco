const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** `38000` → `$ 38.000` */
export const formatCOP = (value: number): string => cop.format(value);

type Priced = { subtotal: number | null };

export const formatSubtotal = ({ subtotal }: Priced): string =>
  subtotal === null ? 'Por confirmar' : formatCOP(subtotal);

/** Suma lo que tiene precio. Si algo falta por confirmar, el total lo dice. */
export function formatTotal(
  lines: readonly Priced[],
  name = 'Total',
): { label: string; value: string } {
  const known = lines.flatMap(({ subtotal }) => subtotal ?? []);
  return {
    label: known.length > 0 && known.length < lines.length ? `${name} parcial` : name,
    value: known.length > 0 ? formatCOP(known.reduce((sum, n) => sum + n, 0)) : 'Por confirmar',
  };
}
