import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { cerealBuilds, countBuilds, resizeWithCartOpen } from './ayudas';

const pages = [
  './',
  'producto/combo/',
  'producto/familiar-300/',
  'producto/mini-50/',
  'producto/pack-7/',
  'producto/scoop/',
  'checkout/',
  'gracias/',
  'legal/privacidad/',
  'legal/terminos/',
  'legal/envios/',
  'no-existe/',
];

for (const path of pages)
  test(`${path} carga sin errores, sin desborde y accesible`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && path !== 'no-existe/') problems.push(message.text());
    });
    await page.goto(path);
    await expect(page.locator('h1:visible')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      page.viewportSize()?.width,
    );
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual(
      [],
    );
    expect(problems).toEqual([]);
  });

test('al bajar, las manos y el cereal salen de la portada', async ({ page }) => {
  await page.goto('./');
  const hand = page.locator('[data-mano="familiar"]');
  const start = await hand.boundingBox();
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()?.width,
  );
  await expect
    .poll(() => page.evaluate(cerealShare, 0.5), { timeout: 15000 })
    .toBeGreaterThan(0.05);
  await page.evaluate(() => window.scrollTo({ top: innerHeight * 0.72, behavior: 'instant' }));
  await expect
    .poll(async () => ((await hand.boundingBox())?.x ?? 0) + (start?.width ?? 0))
    .toBeLessThan(20);
  // Al final de la portada, el cereal ya se fue con las manos.
  await page.evaluate(() => {
    const hero = document.querySelector<HTMLElement>('[data-hero]');
    const end = hero ? hero.offsetTop + hero.offsetHeight - innerHeight : 0;
    window.scrollTo({ top: end, behavior: 'instant' });
  });
  await expect.poll(() => page.evaluate(cerealShare, 0)).toBe(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect
    .poll(async () => Math.abs(((await hand.boundingBox())?.x ?? 999) - (start?.x ?? 0)))
    .toBeLessThan(30);
  await expect.poll(() => page.evaluate(cerealShare, 0.5)).toBeGreaterThan(0.05);
});

test('«En casa» y «Contigo» no se montan sobre la foto', async ({ page, isMobile }) => {
  test.skip(isMobile, 'En el teléfono el titular va arriba de la foto');
  for (const [width, height] of [
    [1024, 768],
    [1523, 861],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    for (const name of ['En casa', 'Contigo']) {
      // «Contigo» empieza oculto hasta que la escena llega a él.
      const end = await page.locator('.cc h2', { hasText: name }).evaluate((title) => {
        const range = document.createRange();
        range.selectNodeContents(title);
        return range.getBoundingClientRect().right;
      });
      expect(end, `${name} a ${width} px`).toBeLessThan(width * 0.48);
    }
  }
});

test('las palabras de los titulares no se mueven al entrar', async ({ page }) => {
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  // Compara la posición de cada palabra dentro de su titular, cuadro a cuadro.
  await page.evaluate(() => {
    const titles = [...document.querySelectorAll<HTMLElement>('[data-titular]')];
    const words = (title: HTMLElement) => {
      const left = title.getBoundingClientRect().left;
      const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
      const found: number[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        for (const match of (node.textContent ?? '').matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          found.push(range.getBoundingClientRect().left - left);
        }
      return found;
    };
    const rest = titles.map(words);
    const report = { split: new Set<number>(), moved: new Set<string>() };
    Object.assign(window, { report });
    const look = () => {
      titles.forEach((title, i) => {
        if (title.querySelector('.renglon')) report.split.add(i);
        const now = words(title);
        const same =
          now.length === rest[i]?.length &&
          now.every((x, j) => Math.abs(x - (rest[i]?.[j] ?? 0)) < 1);
        if (!same) report.moved.add(title.textContent?.trim() ?? '');
      });
      requestAnimationFrame(look);
    };
    look();
  });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 300) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(40);
  }
  const result = await page.evaluate(() => {
    const { report } = window as unknown as {
      report: { split: Set<number>; moved: Set<string> };
    };
    return { split: report.split.size, moved: [...report.moved] };
  });
  expect(result.split).toBeGreaterThan(8);
  expect(result.moved).toEqual([]);
});

test('el botón del bowl queda sobre el cereal y baja a la tienda', async ({ page }) => {
  await page.goto('./');
  const button = page.getByRole('link', { name: 'Pedir The Quinn Co' });
  await button.scrollIntoViewIfNeeded();
  const [box, photo] = await Promise.all([
    button.boundingBox(),
    page.locator('.toma img').boundingBox(),
  ]);
  if (!box || !photo) throw new Error('Falta el botón o la foto');
  // El cereal ocupa un círculo del 29 % del ancho de la foto, centrado en 42,7 % y 50 %.
  const corner = Math.hypot(box.width / 2, box.height / 2);
  expect(corner).toBeLessThan(photo.width * 0.145);
  expect(Math.abs(box.x + box.width / 2 - (photo.x + photo.width * 0.427))).toBeLessThan(3);
  expect(Math.abs(box.y + box.height / 2 - (photo.y + photo.height / 2))).toBeLessThan(3);
  await button.click();
  await expect(page).toHaveURL(/#tienda$/);
  await expect(page.getByRole('heading', { name: 'Elige el tuyo' })).toBeInViewport();
});

test('el botón del inicio dice "Quiero mi cereal" y baja a la tienda', async ({ page }) => {
  await page.goto('./');
  const button = page.locator('[data-hero]').getByRole('link', { name: 'Quiero mi cereal' });
  await expect(button).toHaveCSS('text-transform', 'uppercase');
  await button.click();
  await expect(page).toHaveURL(/#tienda$/);
  await expect(page.getByRole('heading', { name: 'Elige el tuyo' })).toBeInViewport();
});

test('sin JavaScript se puede leer todo y pedir por WhatsApp', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL ?? '' });
  const page = await context.newPage();
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Las etiquetas no las entendía nadie.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pedir el combo' })).toHaveCount(0);
  // El portafolio de eventos también se lee sin JavaScript.
  await expect(page.getByRole('heading', { name: 'Encuentro Besties' })).toBeAttached();
  await page.locator('[data-hero]').getByRole('link', { name: 'Quiero mi cereal' }).click();
  await expect(page).toHaveURL(/#tienda$/);
  await page.locator('#tienda').getByRole('link', { name: 'Pedir por WhatsApp' }).first().click();
  await expect(page.locator('main a[href^="https://wa.me/"]:not([data-contacto])')).toBeVisible();
  await context.close();
});

test('la sección de eventos muestra el portafolio y cómo llevarnos a un evento', async ({
  page,
}) => {
  await page.goto('./#eventos');
  const section = page.locator('[data-eventos]');
  await expect(section.getByRole('heading', { name: 'También vamos a eventos.' })).toBeVisible();
  await expect(section).toContainText('eventos fitness');
  await expect(section.getByRole('heading', { name: 'Encuentro Besties' })).toBeVisible();
  const contact = section.getByRole('link', { name: 'Llévanos a tu evento' });
  const link = new URL((await contact.getAttribute('href')) ?? '');
  expect(link.hostname).toBe('wa.me');
  expect(link.searchParams.get('text')).toBe('Hola, quiero llevar The Quinn Co a mi evento.');
  // Sin Supabase no hay molde ni llamadas: queda el portafolio fijo.
  await expect(section.locator('[data-evento-molde]')).toHaveCount(0);
});

test('el encuentro Besties va destacado, con el video de principal y sus fotos', async ({
  page,
  isMobile,
}) => {
  await page.goto('./#eventos');
  const featured = page.locator('[data-destacado]');
  await expect(featured.getByRole('heading', { name: 'Encuentro Besties' })).toBeVisible();
  await expect(featured.locator('[data-loop]')).toHaveAttribute('data-loop', /besties-loop\.mp4$/);
  await expect(featured.locator('.foto img')).toHaveCount(4);
  // Sin otros eventos no queda un carril vacío debajo.
  await expect(page.locator('[data-carril]')).toBeHidden();
  const tiles = await featured.locator('.pieza').evaluateAll((list) =>
    list.map((tile) => {
      const { left, right, top, bottom, width, height } = tile.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    }),
  );
  const [video, ...photos] = tiles;
  if (!video) throw new Error('Sin video');
  if (isMobile) {
    // Una fila del mismo alto que se desliza: lo último queda fuera, a la derecha.
    for (const photo of photos) expect(Math.round(photo.height)).toBe(Math.round(video.height));
    expect(Math.max(...photos.map((photo) => photo.right))).toBeGreaterThan(390);
  } else {
    // El video ocupa dos filas, de lo alto de las primeras fotos a lo bajo de las últimas, y las
    // fotos llenan el resto del ancho de la columna.
    const top = Math.min(...photos.map((photo) => photo.top));
    const bottom = Math.max(...photos.map((photo) => photo.bottom));
    expect(Math.abs(video.top - top)).toBeLessThan(1);
    expect(Math.abs(video.bottom - bottom)).toBeLessThan(1);
    for (const photo of photos) expect(photo.left).toBeGreaterThan(video.right);
    const column = await page.locator('[data-eventos] .portafolio').evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { left: box.left, right: box.right };
    });
    expect(Math.abs(video.left - column.left)).toBeLessThan(1);
    expect(Math.abs(Math.max(...photos.map((photo) => photo.right)) - column.right)).toBeLessThan(
      1,
    );
  }
});

test('en el teléfono, la página no salta cuando la barra del navegador aparece o se va', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Solo en táctil');
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('./');
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 2600));
  const where = () =>
    page.evaluate(() =>
      ['#tienda', '[data-casa-contigo]', '#preguntas'].map((s) => {
        const box = document.querySelector(s)?.getBoundingClientRect();
        return (box?.top ?? 0) + window.scrollY;
      }),
    );
  const same = async (before: number[]) =>
    (await where()).forEach((top, i) => expect(Math.abs(top - (before[i] ?? 0))).toBeLessThan(2));
  const before = await where();
  // Hay navegadores, como los de dentro de Instagram, donde el alto cambia con la barra.
  await page.setViewportSize({ width: 390, height: 745 });
  await page.waitForTimeout(400);
  await same(before);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.waitForTimeout(400);
  await same(before);

  // Subir no trae una cinta de color: quedan la marca y el carrito, cada uno en su pastilla.
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(400);
  await expect(page.locator('[data-cabecera]')).toHaveAttribute('data-estado', 'oculta');

  // Un toque en la marca y la página vuelve arriba.
  const brand = page.locator('[data-cabecera] .inicio');
  await expect(brand).toBeVisible();
  expect((await brand.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
  await brand.tap();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('la frase de la portada no pisa la bolsa en un iPhone con las barras a la vista', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Solo en táctil');
  for (const [width, height] of [
    [375, 553],
    [390, 664],
    [430, 740],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await page
      .locator('[data-mano="familiar"] img')
      .evaluate((img: HTMLImageElement) => img.decode());
    // Cuenta los píxeles visibles de la foto que quedan debajo de la frase.
    const share = await page.evaluate(async () => {
      const img = document.querySelector<HTMLImageElement>('[data-mano="familiar"] img');
      const text = document.querySelector('[data-compra] p')?.getBoundingClientRect();
      if (!img || !text) return 1;
      const box = img.getBoundingClientRect();
      const canvas = new OffscreenCanvas(Math.round(box.width), Math.round(box.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return 1;
      ctx.drawImage(
        await createImageBitmap(await (await fetch(img.currentSrc)).blob()),
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let hits = 0;
      for (
        let y = Math.max(0, Math.floor(text.top - box.top));
        y < Math.min(canvas.height, text.bottom - box.top);
        y++
      )
        for (
          let x = Math.max(0, Math.floor(text.left - box.left));
          x < Math.min(canvas.width, text.right - box.left);
          x++
        )
          if ((data[(y * canvas.width + x) * 4 + 3] ?? 0) > 40) hits++;
      return hits / (text.width * text.height);
    });
    // En el iPhone SE se rozan una esquina de la bolsa y el comienzo de la frase.
    expect(share).toBeLessThan(0.03);
  }
});

test('en computador, al subir vuelve la cabecera con el color de la sección', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Solo con pantalla ancha');
  await page.goto('./');
  await page.evaluate(() => window.scrollTo(0, 5200));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, 5100));
  await page.waitForTimeout(500);
  const header = page.locator('[data-cabecera]');
  await expect(header).toHaveAttribute('data-estado', 'cinta');
  const ribbon = await header.evaluate((el) => getComputedStyle(el).getPropertyValue('--cinta'));
  expect(ribbon.trim()).not.toBe('');
});

test('bajo el botón hay bastante cereal, sin tapar la frase', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Los tamaños se ponen a mano');
  // Cada tamaño espera a que caiga todo, unos 6 s.
  test.setTimeout(120_000);
  for (const [width, height] of [
    [375, 553],
    [390, 664],
    [762, 780],
    [1024, 768],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await page
      .locator('[data-escena][data-apilado]')
      .waitFor({ state: 'attached', timeout: 20_000 });
    const { text, below } = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-hero] canvas');
      const words = document.querySelector('[data-compra] p')?.getBoundingClientRect();
      const button = document.querySelector('[data-compra] .boton')?.getBoundingClientRect();
      const ctx = canvas?.getContext('2d');
      if (!canvas || !words || !button || !ctx) return { text: 1, below: 0 };
      const scale = canvas.width / canvas.getBoundingClientRect().width;
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const solid = (x: number, y: number) =>
        (data[(Math.round(y * scale) * canvas.width + Math.round(x * scale)) * 4 + 3] ?? 0) > 128;
      let hits = 0;
      for (let y = words.top; y < words.bottom; y += 2)
        for (let x = words.left; x < words.right; x += 2) if (solid(x, y)) hits++;
      let pile = 0;
      for (let y = button.bottom; y < innerHeight; y += 2)
        for (let x = 0; x < innerWidth; x += 2) if (solid(x, y)) pile++;
      return {
        text: hits / ((words.width / 2) * (words.height / 2)),
        below: pile / ((innerWidth / 2) * ((innerHeight - button.bottom) / 2)),
      };
    });
    expect(text, `${width}×${height}: cereal debajo de la frase`).toBe(0);
    // Con el doble de quinoa, todo cayendo, el montón cubre entre 0,41 (1440) y 0,80
    // (celular). Con la mitad, que era lo de antes, cubría entre 0,24 y 0,51: este mínimo no
    // lo deja volver.
    expect(below, `${width}×${height}: muy poco cereal`).toBeGreaterThan(0.35);
  }
});

/** Píxeles con cereal en el cuadrado de lado 2·half alrededor de (x, y), en px de CSS. */
const cerealAt = ([x, y, half]: readonly [number, number, number]) => {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-hero] canvas');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return -1;
  const scale = canvas.width / canvas.getBoundingClientRect().width;
  const side = Math.round(2 * half * scale);
  const { data } = ctx.getImageData(
    Math.round((x - half) * scale),
    Math.round((y - half) * scale),
    side,
    side,
  );
  let solid = 0;
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 128) solid++;
  return solid;
};

/** Qué parte del canvas del cereal tiene cereal, desde la fracción `from` de su alto hacia abajo. */
const cerealShare = (from: number) => {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-hero] canvas');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return -1;
  const top = Math.round(canvas.height * from);
  const { data } = ctx.getImageData(0, top, canvas.width, canvas.height - top);
  let solid = 0;
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 128) solid++;
  return solid / (data.length / 4);
};

/** Lo más alto del cereal en la columna x, en px de CSS desde arriba del canvas. */
const cerealTop = (x: number) => {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-hero] canvas');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return 0;
  const scale = canvas.width / canvas.getBoundingClientRect().width;
  const { data } = ctx.getImageData(Math.round(x * scale), 0, 1, canvas.height);
  for (let y = 0; y < canvas.height; y++) if ((data[y * 4 + 3] ?? 0) > 200) return y / scale;
  return canvas.height / scale;
};

test('con movimiento reducido también cae el cereal', async ({ page }) => {
  // La marca quiere las animaciones en todos los dispositivos.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.locator('html')).toHaveClass(/\bmueve\b/);
  await page.locator('[data-escena][data-apilado]').waitFor({ state: 'attached', timeout: 20_000 });
  expect(await page.evaluate(cerealShare, 0.5)).toBeGreaterThan(0.05);
});

test('si la página abre más abajo, el cereal cae al volver a la portada', async ({ page }) => {
  await page.goto('./#eventos');
  await page.waitForTimeout(2500);
  // La portada quedó fuera de la pantalla: la caída espera.
  const { scroll, screen } = await page.evaluate(() => ({ scroll: scrollY, screen: innerHeight }));
  expect(scroll).toBeGreaterThan(screen);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.locator('[data-escena][data-apilado]').waitFor({ state: 'attached', timeout: 20_000 });
  // El montón queda abajo: en la mitad de abajo de la portada tiene que haber cereal.
  expect(await page.evaluate(cerealShare, 0.5)).toBeGreaterThan(0.05);
});

test('si la ventana cambia con el carrito abierto, el cereal se rehace al cerrarlo', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'El carrito detiene el scroll solo con mouse');
  // Aquí la barra de scroll no ocupa espacio, como en un Mac con trackpad: cerrar el carrito no
  // cambia el escenario. Con la barra a la vista, la prueba está en barra-de-scroll.spec.ts.
  await page.addInitScript(countBuilds);
  await page.goto('./');
  await page.locator('html.lenis').waitFor({ state: 'attached' });
  await expect.poll(() => cerealBuilds(page), { timeout: 15000 }).toBe(1);
  await resizeWithCartOpen(page);
});

test('arrastrar el cereal no selecciona texto y, al soltarlo, la animación se detiene', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Con el mouse');
  await page.addInitScript(() => {
    // Cada cuadro del cereal empieza limpiando su canvas: aquí se anota cuándo.
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    const frames: number[] = [];
    Object.assign(window, { cerealFrames: frames });
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.closest('[data-hero]')) frames.push(performance.now());
      return clear.apply(this, args);
    };
  });
  await page.goto('./');
  await page.waitForTimeout(6500);
  const { width } = page.viewportSize() ?? { width: 0 };
  const x = Math.round(width * 0.2);
  const y = (await page.evaluate(cerealTop, x)) + 8;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(x + i * 10, y - i * 4);
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
  expect(await page.evaluate(() => String(getSelection()))).toBe('');
  // Al soltar, todo vuelve a dormirse en unos segundos y el canvas deja de dibujarse.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const { cerealFrames } = window as unknown as { cerealFrames: number[] };
          return cerealFrames.filter((t) => t > performance.now() - 500).length;
        }),
      { timeout: 6000, intervals: [500] },
    )
    .toBe(0);
});

test('con dos dedos, la pieza del primero no se queda colgada en el aire', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Basta con una vez');
  await page.goto('./');
  await page.waitForTimeout(6500);
  const { width } = page.viewportSize() ?? { width: 0 };
  const [xa, xb] = [Math.round(width * 0.3), Math.round(width * 0.75)];
  const ya = (await page.evaluate(cerealTop, xa)) + 6;
  const yb = (await page.evaluate(cerealTop, xb)) + 6;
  const finger = (type: string, id: number, x: number, y: number) =>
    page.evaluate(
      ([type, id, x, y]) => {
        const canvas = document.querySelector('[data-hero] canvas');
        const box = canvas?.getBoundingClientRect();
        if (!canvas || !box) return;
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: id,
            pointerType: 'touch',
            isPrimary: id === 1,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: box.left + x,
            clientY: box.top + y,
            bubbles: true,
          }),
        );
      },
      [type, id, x, y] as const,
    );
  // El primer dedo sube una pieza; el segundo agarra otra y los dos se levantan.
  await finger('pointerdown', 1, xa, ya);
  for (let i = 1; i <= 30; i++) {
    await finger('pointermove', 1, xa, ya - (160 * i) / 30);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(600);
  expect(await page.evaluate(cerealAt, [xa, ya - 160, 22] as const)).toBeGreaterThan(0);
  await finger('pointerdown', 2, xb, yb);
  await page.waitForTimeout(100);
  await finger('pointerup', 2, xb, yb);
  await finger('pointerup', 1, xa, ya - 160);
  await page.waitForTimeout(3000);
  expect(await page.evaluate(cerealAt, [xa, ya - 160, 22] as const)).toBe(0);
});

test('la mano izquierda del inicio se ve entera y, en horizontal, su bolsa no pisa el titular', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Los tamaños se ponen a mano');
  for (const [width, height] of [
    [390, 664],
    [762, 780],
    [844, 390],
    [1024, 768],
    [1440, 900],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    const img = page.locator('[data-mano="familiar"] img');
    await img.evaluate((el: HTMLImageElement) => el.decode());
    // Se mide cuando la mano terminó de entrar (0,6 s de animación), no a un tiempo fijo: con
    // la máquina cargada, la entrada empieza tarde.
    await page.locator('[data-mano="familiar"]').evaluate(async (hand) => {
      await Promise.all(
        hand.getAnimations({ subtree: true }).map((animation) => animation.finished),
      );
    });
    const { hidden, under } = await img.evaluate(async (el: HTMLImageElement) => {
      const box = el.getBoundingClientRect();
      const canvas = new OffscreenCanvas(Math.round(box.width), Math.round(box.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return { hidden: 1, under: 1 };
      ctx.drawImage(
        await createImageBitmap(await (await fetch(el.currentSrc)).blob()),
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let under = 0;
      for (const line of document.querySelectorAll('[data-titulo] .linea')) {
        const range = document.createRange();
        range.selectNodeContents(line);
        const text = range.getBoundingClientRect();
        for (let y = Math.max(0, text.top - box.top); y < text.bottom - box.top; y += 2)
          for (let x = Math.max(0, text.left - box.left); x < text.right - box.left; x += 2)
            if (y < canvas.height && x < canvas.width)
              if ((data[(Math.round(y) * canvas.width + Math.round(x)) * 4 + 3] ?? 0) > 40) under++;
      }
      return { hidden: -box.left / box.width, under };
    });
    expect(hidden, `${width}×${height}: mano escondida`).toBeLessThan(0.05);
    // En pantallas horizontales la bolsa va al lado del titular, nunca debajo.
    if (width > height) expect(under, `${width}×${height}: bolsa debajo del titular`).toBe(0);
  }
});

test('las columnas angostas, las notas y las entradas van a la izquierda y sin guiones', async ({
  page,
}) => {
  const align = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => {
        element.closest('details')?.setAttribute('open', '');
        const { textAlign, hyphens } = getComputedStyle(element);
        return `${textAlign} ${hyphens}`;
      });
  await page.goto('./');
  expect(await align('.cereal .aviso p')).toBe('start manual');
  expect(await align('.combo .voz figcaption p')).toBe('start manual');
  await page.goto('producto/familiar-300/');
  expect(await align('.info .aviso p')).toBe('start manual');
  expect(await align('.info .lead')).toBe('start manual');
  await page.goto('producto/combo/');
  expect(await align('.info .nota')).toBe('start manual');
  await page.goto('producto/scoop/');
  expect(await align('.mas .video figcaption p')).toBe('start manual');
});

test('sin la base ni el pago en línea, los textos legales no nombran a Bold ni la base', async ({
  page,
}) => {
  for (const path of ['legal/privacidad/', 'legal/terminos/']) {
    await page.goto(path);
    await expect(page.locator('article.pagina')).not.toContainText('Bold');
    await expect(page.locator('article.pagina')).not.toContainText('base de datos');
  }
});
