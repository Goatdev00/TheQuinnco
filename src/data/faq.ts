export interface Question {
  q: string;
  a: string;
}

/** Solo información confirmada por la marca. */
export const faq: Question[] = [
  {
    q: '¿Tiene azúcar?',
    a: 'No lleva azúcar añadido. Lo endulzan la alulosa y el monkfruit, que son edulcorantes, y por eso la bolsa tiene el sello «Contiene edulcorantes» en el frente.',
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
    a: 'Dos: la bolsa de 300 g, para la casa, y la de 50 g, para llevar. También puedes pedir siete de 50 g juntas, o una de cada una en el combo.',
  },
  {
    q: '¿Cuánto es una porción?',
    a: 'Dos scoops, que son 30 g. El scoop se compra aparte.',
  },
  {
    q: '¿Con qué lo como?',
    a: 'Con leche, con yogur, encima de fruta o solo, directo de la bolsa.',
  },
  {
    q: '¿Puedo rellenar la bolsa pequeña?',
    a: 'Sí, para eso está el cierre. Guárdala cuando se acabe y vuelve a llenarla con el cereal de la bolsa grande.',
  },
  {
    q: '¿Cómo pido?',
    a: 'Armas el carrito aquí y el pedido se envía por WhatsApp. Por ahí confirmamos el envío y el pago.',
  },
];
