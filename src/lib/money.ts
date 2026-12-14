const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** `38000` → `$ 38.000` */
export const formatCOP = (value: number): string => cop.format(value);
