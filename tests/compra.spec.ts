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

test('"Pedir el combo" abre el carrito y de ahí sale a WhatsApp', async ({ page }) => {
  const sent = await catchWhatsapp(page);
  await page.goto('./');
  const ask = page.locator('[data-hero]').getByRole('button', { name: 'Pedir el combo' });
  const cart = page.getByRole('dialog');
  await ask.click();
  await expect(cart.locator('.lineas li')).toHaveText(/Combo casa \+ contigo.*Por confirmar/);
  await expect(cart.locator('[data-subtotal]')).toHaveText('Por confirmar');

  // Pedirlo otra vez muestra el mismo, no suma otro.
  await cart.getByRole('button', { name: 'Cerrar' }).click();
  await ask.click();
  await expect(cart.locator('.lineas output')).toHaveText('1');

  await cart.getByRole('button', { name: /^Agregar, / }).click();
  await expect(cart.locator('.total')).toHaveText(/Subtotal parcial.*4\.000/);
  await expect(cart).toContainText('Combo casa + contigo: el precio se confirma por WhatsApp.');
  await cart.getByRole('link', { name: 'Continuar con el pedido' }).click();

  await expect(page.locator('.resumen .total')).toHaveText(/Total parcial.*4\.000/);
  await fillForm(page);
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await page.waitForURL('https://wa.me/**');
  const message = (sent()?.searchParams.get('text') ?? '').replaceAll('\u00a0', ' ');
  expect(message).toContain('1 × Combo casa + contigo (300 g + 50 g): Por confirmar');
  expect(message).toContain('1 × Scoop medidor (2 scoops = 30 g): $ 4.000');
  expect(message).toContain('Total parcial: $ 4.000');
});

test('"Por confirmar" cabe en las filas de un teléfono angosto', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() =>
    localStorage.setItem('tqc:carrito', JSON.stringify({ combo: 20, 'pack-7': 20 })),
  );
  const spill = (row: Element) => {
    const right = row.getBoundingClientRect().right;
    return Math.max(...[...row.children].map((el) => el.getBoundingClientRect().right - right));
  };
  await page.goto('checkout/');
  for (const row of await page.locator('.resumen li').all())
    expect(await row.evaluate(spill)).toBeLessThan(1);
  const summary = await page.locator('.resumen').boundingBox();
  expect((summary?.x ?? 0) + (summary?.width ?? 999)).toBeLessThanOrEqual(320);

  await page.getByRole('link', { name: /^Carrito/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  for (const row of await page.locator('.lineas li').all())
    expect(await row.evaluate(spill)).toBeLessThan(1);
});

test('ningún botón de compra salta el carrito', async ({ page }) => {
  for (const path of ['./', 'producto/combo/', 'producto/familiar-300/', 'producto/scoop/']) {
    await page.goto(path);
    await expect(page.locator('[data-agregar]').first()).toBeAttached();
    await expect(page.locator('main a[href*="wa.me"]')).toHaveCount(0);
  }
  await page.goto('producto/combo/');
  const main = page.locator('[data-comprar]');
  await main.getByRole('button', { name: 'Agregar uno' }).click();
  await main.getByRole('button', { name: 'Agregar al carrito' }).click();
  await expect(page.getByRole('link', { name: /^Carrito/ })).toContainText('2');
});

test('un carrito guardado con datos raros no rompe nada ni cambia precios', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'tqc:carrito',
      JSON.stringify({ 'mini-50': 999, combo: 2.5, inventado: 1, scoop: -3 }),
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
