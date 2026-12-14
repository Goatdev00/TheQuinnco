/**
 * Datos del negocio. Lo que está en `null` sigue pendiente y el sitio usa su
 * alternativa (ver docs/PENDIENTES.md). Cambiar un dato aquí lo cambia en todo el sitio.
 */
export type CheckoutMode = 'whatsapp' | 'externo' | 'pasarela';

interface SiteConfig {
  name: string;
  /** Con indicativo y sin signos. En `null` el sitio dice «Pedidos próximamente». */
  whatsapp: string | null;
  instagram: string | null;
  tiktok: string | null;
  checkout: CheckoutMode;
  /** Solo se usa con `checkout: 'externo'`. */
  externalStore: string;
  shipping: string;
  /**
   * `completo` dice sin azúcar añadido, sin conservantes, con proteína y fibra.
   * `neutro` describe el producto sin declaraciones nutricionales.
   */
  claims: 'completo' | 'neutro';
  legal: {
    razonSocial: string | null;
    nit: string | null;
    correo: string | null;
    actualizado: string | null;
  };
}

export const site: SiteConfig = {
  name: 'The Quinn Co',
  whatsapp: '573115859482',
  instagram: 'thequinn_co',
  tiktok: null,
  checkout: 'whatsapp',
  externalStore: 'https://thequinn.co',
  shipping: 'El envío se confirma por WhatsApp.',
  claims: 'completo',
  legal: { razonSocial: null, nit: null, correo: null, actualizado: null },
};

const promises = {
  completo: {
    hero: 'Cereal de quinoa sabor a chocolate, sin azúcar añadido y sin conservantes.',
    short: 'Sin azúcar añadido, sin conservantes, con proteína y fibra.',
    list: ['Sin azúcar añadido', 'Sin conservantes', 'Con proteína y fibra'],
    description:
      'Cereal crocante de quinoa sabor a chocolate. Sin azúcar añadido, sin conservantes, con proteína y fibra. Pídelo por WhatsApp en Colombia.',
  },
  neutro: {
    hero: 'Cereal crocante de quinoa sabor a chocolate, para el bowl, el yogur o el bolso.',
    short: 'Crocante, para el bowl, el yogur o el bolso.',
    list: ['Crocante', 'Sabor a chocolate', 'Hecho con quinoa'],
    description:
      'Cereal crocante de quinoa sabor a chocolate, en 300 g para la casa y 50 g para llevar. Pídelo por WhatsApp en Colombia.',
  },
} as const;

export const claims = promises[site.claims];
