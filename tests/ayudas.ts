import { expect, type Page } from '@playwright/test';

/** Cierra la salida a WhatsApp y devuelve el enlace que se habría abierto. */
export async function catchWhatsapp(page: Page): Promise<() => URL | null> {
  let link: URL | null = null;
  await page.route('https://wa.me/**', (route) => {
    link = new URL(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<title>WhatsApp</title>' });
  });
  return () => link;
}

export async function fillForm(page: Page, city = 'Cali'): Promise<void> {
  await page.getByLabel('Nombre y apellido').fill('Ana Pérez');
  await page.getByLabel('Celular').fill('+57 300 123 4567');
  await page.getByLabel('Ciudad').selectOption(city);
  await page.getByLabel('Dirección').fill('Calle 1 # 2-3, barrio Granada');
  await page.getByLabel('Autorizo').check();
}

/**
 * Agrega desde la repisa y espera a que el carrito tenga uno más. No mira el botón: «Agregado
 * al carrito» dura 1,8 s y, con la máquina cargada, la prueba puede leerlo cuando ya pasó.
 */
export async function add(page: Page, sku: string): Promise<void> {
  const inCart = () =>
    page.evaluate(
      (key) => Number(JSON.parse(localStorage.getItem('tqc:carrito') ?? '{}')[key] ?? 0),
      sku,
    );
  const before = await inCart();
  const button = page.locator(`#tienda [data-agregar="${sku}"]`);
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await expect.poll(inCart).toBe(before + 1);
}

/** Abre el carrito cuando su isla ya responde: antes, el enlace lleva a /checkout/. */
export async function openCart(page: Page): Promise<void> {
  await page.locator('astro-island:has([data-carrito]):not([ssr])').waitFor({ state: 'attached' });
  await page.getByRole('link', { name: /^Carrito/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

/**
 * Cuenta en `cerealBuilds` las veces que se arma el cereal de la portada: cada armado le da
 * tamaño a su canvas. Va con `page.addInitScript`.
 */
export const countBuilds = () => {
  const own = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');
  if (!own?.get || !own.set) return;
  const { get, set } = own;
  let count = 0;
  Object.defineProperty(window, 'cerealBuilds', { get: () => count });
  Object.defineProperty(HTMLCanvasElement.prototype, 'width', {
    configurable: true,
    enumerable: true,
    get,
    set(this: HTMLCanvasElement, value: number) {
      if (this.closest('[data-hero]')) count++;
      set.call(this, value);
    },
  });
};

/** Cuántas veces se armó el cereal desde que cargó la página (ver `countBuilds`). */
export const cerealBuilds = (page: Page) =>
  page.evaluate(() => (window as unknown as { cerealBuilds: number }).cerealBuilds);

/**
 * Con el carrito abierto cambia la ventana: el cereal no se rehace mientras tanto, y al cerrarlo
 * se arma para el tamaño nuevo.
 */
export async function resizeWithCartOpen(page: Page): Promise<void> {
  await openCart(page);
  await expect(page.locator('html')).toHaveClass(/lenis-stopped/);
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.waitForTimeout(500);
  expect(await cerealBuilds(page), 'no se rehace con el carrito abierto').toBe(1);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await expect.poll(() => cerealBuilds(page)).toBe(2);
  const fits = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-hero] canvas');
    const stage = document.querySelector<HTMLElement>('[data-escena]');
    const density = Math.min(devicePixelRatio || 1, 2);
    return (
      canvas?.width === Math.round((stage?.clientWidth ?? 0) * density) &&
      canvas.height === Math.round((stage?.clientHeight ?? 0) * density)
    );
  });
  expect(fits, 'el canvas tiene el tamaño del escenario').toBe(true);
}
