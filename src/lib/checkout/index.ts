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
 * Modo reservado para una pasarela que reemplace a WhatsApp. Hoy el pago en línea
 * (Bold) es un medio más del pedido por WhatsApp: ver `methods.ts` y `bold.ts`.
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
