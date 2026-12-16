/**
 * Pago en línea con Bold (Botón de pagos, modo redirección). El navegador solo manda el
 * código del pedido y el celular: la Edge Function `bold-checkout` busca el pedido en la
 * base, calcula el valor con los precios de allá y firma. La llave secreta nunca sale de
 * Supabase. Bold confirma el pago al webhook; la vuelta a /gracias/ solo sirve para mostrar.
 */
import { paymentStatus, registerOrder } from '../backend';
import { loadOrder, saveOrder, type Order } from '../order';
import { edge } from '../supabase';
import { absoluteUrl, url } from '../url';
import { isSettled, notedReference, notePayment, settleReference } from './pending';

const LIBRARY = 'https://checkout.bold.co/library/boldPaymentButton.js';

interface BoldSession {
  orderId: string;
  amount: string;
  currency: string;
  integritySignature: string;
  apiKey: string;
  description: string;
}

type BoldCheckoutConstructor = new (config: Record<string, string>) => { open(): void };

declare global {
  interface Window {
    BoldCheckout?: BoldCheckoutConstructor;
  }
}

/**
 * `problem` es la clave de error de `bold-checkout` (`datos`, `pedido`, `no_pagable`,
 * `intentos`, `configuracion`, `base`) o una de aquí: `registro` (la base no guardó el
 * pedido), `red` (sin respuesta) y `libreria` (no cargó el pago de Bold).
 */
export class BoldError extends Error {
  constructor(readonly problem: string) {
    super(`Pago en línea: ${problem}`);
  }
}

/**
 * Lo que se le dice a quien compra. Siempre queda el camino de WhatsApp. El tope de intentos
 * es por pedido y no vence con el tiempo: esperar no sirve.
 */
export const boldProblem = (error: unknown): string =>
  error instanceof BoldError && error.problem === 'intentos'
    ? 'Este pedido ya tuvo muchos intentos de pago. Pídelo por WhatsApp.'
    : 'No pudimos abrir el pago en línea. Intenta de nuevo o pide por WhatsApp.';

/** Carga la librería de Bold una sola vez. Bold no avisa cuando está lista: se espera la clase. */
function library(timeout = 12_000): Promise<BoldCheckoutConstructor> {
  if (window.BoldCheckout) return Promise.resolve(window.BoldCheckout);
  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${LIBRARY}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = LIBRARY;
      script.async = true;
      document.head.append(script);
    }
    let failed = false;
    script.addEventListener('error', () => (failed = true), { once: true });
    const started = performance.now();
    const check = () => {
      if (window.BoldCheckout) resolve(window.BoldCheckout);
      else if (failed || performance.now() - started > timeout) {
        // Sin el script, el próximo intento lo vuelve a pedir.
        script?.remove();
        reject(new BoldError('libreria'));
      } else window.setTimeout(check, 100);
    };
    check();
  });
}

/**
 * Bold solo acepta direcciones https para volver (con http responde BTN-001). En el
 * computador (http://localhost) va la del sitio publicado; si tampoco es https, ninguna.
 */
function returnUrl(path: string): string | null {
  const here = new URL(url(path), window.location.href).href;
  if (here.startsWith('https://')) return here;
  const published = absoluteUrl(path);
  return published.startsWith('https://') ? published : null;
}

/** Pide un intento nuevo al servidor y lleva a Bold. Si algo falla, lanza `BoldError`. */
async function open(order: Order): Promise<void> {
  // Primero la librería: si no carga, no se gasta uno de los intentos del pedido.
  const BoldCheckout = await library();
  const reply = await edge<Partial<BoldSession> & { error?: string }>(
    'bold-checkout',
    { code: order.code, phone: order.customer.phone },
    { timeout: 12_000 },
  );
  const session = reply.data;
  if (
    !reply.ok ||
    !session?.orderId ||
    !session.amount ||
    !session.currency ||
    !session.integritySignature ||
    !session.apiKey ||
    !session.description
  ) {
    throw new BoldError(session?.error ?? (reply.status ? 'base' : 'red'));
  }
  // La página de gracias lee el pedido al volver de Bold, en la misma pestaña.
  saveOrder({ ...order, reference: session.orderId });
  notePayment(session.orderId, order.lines);
  const { customer } = order;
  const redirectionUrl = returnUrl('gracias');
  const originUrl = returnUrl('checkout');
  new BoldCheckout({
    orderId: session.orderId,
    currency: session.currency,
    amount: session.amount,
    apiKey: session.apiKey,
    integritySignature: session.integritySignature,
    description: session.description,
    ...(redirectionUrl ? { redirectionUrl } : {}),
    ...(originUrl ? { originUrl } : {}),
    customerData: JSON.stringify({
      fullName: customer.name,
      phone: customer.phone,
      dialCode: '+57',
    }),
    billingAddress: JSON.stringify({
      address: customer.address,
      city: customer.city,
      country: 'CO',
    }),
  }).open();
}

const CUSTOMER_KEYS = ['name', 'phone', 'city', 'zone', 'address', 'notes'] as const;

/** Los productos y sus cantidades, en cualquier orden. */
const linesKey = (order: Order): string =>
  order.lines
    .map(({ sku, quantity }) => `${sku}:${quantity}`)
    .sort()
    .join(',');

const sameLines = (a: Order, b: Order): boolean => linesKey(a) === linesKey(b);

/** Mismos datos y mismo carrito. */
const sameOrder = (a: Order, b: Order): boolean =>
  CUSTOMER_KEYS.every((key) => a.customer[key] === b.customer[key]) && sameLines(a, b);

/** Ya está pagado: no se cobra otra vez. Lo pagado sale del carrito y se muestra el pago. */
function showPaid(reference: string, order: Order): void {
  settleReference(reference, order.lines);
  window.location.assign(url(`gracias?bold-order-id=${reference}`));
}

/**
 * Registra el pedido (sin él no hay qué cobrar) y abre Bold. Si en esta pestaña ya se creó
 * el mismo pedido, abre otro intento de ese: reintentar, o volver de Bold y pagar otra vez,
 * no duplica pedidos. Si ese pedido ya quedó pagado, no lo cobra otra vez: muestra el pago.
 */
export async function payOnline(draft: Order): Promise<void> {
  const saved = loadOrder();
  const unpaid = saved?.payment === 'bold' && !saved.paid ? saved : null;
  const reference = unpaid?.reference;
  // Volver de Bold con Atrás deja el carrito lleno aunque el pago haya pasado. Se pregunta
  // aunque los datos cambien: al volver, el formulario puede quedar vacío y escribirlo de
  // nuevo cambia algo.
  const status = reference ? await paymentStatus(reference) : null;
  if (unpaid && reference && status === 'pagado') {
    // Un pago reciente que aún no sale del carrito, o los mismos productos de un pago que nadie
    // ha saldado: no se cobra otra vez.
    if (notedReference() === reference || (sameLines(unpaid, draft) && !isSettled(reference)))
      return showPaid(reference, unpaid);
    // Un pago que ya salió del carrito, en otra pestaña, o uno viejo: lo de ahora es otra compra.
    saveOrder({ ...unpaid, paid: true });
  } else if (unpaid && sameOrder(unpaid, draft)) {
    try {
      return await open({ ...unpaid, method: draft.method });
    } catch (error) {
      // No encontrado, vencido o anulado: va como pedido nuevo. Cualquier otro error se muestra.
      if (!(error instanceof BoldError) || !['pedido', 'no_pagable'].includes(error.problem))
        throw error;
      // «No se puede pagar» puede ser un pago que acaba de pasar. Sin confirmarlo con la base,
      // no se crea otro pedido.
      if (error.problem === 'no_pagable' && reference) {
        const again = await paymentStatus(reference);
        if (again === 'pagado') return showPaid(reference, unpaid);
        if (again === null) throw error;
      }
    }
  }
  if (!(await registerOrder(draft, { timeout: 10_000, keepalive: false })))
    throw new BoldError('registro');
  // Guardado ya, para que un reintento use este mismo pedido aunque Bold no abra.
  saveOrder(draft);
  await open(draft);
}

/** Otro intento del mismo pedido, desde la página de gracias. */
export const payAgain = (order: Order): Promise<void> => open(order);

/** El código del pedido dentro de una referencia de Bold (`TQC-XXXXXX-abcd1234-p`). */
export const codeOf = (reference: string): string | null =>
  /^(TQC-[A-Z0-9]{6})-[a-z0-9]{8}-p$/.exec(reference)?.[1] ?? null;
