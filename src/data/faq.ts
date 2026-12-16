import { boldEnabled } from '@/lib/checkout/methods';
import { shippingRates } from '@/lib/shipping';

export interface Question {
  q: string;
  a: string;
}

/** Solo información confirmada por la marca. Envíos y pagos salen de su propia fuente. */
export const faq: Question[] = [
  {
    q: '¿Tiene azúcar?',
    a: 'No tiene azúcar añadido. Para endulzar nuestro cereal utilizamos alulosa y monk fruit. La alulosa aporta una pequeña cantidad de calorías, mientras que el monk fruit ofrece un dulzor intenso en pequeñas cantidades.',
  },
  {
    q: '¿Qué ingredientes tiene?',
    a: 'Quinoa, cocoa, alulosa y monkfruit, esencia de vainilla, aceite de aguacate, café instantáneo y sal. La tabla nutricional completa está en la página de cada bolsa.',
  },
  {
    q: '¿Sabe a quinoa?',
    a: 'Es quinoa y sabe a chocolate. Es crocante y viene en racimos pequeños.',
  },
  {
    q: '¿Qué tamaños hay?',
    a: 'Dos: la bolsa de 300\u00a0g, para la casa, y la de 50\u00a0g, para llevar. También puedes pedir siete de 50\u00a0g juntas, o una de cada una en el combo.',
  },
  {
    q: '¿Cuánto es una porción?',
    a: 'Dos scoops, que son 30\u00a0g. El scoop se compra aparte.',
  },
  {
    q: '¿Con qué lo puedo acompañar?',
    a: 'Agrégalo a tu yogur favorito, acompáñalo con fruta fresca o prepárate un bowl con leche. También puedes disfrutarlo solito como snack crocante.',
  },
  {
    q: '¿Puedo rellenar la bolsa pequeña?',
    a: 'Sí, para eso está el cierre. Guárdala cuando se acabe y vuelve a llenarla con el cereal de la bolsa grande.',
  },
  {
    q: '¿Cómo pido?',
    a: boldEnabled
      ? 'Armas el carrito aquí, escribes tus datos y eliges cómo pagar: en línea con Bold (tarjeta de crédito, tarjeta débito, PSE o Nequi) o por WhatsApp, donde acordamos el pago.'
      : 'Armas el carrito aquí y el pedido se envía por WhatsApp. Por ahí acordamos el pago.',
  },
  {
    q: '¿Cuánto cuesta el envío?',
    a: `Enviamos a todo Colombia y el envío se paga aparte. ${shippingRates}`,
  },
];
