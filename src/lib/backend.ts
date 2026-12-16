import type { Order } from './order';
import { hasBackend, rpc } from './supabase';

export { hasBackend };

/** Por WhatsApp, el registro nunca detiene la venta: si la base tarda, el pedido sigue igual. */
const TIMEOUT = 1500;

/**
 * No lleva precios: la base recalcula productos y envío con los suyos. Para pagar en línea
 * el registro es obligatorio, así que ese camino espera más (`timeout`) y sin `keepalive`.
 */
export const registerOrder = async (
  order: Order,
  { timeout = TIMEOUT, keepalive = true }: { timeout?: number; keepalive?: boolean } = {},
): Promise<boolean> =>
  (
    await rpc(
      'create_order',
      {
        p_code: order.code,
        p_items: order.lines.map(({ sku, quantity }) => ({ sku, quantity })),
        p_name: order.customer.name,
        p_phone: order.customer.phone,
        p_city: order.customer.city,
        p_address: order.customer.address,
        p_notes: order.customer.notes,
        p_consent: true,
        p_zone: order.customer.zone,
        p_payment: order.payment,
      },
      { timeout, keepalive },
    )
  ).ok;

/** Estado del pago de un intento en Bold. `null`: no se sabe (sin base o sin respuesta). */
export type PaymentStatus = 'pendiente' | 'pagado' | 'rechazado' | 'anulado';

/** La página de gracias pregunta seguido: una consulta lenta no debe frenar la siguiente. */
const STATUS_TIMEOUT = 4000;

export async function paymentStatus(reference: string): Promise<PaymentStatus | null> {
  const reply = await rpc<string | null>(
    'payment_status',
    { p_reference: reference },
    { timeout: STATUS_TIMEOUT },
  );
  const value = reply.ok ? reply.data : null;
  return value === 'pendiente' || value === 'pagado' || value === 'rechazado' || value === 'anulado'
    ? value
    : null;
}

export const subscribe = async (email: string, website: string): Promise<boolean> =>
  (
    await rpc(
      'subscribe',
      { p_email: email, p_consent: true, p_website: website },
      { timeout: TIMEOUT, keepalive: true },
    )
  ).ok;
