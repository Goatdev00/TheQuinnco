import { expect, test } from '@playwright/test';

const BASE = 'https://prueba.supabase.test';
const FILES = `${BASE}/storage/v1/object/public/eventos`;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const feria = {
  id: '7b6f3c1e-2a4d-4e8f-9c1b-5d2e8f7a6b3c',
  name: 'Feria Fit',
  city: 'Cali',
  place: 'Parque del Perro',
  event_date: '2026-12-12',
  summary: 'Servimos bowls con yogur y fruta.',
  photo: '2026/0f8e2d4c-6b1a-4c3e-9d7f-1a2b3c4d5e6f-1600.webp',
  photo_small: '2026/0f8e2d4c-6b1a-4c3e-9d7f-1a2b3c4d5e6f-800.webp',
  photo_alt: 'Mesa con bolsas de cereal y bowls de muestra',
  photo_width: 1600,
  photo_height: 1200,
};

test('un evento que sube el admin aparece en el portafolio sin volver a publicar', async ({
  page,
}) => {
  let asked = 0;
  await page.route(`${BASE}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: cors });
    if (path.endsWith('/rpc/public_events')) {
      asked++;
      // Un evento bien formado y uno con una foto ajena: el segundo no se muestra.
      return route.fulfill({
        json: [feria, { ...feria, id: 'otro', photo: 'https://ajeno.example/foto.webp' }],
        headers: cors,
      });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
  await page.goto('./#eventos');

  const list = page.locator('[data-eventos-lista]');
  const card = list.locator(`[data-evento="${feria.id}"]`);
  await expect(card.getByRole('heading', { name: 'Feria Fit' })).toBeVisible();
  await expect(card).toContainText('Diciembre de 2026 · Cali · Parque del Perro');
  await expect(card).toContainText('Servimos bowls con yogur y fruta.');
  await expect(card.locator('img')).toHaveAttribute(
    'src',
    `${BASE}/storage/v1/object/public/eventos/${feria.photo_small}`,
  );
  // La tarjeta recorta la foto en un espacio más alto que ancho, que una foto horizontal llena
  // por el alto: cada versión se marca con su lado corto, y `sizes` da el alto mayor.
  // 1600 × 1200 da 1200 en la grande y 600 en la pequeña (800 × 600).
  await expect(card.locator('img')).toHaveAttribute(
    'srcset',
    `${FILES}/${feria.photo_small} 600w, ${FILES}/${feria.photo} 1200w`,
  );
  await expect(card.locator('img')).toHaveAttribute('alt', feria.photo_alt);
  await expect(list.locator('[data-evento="otro"]')).toHaveCount(0);
  // El encuentro Besties, con video, va destacado arriba; el carril, que estaba escondido
  // porque no tenía nada, aparece con el evento nuevo.
  await expect(list.locator(':scope > li')).toHaveCount(1);
  await expect(page.locator('[data-carril]')).toBeVisible();
  await expect(page.locator('[data-destacado]')).toHaveAttribute('data-evento', 'besties');
  expect(asked).toBe(1);

  // El alto del carril es fijo, el ancho de una tarjeta más 12,5 rem: la nueva, con más texto,
  // no cambia el alto de la sección. Las fotos terminan a la misma altura y ninguna queda más
  // ancha que alta.
  const rail = await list.evaluate((ul) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const width = ul.querySelector('li')?.getBoundingClientRect().width ?? 0;
    const photos = Array.from(ul.querySelectorAll('[data-foto]'), (photo) =>
      photo.getBoundingClientRect(),
    );
    return {
      height: Math.round(ul.getBoundingClientRect().height),
      expected: Math.round(width + 12.5 * rem),
      bottoms: new Set(photos.map((photo) => Math.round(photo.bottom))).size,
      tall: photos.every((photo) => photo.height >= photo.width - 1),
      count: photos.length,
    };
  });
  expect(rail.count).toBe(1);
  expect(rail.height).toBe(rail.expected);
  expect(rail.bottoms).toBe(1);
  expect(rail.tall).toBe(true);
  await expect(card.locator('img')).toHaveAttribute(
    'sizes',
    '(width >= 30.6rem) 30.75rem, calc(72vw + 8.75rem)',
  );
});

test('un evento que la tabla acepta no desaparece de la web', async ({ page }) => {
  const photo = (n: number) => ({
    photo: `2026/0f8e2d4c-6b1a-4c3e-9d7f-1a2b3c4d5e${n}0-1600.webp`,
    photo_small: `2026/0f8e2d4c-6b1a-4c3e-9d7f-1a2b3c4d5e${n}0-800.webp`,
  });
  // Lo que la tabla deja guardar desde el SQL Editor: lugar y descripción vacíos, espacios a
  // los lados (83 caracteres, 79 sin ellos) y emojis, que en JavaScript cuentan doble.
  const long = 'Feria Fit '.repeat(8).trim();
  const rows = [
    { ...feria, id: 'vacios', ...photo(1), place: '', summary: '' },
    { ...feria, id: 'espacios', ...photo(2), name: `  ${long}  `, place: '  Parque del Perro  ' },
    { ...feria, id: 'emojis', ...photo(3), name: '💪'.repeat(80), summary: '🥣'.repeat(200) },
    // Una foto chica (lado mayor de 800 px): las dos versiones miden lo mismo.
    { ...feria, id: 'chica', ...photo(4), photo_width: 800, photo_height: 600 },
  ];
  await page.route(`${BASE}/**`, (route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: cors });
    if (new URL(route.request().url()).pathname.endsWith('/rpc/public_events'))
      return route.fulfill({ json: rows, headers: cors });
    return route.fulfill({ status: 404, headers: cors });
  });
  await page.goto('./#eventos');
  const list = page.locator('[data-eventos-lista]');
  for (const { id } of rows) await expect(list.locator(`[data-evento="${id}"]`)).toHaveCount(1);

  const empty = list.locator('[data-evento="vacios"]');
  await expect(empty.locator('[data-donde]')).toHaveText('Diciembre de 2026 · Cali');
  await expect(empty.locator('[data-resumen]')).toBeHidden();
  const spaced = list.locator('[data-evento="espacios"]');
  await expect(spaced.locator('[data-nombre]')).toHaveText(long);
  await expect(spaced.locator('[data-donde]')).toHaveText(
    'Diciembre de 2026 · Cali · Parque del Perro',
  );
  await expect(list.locator('[data-evento="chica"] img')).toHaveAttribute(
    'srcset',
    `${FILES}/${photo(4).photo} 600w`,
  );
});

test('si la base no responde, el portafolio fijo queda igual', async ({ page }) => {
  await page.route(`${BASE}/**`, (route) => route.abort());
  await page.goto('./#eventos');
  await expect(page.locator('[data-destacado]')).toHaveAttribute('data-evento', 'besties');
  await expect(page.locator('[data-eventos-lista] > li')).toHaveCount(0);
  await expect(page.locator('[data-carril]')).toBeHidden();
});
