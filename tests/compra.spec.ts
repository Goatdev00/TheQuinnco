import { expect, test } from '@playwright/test';
import { add, catchWhatsapp, fillForm } from './ayudas';

test('la compra llega a WhatsApp con productos, cantidades y total', async ({ page }) => {
  const sent = await catchWhatsapp(page);
  await page.goto('./');
  await add(page, 'familiar-300');
  await add(page, 'mini-50');

  await page.getByRole('link', { name: /^Carrito/ }).click();
  const cart = page.getByRole('dialog');
  await expect(cart).toBeVisible();
  await cart.getByRole('button', { name: 'Agregar uno de Baby pack' }).click();
  await cart.getByRole('button', { name: 'Agregar uno de Baby pack' }).click();
  await cart.getByRole('button', { name: 'Quitar uno de Baby pack' }).click();
  await expect(cart).toContainText('$ 57.000');
  await cart.getByRole('link', { name: 'Continuar con el pedido' }).click();

  await expect(page.getByRole('heading', { name: 'Tu pedido' })).toBeVisible();
  await expect(page.locator('[data-total]')).toHaveText(/57\.000/);
  await fillForm(page);
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await page.waitForURL('https://wa.me/**');

  const link = sent();
  expect(link?.pathname).toBe('/573115859482');
  const message = (link?.searchParams.get('text') ?? '').replaceAll('\u00a0', ' ');
  expect(message).toMatch(/Código: TQC-[2-9A-HJKMNP-Z]{6}/);
  expect(message).toContain('1 × Pack familiar (300 g): $ 38.000');
  expect(message).toContain('2 × Baby pack (50 g): $ 19.000');
  expect(message).toContain('Total: $ 57.000');
  expect(message).toContain('Celular: 3001234567');
  expect(message).toContain('Ciudad: Cali');

  // Al volver, el pedido sigue ahí, el carrito quedó vacío y WhatsApp no se abre solo otra vez.
  await page.goto('gracias/');
  await expect(page.getByRole('link', { name: 'Abrir WhatsApp' })).toBeVisible();
  await expect(page.locator('.recibo')).toContainText('2 × Baby pack');
  await expect(page.getByRole('link', { name: /^Carrito/ })).toContainText('0');
});

test('la ficha agrega la cantidad elegida', async ({ page }) => {
  await page.goto('producto/mini-50/');
  const main = page.locator('[data-comprar]');
  await main.getByRole('button', { name: 'Agregar uno' }).click();
  await main.getByRole('button', { name: 'Agregar uno' }).click();
  await main.locator('[data-agregar]').click();
  await expect(page.getByRole('link', { name: /^Carrito/ })).toContainText('3');
});

test('el formulario explica qué falta y lleva el foco al primer error', async ({ page }) => {
  await page.goto('./');
  await add(page, 'scoop');
  await page.goto('checkout/');
  await page.getByLabel('Celular').fill('12345');
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await expect(page.getByLabel('Nombre y apellido')).toBeFocused();
  await expect(page.getByText('Son 10 dígitos y empieza por 3.')).toBeVisible();
  await expect(page.getByText('necesitamos tu autorización de datos')).toBeVisible();
});

test('el combo, sin precio, se pide por WhatsApp y no entra al carrito', async ({ page }) => {
  await page.goto('producto/combo/');
  const ask = page.locator('[data-comprar]').getByRole('link', { name: 'Pedir por WhatsApp' });
  await expect(ask).toHaveAttribute('href', /^https:\/\/wa\.me\/573115859482\?text=.*Combo/);
});

test('un carrito guardado con datos raros no rompe nada ni cambia precios', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'tqc:carrito',
      JSON.stringify({ 'mini-50': 999, combo: 2, inventado: 1, scoop: -3 }),
    ),
  );
  await page.goto('checkout/');
  await expect(page.locator('[data-total]')).toHaveText(/190\.000/);
  await expect(page.locator('.resumen li')).toHaveCount(1);
});

test('el checkout vacío invita a volver a la tienda', async ({ page }) => {
  await page.goto('checkout/');
  await expect(page.getByText('Tu carrito está vacío')).toBeVisible();
});
