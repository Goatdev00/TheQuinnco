import { expect, test } from '@playwright/test';
import { cerealBuilds, countBuilds, openCart, resizeWithCartOpen } from './ayudas';

// Con la barra de scroll a la vista, como en Windows: Playwright la esconde si no se le pide.
// Con la barra escondida, como en un Mac con trackpad, la prueba está en paginas.spec.ts.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

test('abrir y cerrar el carrito no rehace el cereal, aunque se vaya la barra de scroll', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'El carrito detiene el scroll solo con mouse');
  await page.addInitScript(countBuilds);
  await page.goto('./');
  await page.locator('html.lenis').waitFor({ state: 'attached' });
  const bar = await page.evaluate(() => innerWidth - document.documentElement.clientWidth);
  test.skip(bar === 0, 'Aquí la barra de scroll no ocupa espacio');
  await expect.poll(() => cerealBuilds(page), { timeout: 15000 }).toBe(1);
  const stage = page.locator('[data-escena]');
  const width = await stage.evaluate((el) => el.clientWidth);
  await openCart(page);
  // Al detenerse el scroll se va la barra y el escenario se ensancha.
  await expect.poll(() => stage.evaluate((el) => el.clientWidth)).toBeGreaterThan(width);
  await page.waitForTimeout(500);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await expect.poll(() => stage.evaluate((el) => el.clientWidth)).toBe(width);
  await page.waitForTimeout(500);
  expect(await cerealBuilds(page)).toBe(1);
  await resizeWithCartOpen(page);
});
