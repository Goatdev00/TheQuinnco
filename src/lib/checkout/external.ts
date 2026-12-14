import { site } from '@/config/site';
import type { CheckoutProvider } from './index';

/** Lleva a la tienda actual. Hoy thequinn.co no responde: revisar antes de activarlo. */
export const external: CheckoutProvider = {
  mode: 'externo',
  action: 'Comprar en la tienda',
  available: true,
  submit: () => Promise.resolve({ next: site.externalStore }),
};
