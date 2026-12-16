/**
 * Quien paga en Bold puede cerrar la pestaña sin volver a /gracias/. El último pago abierto
 * queda anotado en este navegador (referencia y productos, sin datos personales). En la
 * siguiente visita se revisa: si quedó pagado, lo pagado sale del carrito y lo que se agregó
 * después se queda. Lo pueden saldar el carrito de cualquier pestaña y /gracias/, pero cada
 * pago se resta una sola vez: queda anotado como saldado. Bold vence cada intento a las 24
 * horas, y ahí se borra la nota.
 */
import { paymentStatus } from '../backend';
import { subtractFromCart } from '../cart';
import { loadOrder, saveOrder } from '../order';

const KEY = 'tqc:pago';
/** Referencias de los últimos pagos que ya salieron del carrito. */
const SETTLED_KEY = 'tqc:pago-saldado';
const DAY = 24 * 60 * 60 * 1000;

interface Note {
  reference: string;
  /** Los productos del pedido que se cobra, como los deja `print`. */
  cart: string;
  at: number;
}

/** Un producto y su cantidad, del carrito o de un pedido. */
export interface Item {
  sku: string;
  quantity: number;
}

/** Productos y cantidades como texto estable: mismo contenido, mismo texto. */
const print = (items: [string, number | undefined][]): string =>
  JSON.stringify(items.filter(([, quantity]) => quantity).sort(([a], [b]) => a.localeCompare(b)));

const linesPrint = (lines: readonly Item[]): string =>
  print(lines.map(({ sku, quantity }) => [sku, quantity]));

/** Anota el pago que se abre con los productos del pedido, no con el carrito de este momento. */
export function notePayment(reference: string, lines: readonly Item[]): void {
  try {
    const note: Note = { reference, cart: linesPrint(lines), at: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(note));
  } catch {
    // Sin almacenamiento, /gracias/ resta lo del pedido guardado en la pestaña.
  }
}

function forgetPayment(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nada que borrar.
  }
}

function readNote(): Note | null {
  try {
    const note = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Note> | null;
    return typeof note?.reference === 'string' &&
      typeof note.cart === 'string' &&
      typeof note.at === 'number'
      ? (note as Note)
      : null;
  } catch {
    return null;
  }
}

/** La referencia del pago anotado, que aún no sale del carrito. `null` si no hay. */
export const notedReference = (): string | null => readNote()?.reference ?? null;

/** Los productos de la nota. Si el texto no se entiende, ninguno. */
function noteItems(note: Note): Item[] {
  try {
    const items: unknown = JSON.parse(note.cart);
    if (!Array.isArray(items)) return [];
    return items.flatMap((item: unknown) =>
      Array.isArray(item) && typeof item[0] === 'string' && Number.isInteger(item[1])
        ? [{ sku: item[0], quantity: item[1] as number }]
        : [],
    );
  } catch {
    return [];
  }
}

function readSettled(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SETTLED_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** Si ese pago ya salió del carrito, en esta pestaña o en otra. */
export const isSettled = (reference: string): boolean => readSettled().includes(reference);

/** Ese pago ya salió del carrito. Se guardan los últimos diez. */
function markSettled(reference: string): void {
  try {
    const list = [reference, ...readSettled().filter((item) => item !== reference)].slice(0, 10);
    localStorage.setItem(SETTLED_KEY, JSON.stringify(list));
  } catch {
    // Sin almacenamiento no queda la marca.
  }
}

/** Si el pedido de esta pestaña es el de ese pago, queda como pagado: no se cobra otra vez. */
function markPaid(reference: string): void {
  try {
    const saved = loadOrder();
    if (saved && !saved.paid && reference.startsWith(`${saved.code}-`))
      saveOrder({ ...saved, paid: true });
  } catch {
    // Sin almacenamiento de la pestaña no hay pedido guardado que marcar.
  }
}

/**
 * El pago de esa referencia quedó aprobado: lo pagado sale del carrito, producto por producto,
 * y lo que se agregó después se queda. Lo pagado es lo de la nota, si es de esa referencia; sin
 * nota, lo del pedido (`lines`). La nota de otro pago no se toca: sigue esperando su respuesta.
 * Un pago ya saldado no se resta otra vez: el carrito corre esto al abrir cualquier página, y
 * después /gracias/ lo repite con `lines`.
 */
export function settleReference(reference: string, lines?: readonly Item[]): void {
  markPaid(reference);
  const note = readNote();
  if (note && note.reference !== reference) return;
  const items = note ? noteItems(note) : (lines ?? []);
  if (items.length > 0 && !isSettled(reference)) {
    markSettled(reference);
    subtractFromCart(items);
  }
  if (note) forgetPayment();
}

/** Revisa el pago anotado, si hay uno. Nunca lanza. */
export async function settlePayment(): Promise<void> {
  const note = readNote();
  if (!note) return;
  if (Date.now() - note.at > DAY) return forgetPayment();
  const status = await paymentStatus(note.reference);
  // Mientras se preguntaba, otra pestaña o /gracias/ pudo cerrar esta nota o abrir otra:
  // `settleReference` vuelve a leerla.
  if (status === 'pagado') settleReference(note.reference);
  else if (status === 'anulado' && readNote()?.reference === note.reference) forgetPayment();
}
