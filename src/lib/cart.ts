import { persistentAtom } from '@nanostores/persistent';
import { atom, computed } from 'nanostores';
import { site } from '@/config/site';
import { getProduct, isSku, MAX_QUANTITY, type Product, type Sku } from '@/data/products';
import { track } from './analytics';

export interface CartLine {
  product: Product & { sku: Sku };
  quantity: number;
  /** `null`: el precio está por confirmar. */
  subtotal: number | null;
}

type CartState = Partial<Record<Sku, number>>;

/** Por WhatsApp se puede pedir algo con el precio por confirmar. Para cobrar en línea, no. */
export const canOrder = (sku: Sku): boolean =>
  site.checkout === 'whatsapp' ? site.whatsapp !== null : getProduct(sku).price !== null;

/** Lo guardado pudo quedar viejo o ser editado: solo entra lo que existe y se puede pedir. */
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
    if (!isSku(sku) || !canOrder(sku)) continue;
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
    return { product, quantity, subtotal: product.price && product.price * quantity };
  }),
);

export const $count = computed($lines, (lines) => lines.reduce((sum, l) => sum + l.quantity, 0));
export const $total = computed($lines, (lines) =>
  lines.reduce((sum, l) => sum + (l.subtotal ?? 0), 0),
);

export function setQuantity(sku: Sku, quantity: number): void {
  const { [sku]: _old, ...rest } = $cart.get();
  const next = Math.min(Math.trunc(quantity), MAX_QUANTITY);
  $cart.set(next < 1 ? rest : { ...$cart.get(), [sku]: next });
}

/** Devuelve `false` si el producto no se puede pedir todavía. */
export function addToCart(sku: Sku, quantity = 1): boolean {
  if (!canOrder(sku)) return false;
  setQuantity(sku, ($cart.get()[sku] ?? 0) + quantity);
  track('add_to_cart', { sku, quantity });
  return true;
}

/** "Pedir": abre el carrito con el producto adentro. Tocarlo otra vez no suma otro. */
export function orderNow(sku: Sku): void {
  if ($cart.get()[sku] || addToCart(sku)) $cartOpen.set(true);
}

export const clearCart = (): void => $cart.set({});

/** Quita esas cantidades del carrito, sin bajar de cero. Lo que queda en cero sale. */
export function subtractFromCart(items: readonly { sku: string; quantity: number }[]): void {
  const next: CartState = { ...$cart.get() };
  for (const { sku, quantity } of items) {
    if (isSku(sku) && quantity > 0) next[sku] = (next[sku] ?? 0) - quantity;
  }
  $cart.set(
    Object.fromEntries(Object.entries(next).filter(([, left]) => (left ?? 0) > 0)) as CartState,
  );
}
