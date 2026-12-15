import type { Sku } from './products';

/**
 * Copia de la etiqueta oficial (THE QUINN CO ETIQUETA v2). No se redondea ni se completa:
 * si la etiqueta cambia, se cambia aquí. Solo se corrigieron tildes.
 */
export const PORTION = '30 g';

export interface NutritionRow {
  name: string;
  per100: string;
  perPortion: string;
  /** Se destaca, como en la tabla impresa. */
  strong?: boolean;
}

export const calories = { per100: '289', perPortion: '87' };

export const nutrition: NutritionRow[] = [
  { name: 'Grasa total', per100: '5,3 g', perPortion: '1,7 g' },
  { name: 'Grasa saturada', per100: '0,7 g', perPortion: '0,2 g', strong: true },
  { name: 'Grasa monoinsaturada', per100: '1,5 g', perPortion: '0,5 g' },
  { name: 'Grasa poliinsaturada', per100: '0,3 g', perPortion: '0,1 g' },
  { name: 'Grasa trans', per100: '0 mg', perPortion: '0 mg', strong: true },
  { name: 'Colesterol', per100: '0 mg', perPortion: '0 mg' },
  { name: 'Carbohidratos totales', per100: '52 g', perPortion: '15,6 g' },
  { name: 'Fibra dietaria', per100: '4,7 g', perPortion: '1,4 g' },
  { name: 'Azúcares totales', per100: '0,4 g', perPortion: '0,1 g' },
  { name: 'Azúcares añadidos', per100: '0 g', perPortion: '0 g', strong: true },
  { name: 'Proteína', per100: '11 g', perPortion: '3,3 g' },
  { name: 'Sodio', per100: '254 mg', perPortion: '76 mg', strong: true },
  { name: 'Vitamina A', per100: '0,71 µg ER', perPortion: '0,21 µg ER' },
  { name: 'Vitamina D', per100: '0,00 µg ER', perPortion: '0,00 µg ER' },
  { name: 'Hierro', per100: '6,6 mg', perPortion: '1,98 mg' },
  { name: 'Calcio', per100: '47,7 mg', perPortion: '14,30 mg' },
  { name: 'Zinc', per100: '2,2 mg', perPortion: '0,65 mg' },
];

/** En el orden de la etiqueta, de mayor a menor. */
export const ingredients = [
  { name: 'Quinoa', share: '71,12 %' },
  { name: 'Cocoa', share: '12,93 %' },
  { name: 'Alulosa y monkfruit', share: '8,62 %' },
  { name: 'Esencia de vainilla', share: '3,23 %' },
  { name: 'Aceite de aguacate', share: '2,16 %' },
  { name: 'Café instantáneo', share: '1,29 %' },
  { name: 'Sal', share: '0,65 %' },
];

export const storage =
  'Conservar en un lugar fresco, seco y protegido de la luz. Cerrar bien después de abierto.';

/** Porciones por envase, como las dice cada etiqueta. */
export const portionsPerPack: Partial<Record<Sku, string>> = {
  'familiar-300': '10',
  'mini-50': 'Aprox. 1,7',
  'pack-7': 'Aprox. 1,7 en cada bolsa',
  combo: '10 en la de 300 g y aprox. 1,7 en la de 50 g',
};
