import { persistentAtom } from '@nanostores/persistent';
import { atom, computed } from 'nanostores';
import { getProduct, isSku, MAX_QUANTITY, type Product, type Sku } from '@/data/products';
import { track } from './analytics';

export interface CartLine {
  product: Product & { sku: Sku };
  quantity: number;
  subtotal: number;
}

type CartState = Partial<Record<Sku, number>>;

/** Lo guardado pudo quedar viejo o ser editado: solo entra lo que existe y tiene precio. */
export function readCart(raw: string): CartState {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof data !== 'object' || data === null) return {};
  const clean: CartState = {};
  for (const [sku, quantity] of Object.entries(data)) {
    if (!isSku(sku) || getProduct(sku).price === null) continue;
    if (!Number.isInteger(quantity) || quantity < 1) continue;
    clean[sku] = Math.min(quantity, MAX_QUANTITY);
  }
  return clean;
}

/** Si el panel del carrito está abierto. */
export const $cartOpen = atom(false);

/** Solo SKU y cantidad. Los precios salen siempre del catálogo. */
export const $cart = persistentAtom<CartState>(
  'tqc:carrito',
  {},
  {
    encode: JSON.stringify,
    decode: readCart,
  },
);

export const $lines = computed($cart, (cart): CartLine[] =>
  (Object.entries(cart) as [Sku, number][]).map(([sku, quantity]) => {
    const product = getProduct(sku) as Product & { sku: Sku };
    return { product, quantity, subtotal: (product.price ?? 0) * quantity };
  }),
);

export const $count = computed($lines, (lines) => lines.reduce((sum, l) => sum + l.quantity, 0));
export const $total = computed($lines, (lines) => lines.reduce((sum, l) => sum + l.subtotal, 0));

export function setQuantity(sku: Sku, quantity: number): void {
  const { [sku]: _old, ...rest } = $cart.get();
  const next = Math.min(Math.trunc(quantity), MAX_QUANTITY);
  $cart.set(next < 1 ? rest : { ...$cart.get(), [sku]: next });
}

/** Devuelve `false` si el producto no tiene precio y por eso no puede entrar. */
export function addToCart(sku: Sku, quantity = 1): boolean {
  if (getProduct(sku).price === null) return false;
  setQuantity(sku, ($cart.get()[sku] ?? 0) + quantity);
  track('add_to_cart', { sku, quantity });
  return true;
}

export const clearCart = (): void => $cart.set({});
