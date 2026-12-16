import { useStore } from '@nanostores/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { getProduct, MAX_QUANTITY, type Sku } from '@/data/products';
import { $cart, $cartOpen, $count, $lines, addToCart, setQuantity } from '@/lib/cart';
import { settlePayment } from '@/lib/checkout/pending';
import { formatCOP, formatSubtotal, formatTotal } from '@/lib/money';
import { url } from '@/lib/url';
import PendingPrice from './PendingPrice';
import './cart.css';

interface Props {
  thumbs: Record<Sku, string>;
  shipping: string;
}

export default function Cart({ thumbs, shipping }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [ready, setReady] = useState(false);
  const open = useStore($cartOpen);
  const lines = useStore($lines);
  const count = useStore($count);

  // El servidor no conoce el carrito: el primer render va vacío y luego se llena.
  useEffect(() => {
    setReady(true);
    // Si un pago en línea quedó aprobado sin volver a la página de gracias, el carrito se vacía.
    void settlePayment();
  }, []);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    document.documentElement.classList.toggle('carrito-abierto', open);
  }, [open]);

  const total = formatTotal(lines, 'Subtotal');
  const shown = ready ? count : 0;
  const close = () => $cartOpen.set(false);
  const scoop = getProduct('scoop');
  const offerScoop = lines.length > 0 && !$cart.get().scoop;

  return (
    <>
      <a
        class="carrito-boton"
        href={url('checkout')}
        aria-haspopup="dialog"
        data-carrito
        onClick={(event) => {
          event.preventDefault();
          $cartOpen.set(true);
        }}
      >
        <span>Carrito</span>{' '}
        <span class="contador" data-contador>
          <b>{shown}</b>
        </span>{' '}
        <span class="oculto">{shown === 1 ? 'producto' : 'productos'}</span>
      </a>

      <dialog
        ref={dialog}
        class="carrito vainilla"
        aria-labelledby="carrito-titulo"
        data-lenis-prevent
        onClose={close}
        onClick={(event) => {
          if (event.target === dialog.current) close();
        }}
      >
        <div class="carrito-caja">
          <header>
            <h2 id="carrito-titulo">Tu carrito</h2>
            <button type="button" class="cerrar" onClick={close}>
              Cerrar
            </button>
          </header>

          {lines.length === 0 ? (
            <div class="vacio">
              <p class="lead">Todavía no hay nada por aquí.</p>
              <a class="boton" href={url('#tienda')} onClick={close}>
                Ver la tienda
              </a>
            </div>
          ) : (
            <>
              <ul class="lineas">
                {lines.map(({ product, quantity, subtotal }) => (
                  <li key={product.sku}>
                    <img src={thumbs[product.sku]} alt="" width="72" height="72" />
                    <div class="detalle">
                      <strong>{product.name}</strong>
                      <span>{product.size}</span>
                    </div>
                    <span class="precio">{formatSubtotal({ subtotal })}</span>
                    <div class="cantidad" role="group" aria-label={`Cantidad de ${product.name}`}>
                      <button
                        type="button"
                        aria-label={`Quitar uno de ${product.name}`}
                        onClick={() => setQuantity(product.sku, quantity - 1)}
                      >
                        −
                      </button>
                      <output>{quantity}</output>
                      <button
                        type="button"
                        aria-label={`Agregar uno de ${product.name}`}
                        disabled={quantity >= MAX_QUANTITY}
                        onClick={() => setQuantity(product.sku, quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      class="quitar"
                      aria-label={`Quitar ${product.name} del carrito`}
                      onClick={() => setQuantity(product.sku, 0)}
                    >
                      Quitar
                    </button>
                  </li>
                ))}
              </ul>

              {offerScoop && scoop.price !== null && (
                <div class="sumale">
                  <img src={thumbs.scoop} alt="" width="72" height="72" />
                  <p>
                    <strong>¿Le sumas el scoop?</strong> Dos scoops son una porción.
                  </p>
                  <button type="button" onClick={() => addToCart('scoop')}>
                    Agregar, {formatCOP(scoop.price)}
                  </button>
                </div>
              )}

              <footer>
                <p class="total">
                  <span>{total.label}</span>
                  <output class="precio" data-subtotal aria-live="polite">
                    {total.value}
                  </output>
                </p>
                <PendingPrice lines={lines} />
                <p class="envio">{shipping}</p>
                <a class="boton" href={url('checkout')}>
                  Continuar con el pedido
                </a>
              </footer>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
