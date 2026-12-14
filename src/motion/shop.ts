import { getProduct, isSku } from '@/data/products';
import { track } from '@/lib/analytics';
import { addToCart, orderNow } from '@/lib/cart';

type Fly = (image: string, source: Element) => void;

/** Botones de compra de todo el sitio. `getFly` da la animación cuando ya cargó. */
export function shop(getFly: () => Fly | null): void {
  const status = document.querySelector('[data-avisos]');

  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-agregar]');
    const sku = button?.dataset.agregar;
    if (!button || !sku || !isSku(sku)) return;
    if ('pedir' in button.dataset) return orderNow(sku);
    const source = button.dataset.cantidad && document.getElementById(button.dataset.cantidad);
    const quantity = source ? Number(source.textContent) || 1 : 1;
    if (!addToCart(sku, quantity)) return;

    if (status)
      status.textContent = `Agregado al carrito: ${getProduct(sku).name}, cantidad ${quantity}`;
    const label = button.querySelector('[data-texto]');
    if (label) {
      button.dataset.original ??= label.textContent ?? '';
      label.textContent = 'Agregado al carrito';
      clearTimeout(Number(button.dataset.reloj));
      button.dataset.reloj = String(
        window.setTimeout(() => (label.textContent = button.dataset.original ?? ''), 1800),
      );
    }
    const image = button.dataset.vuela;
    const photo = button.closest('[data-producto]')?.querySelector('[data-foto]') ?? button;
    if (image) getFly()?.(image, photo);
  });

  // Selector de cantidad de la ficha
  document.querySelectorAll<HTMLButtonElement>('[data-paso]').forEach((step) =>
    step.addEventListener('click', () => {
      const output = step.parentElement?.querySelector('output');
      if (!output) return;
      const max = Number(output.dataset.max) || 20;
      const next = (Number(output.textContent) || 1) + Number(step.dataset.paso);
      output.textContent = String(Math.max(1, Math.min(max, next)));
    }),
  );

  const sku = document.querySelector<HTMLElement>('[data-ver]')?.dataset.ver;
  if (sku) track('view_item', { sku });

  // La barra inferior aparece cuando el botón principal sale de la pantalla.
  const bar = document.querySelector<HTMLElement>('[data-barra]');
  const main = document.querySelector('[data-comprar]');
  if (bar && main)
    new IntersectionObserver(([entry]) => {
      bar.toggleAttribute('data-oculta', entry?.isIntersecting ?? false);
    }).observe(main);
}
