import type { Zone } from '@/data/shipping';
import type { CartLine } from './cart';
import { formatCOP, formatSubtotal, formatTotal } from './money';
import { shippingTo } from './shipping';

export interface Customer {
  name: string;
  phone: string;
  /** La ciudad elegida o el municipio escrito. */
  city: string;
  zone: Zone;
  address: string;
  notes: string;
}

export type Payment = 'whatsapp' | 'bold';

export interface Order {
  code: string;
  customer: Customer;
  lines: { sku: string; name: string; size: string; quantity: number; subtotal: number | null }[];
  /** Suma de lo que ya tiene precio, sin envío. */
  total: number;
  /** Pesos. `null`: se cotiza por WhatsApp. */
  shipping: number | null;
  payment: Payment;
  /** Medio marcado en la lista, por ejemplo «PSE». En Bold se vuelve a elegir. */
  method: string;
  /** Referencia del último intento de pago en Bold. */
  reference?: string;
  /** Bold ya confirmó el pago. Si se pide lo mismo otra vez, es un pedido nuevo. */
  paid?: boolean;
}

// Sin 0/O, 1/I/L: el código se dicta por teléfono.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function createCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `TQC-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')}`;
}

export function buildOrder(
  customer: Customer,
  lines: CartLine[],
  payment: Payment = 'whatsapp',
  method = 'WhatsApp',
): Order {
  return {
    code: createCode(),
    customer,
    lines: lines.map(({ product, quantity, subtotal }) => ({
      sku: product.sku,
      name: product.name,
      size: product.size,
      quantity,
      subtotal,
    })),
    total: lines.reduce((sum, l) => sum + (l.subtotal ?? 0), 0),
    shipping: shippingTo(customer.zone, customer.city).price,
    payment,
    method,
  };
}

/** Productos más envío, si los dos tienen precio. */
export function amountDue(order: Order): number | null {
  const known = order.lines.every((l) => l.subtotal !== null);
  return known && order.shipping !== null ? order.total + order.shipping : null;
}

/** El pago que se lee en el mensaje, según cómo terminó. */
export type PaymentNote = 'por-whatsapp' | 'aprobado' | 'pendiente' | 'anulado';

export function orderMessage(order: Order, note: PaymentNote = 'por-whatsapp'): string {
  const { customer: c } = order;
  const products = formatTotal(order.lines, 'Productos');
  const due = amountDue(order);
  // Sin el medio: en Bold se vuelve a elegir y pudo ser otro que el marcado en la lista.
  const online = (state: string) =>
    `Pago: en línea con Bold, ${state}. Referencia: ${order.reference ?? ''}`;
  const payment = {
    'por-whatsapp': 'Pago: lo acordamos por aquí.',
    aprobado: online('aprobado'),
    pendiente: online('por confirmar'),
    anulado: online('anulado'),
  }[note];
  return [
    'Hola, quiero hacer este pedido:',
    `Código: ${order.code}`,
    '',
    ...order.lines.map((l) => `${l.quantity} × ${l.name} (${l.size}): ${formatSubtotal(l)}`),
    '',
    `${products.label}: ${products.value}`,
    shippingTo(c.zone, c.city).text,
    ...(due === null ? [] : [`Total con envío: ${formatCOP(due)}`]),
    payment,
    '',
    `Nombre: ${c.name}`,
    `Celular: ${c.phone}`,
    `Ciudad: ${c.city}`,
    `Dirección: ${c.address}`,
    ...(c.notes ? [`Notas: ${c.notes}`] : []),
  ].join('\n');
}

const KEY = 'tqc:pedido';

/** El resumen vive en la pestaña y se borra al cerrarla. */
export const saveOrder = (order: Order): void => sessionStorage.setItem(KEY, JSON.stringify(order));

export function loadOrder(): Order | null {
  try {
    const order = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Order | null;
    return order?.code && Array.isArray(order.lines) && order.customer?.zone ? order : null;
  } catch {
    return null;
  }
}
