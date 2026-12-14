import { site } from '@/config/site';
import type { CartLine } from './cart';
import { formatSubtotal, formatTotal } from './money';

export interface Customer {
  name: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
}

export interface Order {
  code: string;
  customer: Customer;
  lines: { sku: string; name: string; size: string; quantity: number; subtotal: number | null }[];
  /** Suma de lo que ya tiene precio. */
  total: number;
}

// Sin 0/O, 1/I/L: el código se dicta por teléfono.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function createCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `TQC-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')}`;
}

export function buildOrder(customer: Customer, lines: CartLine[]): Order {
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
  };
}

export function orderMessage(order: Order): string {
  const { customer: c } = order;
  const total = formatTotal(order.lines);
  return [
    'Hola, quiero hacer este pedido:',
    `Código: ${order.code}`,
    '',
    ...order.lines.map((l) => `${l.quantity} × ${l.name} (${l.size}): ${formatSubtotal(l)}`),
    '',
    `${total.label}: ${total.value}`,
    `Envío: ${site.shipping}`,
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
    return order?.code && Array.isArray(order.lines) ? order : null;
  } catch {
    return null;
  }
}
