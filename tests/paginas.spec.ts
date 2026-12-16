import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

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
    await page.emulateMedia({ reducedMotion: 'reduce' });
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
  await page.evaluate(() => window.scrollTo({ top: innerHeight * 0.72, behavior: 'instant' }));
  await expect
    .poll(async () => ((await hand.boundingBox())?.x ?? 0) + (start?.width ?? 0))
    .toBeLessThan(20);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect
    .poll(async () => Math.abs(((await hand.boundingBox())?.x ?? 999) - (start?.x ?? 0)))
    .toBeLessThan(30);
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

test('sin JavaScript se puede leer todo y pedir por WhatsApp', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL ?? '' });
  const page = await context.newPage();
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Las etiquetas no las entendía nadie.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pedir el combo' })).toHaveCount(0);
  // El portafolio de eventos también se lee sin JavaScript.
  await expect(page.getByRole('heading', { name: 'Encuentro Besties' })).toBeAttached();
  await page.locator('[data-hero]').getByRole('link', { name: 'Pedir por WhatsApp' }).click();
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

test('el montón de cereal llega hasta el botón sin tapar la frase', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Los tamaños se ponen a mano');
  // Con movimiento reducido el cereal aparece ya apilado, siempre igual.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height] of [
    [375, 553],
    [390, 664],
    [762, 780],
    [1024, 768],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await page.locator('[data-escena][data-apilado]').waitFor({ state: 'attached' });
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
    // Con racimos chicos y granos sueltos, el montón cubre entre 0,24 (1440) y 0,5 (celular).
    expect(below, `${width}×${height}: muy poco cereal`).toBeGreaterThan(0.2);
  }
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
