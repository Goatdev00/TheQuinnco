import type { CartLine } from '@/lib/cart';

/** Dice qué precios faltan por confirmar. No sale si todo lo del carrito tiene precio. */
export default function PendingPrice({ lines }: { lines: CartLine[] }) {
  const names = lines.filter((l) => l.subtotal === null).map((l) => l.product.name);
  if (names.length === 0) return null;
  return <p class="envio">{names.join(', ')}: el precio se confirma por WhatsApp.</p>;
}
