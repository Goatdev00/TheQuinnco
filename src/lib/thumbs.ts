import { getImage } from 'astro:assets';
import combo from '@/assets/img/recortes/combo.webp';
import familiar from '@/assets/img/recortes/familiar.webp';
import mini from '@/assets/img/recortes/mini.webp';
import pack7 from '@/assets/img/recortes/pack-7.webp';
import scoop from '@/assets/img/recortes/scoop.webp';
import type { Sku } from '@/data/products';

/** Recorte de cada producto, para la tienda, el carrito y el pedido. */
export const cutouts: Record<Sku, ImageMetadata> = {
  combo,
  'familiar-300': familiar,
  'mini-50': mini,
  'pack-7': pack7,
  scoop,
};

/** Miniaturas de 144 px, listas para pasar a las islas. */
export async function getThumbs(): Promise<Record<Sku, string>> {
  const entries = await Promise.all(
    Object.entries(cutouts).map(async ([sku, src]) => {
      const scale = Math.min(1, 144 / Math.max(src.width, src.height));
      const image = await getImage({ src, width: Math.round(src.width * scale), format: 'webp' });
      return [sku, image.src] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<Sku, string>;
}
