/**
 * Eventos de venta, sin proveedor. Cuando haya un ID y consentimiento, el
 * proveedor se conecta escuchando `tqc:evento` en `window`.
 */
export interface AnalyticsEvents {
  view_item: { sku: string };
  add_to_cart: { sku: string; quantity: number };
  begin_checkout: { items: number; total: number };
  order_sent: { code: string; total: number };
  add_payment_info: { method: string };
  purchase: { code: string; total: number };
}

export function track<E extends keyof AnalyticsEvents>(name: E, data: AnalyticsEvents[E]): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('tqc:evento', { detail: { name, data } }));
}
