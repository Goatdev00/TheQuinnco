import type { Order } from './order';

const endpoint = import.meta.env.PUBLIC_SUPABASE_URL;
const key = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Sin las dos variables, el sitio no hace ninguna llamada. */
export const hasBackend = Boolean(endpoint && key);

const TIMEOUT = 1500;

async function rpc(name: string, body: unknown): Promise<boolean> {
  if (!endpoint || !key) return false;
  try {
    const response = await fetch(`${endpoint.replace(/\/+$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
      keepalive: true,
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** No lleva precios: la base recalcula el total con los suyos. */
export const registerOrder = (order: Order): Promise<boolean> =>
  rpc('create_order', {
    p_code: order.code,
    p_items: order.lines.map(({ sku, quantity }) => ({ sku, quantity })),
    p_name: order.customer.name,
    p_phone: order.customer.phone,
    p_city: order.customer.city,
    p_address: order.customer.address,
    p_notes: order.customer.notes,
    p_consent: true,
  });

export const subscribe = (email: string, website: string): Promise<boolean> =>
  rpc('subscribe', { p_email: email, p_consent: true, p_website: website });
