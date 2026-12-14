import { site } from '@/config/site';
import { registerOrder } from '../backend';
import { saveOrder } from '../order';
import { url } from '../url';
import type { CheckoutProvider } from './index';

export const whatsapp: CheckoutProvider = {
  mode: 'whatsapp',
  action: 'Enviar pedido por WhatsApp',
  available: site.whatsapp !== null,
  async submit(order) {
    // El registro es opcional y nunca detiene la venta.
    await registerOrder(order);
    saveOrder(order);
    return { next: url('gracias') };
  },
};
