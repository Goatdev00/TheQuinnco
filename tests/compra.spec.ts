import { expect, test } from '@playwright/test';
import { add, catchWhatsapp, fillForm, openCart } from './ayudas';

test('la compra llega a WhatsApp con productos, cantidades y total', async ({ page }) => {
  const sent = await catchWhatsapp(page);
  await page.goto('./');
  await add(page, 'familiar-300');
  await add(page, 'mini-50');

  await openCart(page);
  const cart = page.getByRole('dialog');
  await cart.getByRole('button', { name: 'Agregar uno de Baby pack' }).click();
  await cart.getByRole('button', { name: 'Agregar uno de Baby pack' }).click();
  await cart.getByRole('button', { name: 'Quitar uno de Baby pack' }).click();
  await expect(cart).toContainText('$ 57.000');
  await cart.getByRole('link', { name: 'Continuar con el pedido' }).click();

  await expect(page.getByRole('heading', { name: 'Tu pedido' })).toBeVisible();
  await expect(page.locator('.resumen .total')).toHaveText(/Total sin envío.*57\.000/);
  await fillForm(page);
  // Cali es ciudad principal: el envío se suma al total.
  await expect(page.getByText('Envío: $ 18.000. Llega en 2 a 3 días hábiles.')).toBeVisible();
  await expect(page.locator('[data-envio]')).toHaveText(/18\.000/);
  await expect(page.locator('[data-total]')).toHaveText(/75\.000/);
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await page.waitForURL('https://wa.me/**');

  const link = sent();
  expect(link?.pathname).toBe('/573115859482');
  const message = (link?.searchParams.get('text') ?? '').replaceAll('\u00a0', ' ');
  expect(message).toMatch(/Código: TQC-[2-9A-HJKMNP-Z]{6}/);
  expect(message).toContain('1 × Pack familiar (300 g): $ 38.000');
  expect(message).toContain('2 × Baby pack (50 g): $ 19.000');
  expect(message).toContain('Productos: $ 57.000');
  expect(message).toContain('Envío a Cali: $ 18.000. Llega en 2 a 3 días hábiles.');
  expect(message).toContain('Total con envío: $ 75.000');
  expect(message).toContain('Pago: lo acordamos por aquí.');
  expect(message).toContain('Celular: 3001234567');
  expect(message).toContain('Ciudad: Cali');

  // Al volver, el pedido sigue ahí, el carrito quedó vacío y WhatsApp no se abre solo otra vez.
  await page.goto('gracias/');
  await expect(page.getByRole('link', { name: 'Abrir WhatsApp' })).toBeVisible();
  const receipt = page.locator('[data-hay] .recibo');
  await expect(receipt).toContainText('2 × Baby pack');
  await expect(receipt).toContainText(/Envío.*18\.000/);
  await expect(receipt.locator('.total')).toHaveText(/75\.000/);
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

test('el botón dice «Agregado al carrito» un momento y vuelve a «Agregar al carrito»', async ({
  page,
}) => {
  await page.goto('./');
  const label = page.locator('#tienda [data-agregar="mini-50"] [data-texto]');
  await expect(label).toHaveText('Agregar al carrito');
  // Anota cada cambio del texto: con la máquina cargada, la prueba podría leer el aviso cuando
  // ya pasó.
  const texts = await label.evaluateHandle((element) => {
    const seen: string[] = [];
    new MutationObserver(() => seen.push(element.textContent ?? '')).observe(element, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return seen;
  });
  await add(page, 'mini-50');
  await expect(page.locator('[data-avisos]')).toHaveText(
    'Agregado al carrito: Baby pack, cantidad 1',
  );
  await expect
    .poll(() => texts.jsonValue(), { timeout: 10_000 })
    .toEqual(['Agregado al carrito', 'Agregar al carrito']);
});

test('el formulario explica qué falta y lleva el foco al primer error', async ({ page }) => {
  await page.goto('./');
  await add(page, 'scoop');
  await page.goto('checkout/');
  await page.getByLabel('Celular').fill('12345');
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await expect(page.getByLabel('Nombre y apellido')).toBeFocused();
  await expect(page.getByText('Son 10 dígitos y empieza por 3.')).toBeVisible();
  await expect(page.getByText('Elige la ciudad de entrega.')).toBeVisible();
  await expect(page.getByText('necesitamos tu autorización de datos')).toBeVisible();
});

test('otro municipio pide el nombre y deja el envío por cotizar', async ({ page }) => {
  const sent = await catchWhatsapp(page);
  await page.goto('./');
  await add(page, 'familiar-300');
  await page.goto('checkout/');
  await fillForm(page, 'Otro municipio');
  await expect(
    page.getByText('Te cotizamos el envío por WhatsApp.', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-envio]')).toHaveText('Por cotizar');
  await expect(page.locator('.resumen .total')).toHaveText(/Total sin envío.*38\.000/);
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await expect(page.getByLabel('Municipio')).toBeFocused();
  await expect(page.getByText('Escribe el municipio de entrega.')).toBeVisible();

  await page.getByLabel('Municipio').fill('Tuluá');
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await page.waitForURL('https://wa.me/**');
  const message = (sent()?.searchParams.get('text') ?? '').replaceAll('\u00a0', ' ');
  expect(message).toContain('Productos: $ 38.000');
  expect(message).toContain('Envío a Tuluá: te lo cotizamos por WhatsApp.');
  expect(message).not.toContain('Total con envío');
  expect(message).toContain('Ciudad: Tuluá');
});

test('"Pedir el combo" abre el carrito y de ahí sale a WhatsApp', async ({ page }) => {
  const sent = await catchWhatsapp(page);
  await page.goto('./');
  const ask = page.locator('section.combo').getByRole('button', { name: 'Pedir el combo' });
  const cart = page.getByRole('dialog');
  await ask.click();
  await expect(cart.locator('.lineas li')).toHaveText(/Combo casa \+ contigo.*46\.000/);

  // Pedirlo otra vez muestra el mismo, no suma otro.
  await cart.getByRole('button', { name: 'Cerrar' }).click();
  await ask.click();
  await expect(cart.locator('.lineas output')).toHaveText('1');

  await cart.getByRole('button', { name: /^Agregar, / }).click();
  await expect(cart.locator('[data-subtotal]')).toHaveText(/50\.000/);
  await expect(cart).toContainText('Envío a todo Colombia');
  await cart.getByRole('link', { name: 'Continuar con el pedido' }).click();

  await fillForm(page, 'Bogotá');
  await expect(page.locator('.resumen .total')).toHaveText(/Total.*60\.000/);
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await page.waitForURL('https://wa.me/**');
  const message = (sent()?.searchParams.get('text') ?? '').replaceAll('\u00a0', ' ');
  expect(message).toContain('1 × Combo casa + contigo (300 g + 50 g): $ 46.000');
  expect(message).toContain('1 × Scoop medidor (2 scoops = 30 g): $ 4.000');
  expect(message).toContain('Productos: $ 50.000');
  expect(message).toContain('Envío a Bogotá: $ 10.000. Llega en 1 a 2 días hábiles.');
  expect(message).toContain('Total con envío: $ 60.000');
});

test('los precios largos caben en las filas de un teléfono angosto', async ({ page }) => {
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

  await openCart(page);
  for (const row of await page.locator('.lineas li').all())
    expect(await row.evaluate(spill)).toBeLessThan(1);
});

test('ningún botón de compra salta el carrito', async ({ page }) => {
  for (const path of ['./', 'producto/combo/', 'producto/familiar-300/', 'producto/scoop/']) {
    await page.goto(path);
    await expect(page.locator('[data-agregar]').first()).toBeAttached();
    // El contacto para eventos no es un botón de compra.
    await expect(page.locator('main a[href*="wa.me"]:not([data-contacto])')).toHaveCount(0);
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
