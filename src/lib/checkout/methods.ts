import type { Payment } from '../order';
import { hasBackend } from '../supabase';

/** El pago en línea se muestra solo con Supabase y la variable `PUBLIC_PAGOS_BOLD=1`. */
export const boldEnabled = hasBackend && import.meta.env.PUBLIC_PAGOS_BOLD === '1';

export type MethodId = 'credito' | 'debito' | 'pse' | 'nequi' | 'whatsapp';
export type Icon = 'tarjeta' | 'banco' | 'celular' | 'chat';

export interface Method {
  id: MethodId;
  label: string;
  detail: string;
  payment: Payment;
  icon: Icon;
}

/**
 * Las cuatro primeras abren el mismo pago de Bold: Bold no deja escoger el medio desde
 * afuera, así que allá se vuelve a elegir. La lista ayuda a saber qué se puede usar.
 */
export const METHODS: readonly Method[] = [
  {
    id: 'credito',
    label: 'Tarjeta de crédito',
    detail: 'Pago en línea con Bold',
    payment: 'bold',
    icon: 'tarjeta',
  },
  {
    id: 'debito',
    label: 'Tarjeta débito',
    detail: 'Pago en línea con Bold',
    payment: 'bold',
    icon: 'tarjeta',
  },
  {
    id: 'pse',
    label: 'PSE',
    detail: 'Desde tu cuenta de ahorros o corriente',
    payment: 'bold',
    icon: 'banco',
  },
  {
    id: 'nequi',
    label: 'Nequi',
    detail: 'Apruebas el pago en tu app',
    payment: 'bold',
    icon: 'celular',
  },
  {
    id: 'whatsapp',
    label: 'Pedir por WhatsApp',
    detail: 'Envías el pedido y acordamos el pago por chat',
    payment: 'whatsapp',
    icon: 'chat',
  },
];
