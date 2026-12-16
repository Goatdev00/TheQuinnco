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
