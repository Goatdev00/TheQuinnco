/**
 * Envíos: única fuente de tarifas y tiempos. `npm run sync:products` los lleva a la base,
 * que recalcula el envío de cada pedido con estos valores; el navegador nunca los envía.
 * Sin imports: el script de sincronización lo lee directo con Node.
 */
export type Zone = 'bogota' | 'principal' | 'otra';

export interface ShippingZone {
  zone: Zone;
  label: string;
  /** Pesos. `null`: se cotiza por WhatsApp y no se puede pagar en línea hasta cotizar. */
  price: number | null;
  days: string | null;
}

export const ZONES: Record<Zone, ShippingZone> = {
  bogota: { zone: 'bogota', label: 'Bogotá', price: 10_000, days: '1 a 2 días hábiles' },
  principal: {
    zone: 'principal',
    label: 'Ciudades principales',
    price: 18_000,
    days: '2 a 3 días hábiles',
  },
  otra: { zone: 'otra', label: 'Otro municipio', price: null, days: null },
};

/** Ciudades del selector del pedido, en el orden en que se muestran. */
export const CITIES: readonly { name: string; zone: Zone }[] = [
  { name: 'Bogotá', zone: 'bogota' },
  { name: 'Medellín', zone: 'principal' },
  { name: 'Cali', zone: 'principal' },
  { name: 'Barranquilla', zone: 'principal' },
  { name: 'Cartagena', zone: 'principal' },
  { name: 'Bucaramanga', zone: 'principal' },
  { name: 'Pereira', zone: 'principal' },
  { name: 'Manizales', zone: 'principal' },
  { name: 'Cúcuta', zone: 'principal' },
];

/** Valor del selector para un municipio que no está en la lista. */
export const OTHER_TOWN = 'otro';

export const zoneOf = (city: string): Zone => CITIES.find((c) => c.name === city)?.zone ?? 'otra';
