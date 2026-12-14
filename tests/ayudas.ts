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

export async function fillForm(page: Page): Promise<void> {
  await page.getByLabel('Nombre y apellido').fill('Ana Pérez');
  await page.getByLabel('Celular').fill('+57 300 123 4567');
  await page.getByLabel('Ciudad').fill('Cali');
  await page.getByLabel('Dirección').fill('Calle 1 # 2-3, barrio Granada');
  await page.getByLabel('Autorizo').check();
}

/** Agrega desde la repisa. Espera a que la isla del carrito responda. */
export async function add(page: Page, sku: string): Promise<void> {
  const button = page.locator(`#tienda [data-agregar="${sku}"]`);
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await expect(button).toHaveText(/Agregado al carrito/);
}
