import { site, type CheckoutMode } from '@/config/site';
import type { Order } from '../order';
import { external } from './external';
import { whatsapp } from './whatsapp';

/** Cada forma de cobro recibe el pedido y dice a dónde sigue la compra. */
export interface CheckoutProvider {
  readonly mode: CheckoutMode;
  /** Texto del botón que envía el formulario. */
  readonly action: string;
  readonly available: boolean;
  submit(order: Order): Promise<{ next: string }>;
}

/**
 * La pasarela se construye cuando la marca elija proveedor. La firma de
 * integridad, los webhooks y el recálculo del valor van en el servidor
 * (Supabase Edge Functions), nunca en el navegador.
 */
const gateway: CheckoutProvider = {
  mode: 'pasarela',
  action: 'Pagar',
  available: false,
  submit: () => Promise.reject(new Error('La pasarela de pagos aún no está configurada.')),
};

const providers: Record<CheckoutMode, CheckoutProvider> = {
  whatsapp,
  externo: external,
  pasarela: gateway,
};

export const checkout = providers[site.checkout];
