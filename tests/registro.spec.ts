import { expect, test } from '@playwright/test';
import { add, catchWhatsapp, fillForm } from './ayudas';

test('registra el pedido sin enviar precios', async ({ page }) => {
  await catchWhatsapp(page);
  let body: Record<string, unknown> | null = null;
  await page.route('https://prueba.supabase.test/**', (route) => {
    if (route.request().method() === 'POST') body = route.request().postDataJSON();
    return route.fulfill({ json: 'TQC-ABCDEF', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('./');
  await add(page, 'pack-7');
  await page.goto('checkout/');
  await fillForm(page);
  await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await page.waitForURL('https://wa.me/**');
  expect(body).toMatchObject({ p_items: [{ sku: 'pack-7', quantity: 1 }], p_phone: '3001234567' });
  expect(JSON.stringify(body)).not.toContain('59800');
});

for (const [name, fail] of [
  ['está caída', 'abort'],
  ['no responde', 'hang'],
] as const)
  test(`la venta sigue si la base ${name}`, async ({ page }) => {
    await catchWhatsapp(page);
    await page.route('https://prueba.supabase.test/**', (route) =>
      fail === 'abort' ? route.abort() : undefined,
    );
    await page.goto('./');
    await add(page, 'mini-50');
    await page.goto('checkout/');
    await fillForm(page);
    await page.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
    await page.waitForURL('https://wa.me/**', { timeout: 8000 });
  });

test('la suscripción pide consentimiento y avisa si falla', async ({ page }) => {
  let ok = false;
  await page.route('https://prueba.supabase.test/**', (route) =>
    route.fulfill({
      status: ok ? 204 : 500,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    }),
  );
  await page.goto('./');
  const form = page.locator('[data-lista]');
  await form.getByLabel('Te avisamos').fill('ana@correo.com');
  await form.getByRole('button', { name: 'Suscribirme' }).click();
  await expect(form.getByRole('status')).toContainText('Marca la casilla');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Suscribirme' }).click();
  await expect(form.getByRole('status')).toContainText('No pudimos guardar');
  ok = true;
  await form.getByRole('button', { name: 'Suscribirme' }).click();
  await expect(form.getByRole('status')).toContainText('Suscripción lista');
});
