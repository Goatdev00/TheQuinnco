import { site } from '@/config/site';
import type { Product } from '@/data/products';
import { absoluteUrl } from './url';

/** Datos estructurados. Solo lo que está confirmado. */
export const organization = () => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: site.name,
  url: absoluteUrl(),
  logo: absoluteUrl('favicon.svg'),
  ...(site.instagram && { sameAs: [`https://www.instagram.com/${site.instagram}/`] }),
  ...(site.whatsapp && {
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: `+${site.whatsapp}`,
      contactType: 'sales',
      areaServed: 'CO',
      availableLanguage: 'es',
    },
  }),
});

export const productSchema = (product: Product, image: string) => ({
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: `${product.name} ${product.size}`,
  description: product.description,
  sku: product.sku,
  image: [image],
  brand: { '@type': 'Brand', name: site.name },
  ...(product.price !== null && {
    offers: {
      '@type': 'Offer',
      price: product.price,
      priceCurrency: 'COP',
      availability: 'https://schema.org/InStock',
      url: absoluteUrl(`producto/${product.sku}`),
    },
  }),
});
