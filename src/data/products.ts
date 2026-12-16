/**
 * Catálogo: la única fuente de precios del sitio. Precios en pesos colombianos.
 * Con `price: null` el producto entra al carrito con el precio por confirmar.
 */
export interface Product {
  sku: string;
  name: string;
  /** Presentación, como se lee junto al nombre. */
  size: string;
  price: number | null;
  /** Gramos de cereal en total. El scoop no tiene. */
  grams: number | null;
  /** Frase corta para la tienda. */
  line: string;
  /** Texto de la ficha. */
  description: string;
  /** De qué se compone, para calcular el ahorro frente a comprar suelto. */
  contains?: { sku: string; quantity: number }[];
  /** Se ofrece junto a otros productos en el carrito. */
  addOn?: boolean;
}

export const PORTION_GRAMS = 30;
export const SCOOPS_PER_PORTION = 2;
export const MAX_QUANTITY = 20;

export const products = [
  {
    sku: 'combo',
    name: 'Combo casa + contigo',
    size: '300\u00a0g + 50\u00a0g',
    price: 46_000,
    grams: 350,
    line: 'La grande se queda. La pequeña sale.',
    description:
      'La bolsa grande se queda en casa, para el desayuno, el yogur o el antojo de media tarde. La pequeña va en el bolso, y cuando se acaba la vuelves a llenar con la grande.',
    contains: [
      { sku: 'familiar-300', quantity: 1 },
      { sku: 'mini-50', quantity: 1 },
    ],
  },
  {
    sku: 'familiar-300',
    name: 'Pack familiar',
    size: '300\u00a0g',
    price: 38_000,
    grams: 300,
    line: 'El que vive en la cocina.',
    description:
      'La bolsa de la casa. Alcanza para el desayuno de varios días y para el puñado que se roba cualquiera que pase por la cocina.',
  },
  {
    sku: 'mini-50',
    name: 'Baby pack',
    size: '50\u00a0g',
    price: 9_500,
    grams: 50,
    line: 'Ideal para llevar a todas partes.',
    description:
      'La bolsa pequeña, para llevar. Tiene cierre, así que la abres, comes lo que quieras y la guardas.',
  },
  {
    sku: 'pack-7',
    name: 'Pack 7 días',
    size: '7 × 50\u00a0g',
    price: 59_800,
    grams: 350,
    line: 'Uno para cada día de la semana.',
    description:
      'Siete baby packs. Dejas uno en el carro, otro en la oficina, otro en la maleta, y todavía te quedan cuatro.',
    contains: [{ sku: 'mini-50', quantity: 7 }],
  },
  {
    sku: 'scoop',
    name: 'Scoop medidor',
    size: '2 scoops = 30\u00a0g',
    price: 4_000,
    grams: null,
    line: 'Sin báscula, sin adivinar.',
    description:
      'Dos scoops rasos son 30\u00a0g, una porción. Lo dejas dentro de la bolsa y listo.',
    addOn: true,
  },
] as const satisfies readonly Product[];

export type Sku = (typeof products)[number]['sku'];

const bySku = new Map<string, Product>(products.map((p) => [p.sku, p]));

export const isSku = (value: string): value is Sku => bySku.has(value);

export function getProduct(sku: Sku): Product {
  const product = bySku.get(sku);
  if (!product) throw new Error(`No existe el producto ${sku}`);
  return product;
}

/** Ahorro en pesos frente a comprar las piezas sueltas. `null` si no aplica o no hay ahorro. */
export function savings(product: Product): number | null {
  if (!product.contains || product.price === null) return null;
  let separate = 0;
  for (const { sku, quantity } of product.contains) {
    const price = bySku.get(sku)?.price;
    if (price == null) return null;
    separate += price * quantity;
  }
  const saved = separate - product.price;
  return saved > 0 ? saved : null;
}

/** Porciones de 30 g que salen de un producto, sin decimales. */
export const portions = (product: Product): number | null =>
  product.grams === null ? null : Math.floor(product.grams / PORTION_GRAMS);
