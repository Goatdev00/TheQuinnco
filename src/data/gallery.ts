import alejaMini from '@/assets/img/aleja-mini.webp';
import bowlBanano from '@/assets/img/bowl-banano.webp';
import comboCenital from '@/assets/img/combo-cenital.webp';
import comboMesa from '@/assets/img/combo-mesa.webp';
import contigo from '@/assets/img/contigo.webp';
import familiarFrasco from '@/assets/img/familiar-frasco.webp';
import familiarManos from '@/assets/img/familiar-manos.webp';
import familiarSirviendo from '@/assets/img/familiar-sirviendo.webp';
import miniScoop from '@/assets/img/mini-scoop.webp';
import minisManos from '@/assets/img/minis-manos.webp';
import scoopBowl from '@/assets/img/scoop-bowl.webp';
import scoopSolo from '@/assets/img/scoop-solo.webp';
import type { Sku } from './products';

interface Shot {
  src: ImageMetadata;
  alt: string;
}

const enBowl: Shot = {
  src: bowlBanano,
  alt: 'Las dos bolsas junto a un bowl con cereal y rodajas de banano',
};

/** Fotos de cada ficha. La primera es la principal. */
export const gallery: Record<Sku, Shot[]> = {
  combo: [
    {
      src: comboMesa,
      alt: 'La bolsa de 300 g y la de 50 g sobre una mesa mostaza, con cereal servido',
    },
    {
      src: comboCenital,
      alt: 'Las dos bolsas, un bowl con banano y una cuchara, vistos desde arriba',
    },
    enBowl,
  ],
  'familiar-300': [
    {
      src: familiarSirviendo,
      alt: 'Una mano deja caer cereal en un bowl, junto a la bolsa de 300 g',
    },
    { src: familiarManos, alt: 'Tres bolsas de 300 g en las manos' },
    {
      src: familiarFrasco,
      alt: 'La bolsa de 300 g junto a un frasco lleno de cereal, un bowl y el scoop',
    },
  ],
  'mini-50': [
    { src: contigo, alt: 'Una mano saca la bolsa de 50 g de un bolso blanco' },
    { src: alejaMini, alt: 'Aleja se sirve el cereal directo de la bolsa a la boca' },
    { src: minisManos, alt: 'Tres bolsas de 50 g en las manos' },
  ],
  'pack-7': [
    { src: minisManos, alt: 'Tres de las bolsas de 50 g en las manos' },
    { src: contigo, alt: 'Una mano saca la bolsa de 50 g de un bolso blanco' },
    { src: alejaMini, alt: 'Aleja se sirve el cereal directo de la bolsa a la boca' },
  ],
  scoop: [
    { src: scoopSolo, alt: 'Scoop medidor blanco con @thequinn_co en el mango' },
    { src: scoopBowl, alt: 'El scoop junto a un bowl con yogur y cereal' },
    { src: miniScoop, alt: 'El scoop delante de la bolsa de 50 g' },
  ],
};
