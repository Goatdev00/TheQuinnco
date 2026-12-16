import { expect, test, type Page } from '@playwright/test';
import { add, catchWhatsapp, fillForm, openCart } from './ayudas';

const BASE = 'https://prueba.supabase.test';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

/** La clave de error de `bold-checkout` según el estado HTTP, como la responde la función. */
const CHECKOUT_ERRORS: Record<number, string> = {
  404: 'pedido',
  409: 'no_pagable',
  429: 'intentos',
};

interface Fake {
  /** Estado HTTP de `bold-checkout` en cada llamada (1, 2, …). */
  checkout?: (call: number) => number;
  /** Lo que dice la base del pago en cada consulta (1, 2, …) y de qué referencia. */
  status?: (call: number, reference: string) => string | null;
  /** Si la librería de Bold carga cada vez que se pide (1, 2, …). */
  library?: (call: number) => boolean;
  /** Se espera antes de responder cada llamada a `bold-checkout`. */
  hold?: () => Promise<unknown>;
}

/**
 * Simula Supabase y la librería de Bold. La librería falsa no va a Bold: deja en la
 * dirección la configuración con la que se abrió el pago, para revisarla.
 */
async function fakeBackend(
  page: Page,
  { checkout = () => 200, status = () => 'pendiente', library = () => true, hold }: Fake = {},
) {
  const calls = {
    orders: [] as Record<string, string>[],
    sessions: [] as Record<string, string>[],
    statuses: [] as string[],
    libraries: 0,
  };
  await page.route(`${BASE}/**`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(request.url()).pathname;
    const body = (request.postDataJSON() ?? {}) as Record<string, string>;
    if (path.endsWith('/rpc/create_order')) {
      calls.orders.push(body);
      return route.fulfill({ json: body.p_code, headers: cors });
    }
    if (path.endsWith('/functions/v1/bold-checkout')) {
      calls.sessions.push(body);
      const call = calls.sessions.length;
      await hold?.();
      const code = checkout(call);
      if (code !== 200)
        return route.fulfill({
          status: code,
          json: { error: CHECKOUT_ERRORS[code] ?? 'base' },
          headers: cors,
        });
      return route.fulfill({
        json: {
          orderId: `${body.code}-abcd${call}234-p`,
          amount: '77800',
          currency: 'COP',
          integritySignature: 'a'.repeat(64),
          apiKey: 'identidad-de-prueba',
          description: `Pedido The Quinn Co ${body.code}`,
        },
        headers: cors,
      });
    }
    if (path.endsWith('/rpc/payment_status')) {
      const reference = body.p_reference ?? '';
      calls.statuses.push(reference);
      return route.fulfill({ json: status(calls.statuses.length, reference), headers: cors });
    }
    return route.fulfill({ json: null, headers: cors });
  });
  await page.route('https://checkout.bold.co/**', (route) => {
    if (!route.request().url().endsWith('/boldPaymentButton.js'))
      return route.fulfill({ contentType: 'text/html', body: '<title>Bold</title>' });
    calls.libraries += 1;
    if (!library(calls.libraries)) return route.abort();
    return route.fulfill({
      contentType: 'text/javascript',
      body: `window.BoldCheckout = class {
        constructor(config) { this.config = config; }
        open() { location.href = 'https://checkout.bold.co/btn?config=' + encodeURIComponent(JSON.stringify(this.config)); }
      };`,
    });
  });
  return calls;
}

const boldConfig = (page: Page): Record<string, string> =>
  JSON.parse(new URL(page.url()).searchParams.get('config') ?? '{}');

/** La nota del pago abierto que queda en el navegador, o `null`. */
const paymentNote = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('tqc:pago') ?? 'null'));

/** El carrito guardado en el navegador: SKU y cantidad. */
const cartState = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('tqc:carrito') ?? '{}'));

/** Con el reloj falso, adelanta de consulta en consulta hasta que `done` se cumpla. */
async function advanceUntil(page: Page, statuses: string[], done: () => Promise<boolean>) {
  for (let i = 0; i < 30 && !(await done()); i++) {
    const before = statuses.length;
    await page.clock.runFor(3000);
    await expect.poll(async () => statuses.length > before || (await done())).toBe(true);
  }
}

/**
 * Vuelta de Bold con el pago en curso y, en la base, el rechazo de otra transacción: la página
 * espera sin ofrecer otro pago y muestra el pago cuando la base lo confirma. Con el reloj falso.
 */
async function waitsPastOldRejection(
  page: Page,
  statuses: string[],
  path: string,
  approve: () => void,
) {
  const before = statuses.length;
  await page.goto(path);
  const rejected = page.getByRole('heading', { name: 'Tu pago no pasó.' });
  // La del carrito y dos de la página: la primera vio el rechazo y siguió esperando.
  await advanceUntil(
    page,
    statuses,
    async () => statuses.length >= before + 3 || (await rejected.isVisible()),
  );
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeHidden();
  approve();
  const paid = page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' });
  await advanceUntil(page, statuses, () => paid.isVisible());
  await expect(paid).toBeVisible();
}

/** Cuántos productos dice el botón del carrito. */
const cartCount = (page: Page) => page.getByRole('link', { name: /^Carrito/ });

/** El texto del enlace de WhatsApp, con espacios normales. */
async function chatText(page: Page): Promise<string> {
  const chat = page.locator('[data-pago-whatsapp]');
  const text = new URL((await chat.getAttribute('href')) ?? '').searchParams.get('text') ?? '';
  return text.replaceAll(' ', ' ');
}

/** Pack 7 días a Cali: $ 59.800 + $ 18.000 de envío. */
async function payPack(page: Page) {
  await page.goto('./');
  await add(page, 'pack-7');
  await page.goto('checkout/');
  await fillForm(page);
  await page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ }).click();
  await page.waitForURL('https://checkout.bold.co/btn**');
  return boldConfig(page);
}

/** Como si el navegador devolviera la página congelada al usar Atrás. */
const restore = (page: Page) =>
  page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );

/** «Ir al contenido» con el teclado: otra entrada del historial, en la misma página. */
async function skipToContent(page: Page) {
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Ir al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#contenido$/);
}

test('pagar en línea registra el pedido y abre Bold con lo que firmó el servidor', async ({
  page,
}) => {
  const calls = await fakeBackend(page);
  await page.goto('./');
  await add(page, 'pack-7');
  await page.goto('checkout/');
  const methods = page.getByRole('group', { name: 'Medio de pago' });
  for (const name of ['Tarjeta de crédito', 'Tarjeta débito', 'PSE', 'Nequi', 'Pedir por WhatsApp'])
    await expect(methods.getByRole('radio', { name: new RegExp(`^${name}`) })).toBeEnabled();
  await expect(methods.getByRole('radio', { name: /^Tarjeta de crédito/ })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Ir a pagar' })).toBeVisible();

  await fillForm(page);
  await methods.getByRole('radio', { name: /^PSE/ }).check();
  await page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ }).click();
  await page.waitForURL('https://checkout.bold.co/btn**');

  // El navegador manda SKU, cantidades y datos, nunca precios ni el valor a cobrar.
  expect(calls.orders).toHaveLength(1);
  const [order] = calls.orders;
  expect(order).toMatchObject({ p_payment: 'bold', p_zone: 'principal', p_city: 'Cali' });
  expect(JSON.stringify(order)).not.toMatch(/59800|18000|77800/);
  expect(calls.sessions).toEqual([{ code: order?.p_code, phone: '3001234567' }]);
  expect(calls.libraries).toBe(1);

  const config = boldConfig(page);
  expect(config).toMatchObject({
    orderId: `${order?.p_code}-abcd1234-p`,
    amount: '77800',
    currency: 'COP',
    integritySignature: 'a'.repeat(64),
    apiKey: 'identidad-de-prueba',
  });
  // Bold solo acepta direcciones https. Aquí la página es http: va la del sitio publicado
  // (si SITE_URL es https) o ninguna, nunca la local.
  for (const [key, path] of [
    ['redirectionUrl', 'gracias'],
    ['originUrl', 'checkout'],
  ] as const) {
    const value = config[key];
    if (value !== undefined) expect(value).toMatch(new RegExp(`^https://[^/]+/(.+/)?${path}/$`));
  }
  expect(JSON.parse(config.customerData ?? '{}')).toMatchObject({
    fullName: 'Ana Pérez',
    phone: '3001234567',
  });
});

test('en https, Bold vuelve a la misma dirección de la página', async ({ page, baseURL }) => {
  // El servidor de prueba es http. Una dirección https de mentira lo sirve tal cual,
  // como queda publicado.
  const local = new URL(baseURL ?? 'http://localhost/');
  const site = `https://tienda.prueba${local.pathname}`;
  await page.route('https://tienda.prueba/**', async (route) => {
    const { pathname, search } = new URL(route.request().url());
    const response = await route.fetch({ url: `${local.origin}${pathname}${search}` });
    return route.fulfill({ response });
  });
  await fakeBackend(page);
  await page.goto(site);
  await add(page, 'pack-7');
  await page.goto(`${site}checkout/`);
  await fillForm(page);
  await page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ }).click();
  await page.waitForURL('https://checkout.bold.co/btn**');
  expect(boldConfig(page)).toMatchObject({
    redirectionUrl: `${site}gracias/`,
    originUrl: `${site}checkout/`,
  });
});

test('a otro municipio solo se pide por WhatsApp, y la página dice por qué', async ({ page }) => {
  await fakeBackend(page);
  await page.goto('./');
  await add(page, 'mini-50');
  await page.goto('checkout/');
  await page.getByLabel('Ciudad').selectOption('Otro municipio');
  for (const name of ['Tarjeta de crédito', 'Tarjeta débito', 'PSE', 'Nequi'])
    await expect(page.getByRole('radio', { name: new RegExp(`^${name}`) })).toBeDisabled();
  await expect(page.getByRole('radio', { name: /^Pedir por WhatsApp/ })).toBeChecked();
  await expect(page.getByText('Con otro municipio, el pedido sigue por WhatsApp')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar pedido por WhatsApp' })).toBeVisible();

  // Con una ciudad de la lista vuelve lo que se había elegido.
  await page.getByLabel('Ciudad').selectOption('Bogotá');
  await expect(page.getByRole('radio', { name: /^Tarjeta de crédito/ })).toBeChecked();
  await expect(page.getByRole('button', { name: /^Pagar \$\s?19\.500$/ })).toBeVisible();
});

test('si Bold no abre, avisa, reintenta con el mismo pedido y deja seguir por WhatsApp', async ({
  page,
}) => {
  const sent = await catchWhatsapp(page);
  const calls = await fakeBackend(page, { checkout: () => 502 });
  await page.goto('./');
  await add(page, 'familiar-300');
  await page.goto('checkout/');
  await fillForm(page);
  const pay = page.getByRole('button', { name: /^Pagar/ });
  const alert = page.locator('.pedido [role="alert"]');
  await pay.click();
  await expect(alert).toHaveText(
    'No pudimos abrir el pago en línea. Intenta de nuevo o pide por WhatsApp.',
  );
  // Mientras abría, el botón estuvo apagado: el foco vuelve a él y no salta al inicio.
  await expect(pay).toBeFocused();
  await pay.click();
  await expect.poll(() => calls.sessions.length).toBe(2);
  expect(calls.orders).toHaveLength(1);
  expect(calls.sessions[1]).toEqual(calls.sessions[0]);

  await page.getByRole('button', { name: 'Mejor pedir por WhatsApp' }).click();
  await expect(page.getByRole('radio', { name: /^Pedir por WhatsApp/ })).toBeChecked();
  await expect(alert).toBeHidden();
  // El botón que se esconde deja el foco en el de enviar.
  const send = page.getByRole('button', { name: 'Enviar pedido por WhatsApp' });
  await expect(send).toBeFocused();
  await send.click();
  await page.waitForURL('https://wa.me/**');
  expect(sent()?.searchParams.get('text')).toContain('Pago: lo acordamos por aquí.');
});

test('con el tope de intentos del pedido, el foco pasa a pedir por WhatsApp', async ({ page }) => {
  await fakeBackend(page, { checkout: () => 429 });
  await page.goto('./');
  await add(page, 'pack-7');
  await page.goto('checkout/');
  await fillForm(page);
  await page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ }).click();
  await expect(page.locator('.pedido [role="alert"]')).toHaveText(
    'Este pedido ya tuvo muchos intentos de pago. Pídelo por WhatsApp.',
  );
  // Pagar otra vez no sirve: el foco no vuelve a «Pagar».
  await expect(page.getByRole('button', { name: 'Mejor pedir por WhatsApp' })).toBeFocused();
});

test('si la librería de Bold no carga, no gasta un intento del pedido', async ({ page }) => {
  const calls = await fakeBackend(page, { library: (n) => n > 1 });
  await page.goto('./');
  await add(page, 'pack-7');
  await page.goto('checkout/');
  await fillForm(page);
  const pay = page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ });
  await pay.click();
  await expect(page.locator('.pedido [role="alert"]')).toHaveText(
    'No pudimos abrir el pago en línea. Intenta de nuevo o pide por WhatsApp.',
  );
  expect(calls.sessions).toHaveLength(0);

  await pay.click();
  await page.waitForURL('https://checkout.bold.co/btn**');
  expect(calls.orders).toHaveLength(1);
  expect(calls.sessions).toHaveLength(1);
});

test('mientras se abre el pago, el resumen no cambia y la nota lleva lo que se cobra', async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await fakeBackend(page, { hold: () => held });
  await page.goto('./');
  await add(page, 'pack-7');
  await page.goto('checkout/');
  await fillForm(page);
  await page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ }).click();
  await expect(page.getByRole('button', { name: 'Abriendo el pago…' })).toBeDisabled();
  const summary = page.locator('.resumen');
  await expect(summary.getByRole('button', { name: 'Quitar uno de Pack 7 días' })).toBeDisabled();
  await expect(summary.getByRole('button', { name: 'Agregar uno de Pack 7 días' })).toBeDisabled();

  // El cajón del carrito sigue abierto a cambios: el pedido que se cobra no cambia.
  await openCart(page);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Agregar uno de Pack 7 días' })
    .click();
  await expect(page.getByRole('dialog').locator('output').first()).toHaveText('2');
  release();
  await page.waitForURL('https://checkout.bold.co/btn**');

  const { origins } = await page.context().storageState();
  const stored = origins
    .flatMap((origin) => origin.localStorage)
    .find((item) => item.name === 'tqc:pago');
  expect(JSON.parse(stored?.value ?? '{}')).toMatchObject({ cart: '[["pack-7",1]]' });
});

test('al volver de Bold, la página confirma el pago con la base y vacía el carrito', async ({
  page,
}) => {
  // Las dos primeras consultas (la del carrito y la primera de la página) siguen pendientes.
  const calls = await fakeBackend(page, { status: (n) => (n < 3 ? 'pendiente' : 'pagado') });
  const { orderId } = await payPack(page);

  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=approved`);
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();
  await expect(page).toHaveTitle('Estamos confirmando tu pago · The Quinn Co');
  await expect(page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' })).toBeVisible({
    timeout: 10_000,
  });
  await expect(page).toHaveTitle('Listo: tu pedido está pagado · The Quinn Co');
  expect(new Set(calls.statuses)).toEqual(new Set([orderId]));
  await expect(page.locator('[data-pago-texto]')).toContainText(
    'Envíanos el pedido por WhatsApp y coordinamos la entrega.',
  );
  await expect(page.getByRole('link', { name: 'Enviar pedido por WhatsApp' })).toBeVisible();

  // En Bold se vuelve a elegir el medio: el mensaje no nombra el que se marcó en la lista.
  const message = await chatText(page);
  expect(message).toContain(`Pago: en línea con Bold, aprobado. Referencia: ${orderId}`);
  expect(message).not.toContain('Tarjeta de crédito');
  expect(message).toContain('Total con envío: $ 77.800');
  await expect(page.locator('[data-pago] .recibo .total')).toHaveText(/77\.800/);
  await expect(cartCount(page)).toContainText('0');
  expect(await paymentNote(page)).toBeNull();
});

test('un rechazo de un intento anterior no tapa el pago que Bold aprobó', async ({ page }) => {
  // La base sigue en el rechazo de antes hasta que llega el aviso de este intento.
  await fakeBackend(page, { status: (n) => (n <= 2 ? 'rechazado' : 'pagado') });
  const { orderId } = await payPack(page);

  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=approved`);
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' })).toBeVisible({
    timeout: 15_000,
  });
});

test('con el pago en curso, un rechazo que llega después es de este pago', async ({ page }) => {
  // PSE o Nequi: Bold devuelve el pago en curso y el banco lo rechaza después.
  let base = 'pendiente';
  const calls = await fakeBackend(page, { status: () => base });
  const { orderId } = await payPack(page);

  await page.clock.install();
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=pending`);
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();
  // Tres consultas: la del carrito y al menos dos de la página, que ya vio el pago pendiente.
  await advanceUntil(page, calls.statuses, async () => calls.statuses.length >= 3);
  base = 'rechazado';
  const rejected = page.getByRole('heading', { name: 'Tu pago no pasó.' });
  const retry = page.getByRole('button', { name: 'Intentar de nuevo' });
  await advanceUntil(page, calls.statuses, () => rejected.isVisible());
  await expect(rejected).toBeVisible();
  await expect(retry).toBeVisible();

  // Al recargar, la página recuerda que vio el pago pendiente: el rechazo sigue siendo final.
  await page.reload();
  await expect(rejected).toBeVisible();
  await expect(retry).toBeVisible();
});

test('tras «Ir al contenido», recargar no vuelve dudoso el rechazo', async ({ page }) => {
  let base = 'pendiente';
  const calls = await fakeBackend(page, { status: () => base });
  const { orderId } = await payPack(page);

  await page.clock.install();
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=pending`);
  await advanceUntil(page, calls.statuses, async () => calls.statuses.length >= 3);
  base = 'rechazado';
  const rejected = page.getByRole('heading', { name: 'Tu pago no pasó.' });
  await advanceUntil(page, calls.statuses, () => rejected.isVisible());
  await expect(rejected).toBeVisible();

  // La entrada nueva lleva también lo que la página ya vio.
  await skipToContent(page);
  await page.reload();
  await expect(rejected).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
});

test('si «Ir al contenido» se usó antes de ver el pago pendiente, Atrás lo recuerda', async ({
  page,
}) => {
  // La base aún no responde cuando se usa el enlace.
  let base: string | null = null;
  const calls = await fakeBackend(page, { status: () => base });
  const { orderId } = await payPack(page);

  await page.clock.install();
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=pending`);
  // La consulta del carrito y la primera de la página.
  await expect.poll(() => calls.statuses.length).toBe(2);
  await skipToContent(page);
  base = 'pendiente';
  const before = calls.statuses.length;
  await advanceUntil(page, calls.statuses, async () => calls.statuses.length > before);
  base = 'rechazado';
  const rejected = page.getByRole('heading', { name: 'Tu pago no pasó.' });
  await advanceUntil(page, calls.statuses, () => rejected.isVisible());
  await expect(rejected).toBeVisible();

  // Con Atrás vuelve a la entrada sin #contenido, en la misma página, y se recarga.
  await page.goBack();
  await expect(page).not.toHaveURL(/#contenido$/);
  await page.reload();
  await expect(rejected).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
});

// Bold deja cambiar de medio dentro del mismo pago, con la misma referencia. En la vuelta con
// el pago en curso, el rechazo que ya estaba en la base es del medio anterior, aunque otra
// visita haya visto antes el pago pendiente.
test('otra vuelta con el pago en curso no hereda lo que vio la anterior', async ({ page }) => {
  let base = 'pendiente';
  const calls = await fakeBackend(page, { status: () => base });
  const { orderId } = await payPack(page);
  const path = `gracias/?bold-order-id=${orderId}&bold-tx-status=pending`;

  // PSE en curso: la página ve el pago pendiente y después el rechazo del banco.
  await page.clock.install();
  await page.goto(path);
  await advanceUntil(page, calls.statuses, async () => calls.statuses.length >= 3);
  base = 'rechazado';
  const rejected = page.getByRole('heading', { name: 'Tu pago no pasó.' });
  await advanceUntil(page, calls.statuses, () => rejected.isVisible());
  await expect(rejected).toBeVisible();

  // Con Atrás vuelve al pago de Bold y sigue con Nequi, que queda en curso.
  await page.goBack();
  await page.waitForURL('https://checkout.bold.co/btn**');
  await waitsPastOldRejection(page, calls.statuses, path, () => {
    base = 'pagado';
  });
});

test('la vuelta del rechazo antes del aviso no vuelve final el de otro medio', async ({ page }) => {
  let base = 'pendiente';
  const calls = await fakeBackend(page, { status: () => base });
  const { orderId } = await payPack(page);

  // Se rechaza la tarjeta y Bold devuelve antes de su aviso: la base aún dice pendiente.
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
  await expect(page.getByRole('heading', { name: 'Tu pago no pasó.' })).toBeVisible();

  // Llega el aviso del rechazo. Con Atrás vuelve al pago de Bold y sigue con PSE.
  base = 'rechazado';
  await page.clock.install();
  await waitsPastOldRejection(
    page,
    calls.statuses,
    `gracias/?bold-order-id=${orderId}&bold-tx-status=pending`,
    () => {
      base = 'pagado';
    },
  );
});

test('la visita de Atrás que sigue el intento nuevo no vuelve final su rechazo', async ({
  page,
}) => {
  let base = 'rechazado';
  const calls = await fakeBackend(page, { status: () => base });
  const { orderId } = await payPack(page);
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await page.waitForURL('https://checkout.bold.co/btn**');
  const latest = boldConfig(page).orderId ?? '';

  // Atrás antes de pagar: la página del intento rechazado sigue el nuevo, que está pendiente.
  base = 'pendiente';
  await page.clock.install();
  const before = calls.statuses.length;
  await page.goBack();
  await advanceUntil(page, calls.statuses, async () => calls.statuses.length >= before + 3);
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();

  // En Bold se rechaza la tarjeta y sigue con PSE, con la misma referencia.
  base = 'rechazado';
  await waitsPastOldRejection(
    page,
    calls.statuses,
    `gracias/?bold-order-id=${latest}&bold-tx-status=pending`,
    () => {
      base = 'pagado';
    },
  );
});

test('un pago rechazado deja intentar de nuevo con el mismo pedido', async ({ page }) => {
  const calls = await fakeBackend(page);
  const { orderId } = await payPack(page);

  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
  await expect(page.getByRole('heading', { name: 'Tu pago no pasó.' })).toBeVisible();
  await expect(page).toHaveTitle('Tu pago no pasó · The Quinn Co');
  await expect(page.getByRole('link', { name: 'Pedir por WhatsApp' })).toBeVisible();
  // El carrito sigue ahí para intentarlo otra vez.
  await expect(cartCount(page)).toContainText('1');

  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await page.waitForURL('https://checkout.bold.co/btn**');
  expect(calls.orders).toHaveLength(1);
  expect(calls.sessions).toHaveLength(2);
  expect(calls.sessions[1]).toEqual(calls.sessions[0]);
  expect(boldConfig(page).orderId).toBe(`${calls.orders[0]?.p_code}-abcd2234-p`);
});

test('con el tope de intentos, lo dice en un rojo que se lee y deja WhatsApp como el camino', async ({
  page,
}) => {
  await fakeBackend(page, { checkout: (n) => (n === 1 ? 200 : 429) });
  const { orderId } = await payPack(page);
  const code = orderId?.slice(0, 'TQC-XXXXXX'.length);

  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
  const retry = page.getByRole('button', { name: 'Intentar de nuevo' });
  const chat = page.getByRole('link', { name: 'Pedir por WhatsApp' });
  const lead = page.locator('[data-pago-texto]');
  await expect(chat).toHaveClass(/secundario/);
  await retry.click();
  const alert = page.locator('[data-pago-error]');
  // El tope de intentos es por pedido: esperar no sirve.
  await expect(alert).toHaveText('Este pedido ya tuvo muchos intentos de pago.');
  // Reintentar ya no sirve: el botón se va, la entrada no lo ofrece y WhatsApp pasa al frente.
  const noRetry = `Bold no aprobó el pago del pedido ${code}. Pídelo por WhatsApp y ahí acordamos el pago.`;
  await expect(retry).toBeHidden();
  await expect(lead).toHaveText(noRetry);
  await expect(chat).not.toHaveClass(/secundario/);
  await expect(chat).toBeFocused();
  expect(await chatText(page)).toContain('Pago: lo acordamos por aquí.');
  expect(
    await alert.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.color, style.textAlign, style.hyphens];
    }),
  ).toEqual(['rgb(122, 31, 12)', 'start', 'manual']);

  // La pestaña lo recuerda: recargar no vuelve a ofrecer el reintento.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tu pago no pasó.' })).toBeVisible();
  await expect(lead).toHaveText(noRetry);
  await expect(retry).toBeHidden();
  await expect(chat).toBeVisible();
  await expect(chat).not.toHaveClass(/secundario/);
});

// Con Atrás se vuelve al pago de Bold y se paga con otro medio, o se paga en otra pestaña: la
// página sigue en el rechazo y bold-checkout responde 409. Antes del aviso, pregunta otra vez.
// La base también responde 409 si el pedido venció (24 horas) sin pagarse: eso no cambia, y
// reintentar ya no sirve. Si la base no contesta, no se sabe: se deja intentar otra vez.
for (const [name, after] of [
  ['ya quedó pagado, muestra el pago', 'pagado'],
  ['venció sin pagarse, deja WhatsApp como el camino', 'rechazado'],
  ['no se sabe porque la base no contesta, deja intentar otra vez', null],
] as const)
  test(`si reintentar no se puede y el pedido ${name}`, async ({ page }) => {
    let base: string | null = 'pendiente';
    const calls = await fakeBackend(page, {
      checkout: (n) => (n === 1 ? 200 : 409),
      status: () => base,
    });
    const { orderId } = await payPack(page);

    await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
    const rejected = page.getByRole('heading', { name: 'Tu pago no pasó.' });
    await expect(rejected).toBeVisible();
    // La consulta del carrito y la de la página ya respondieron.
    await expect.poll(() => calls.statuses.length).toBe(2);
    base = after;
    const retry = page.getByRole('button', { name: 'Intentar de nuevo' });
    await retry.click();
    await expect.poll(() => calls.statuses.length).toBe(3);
    expect(calls.sessions).toHaveLength(2);
    expect(calls.orders).toHaveLength(1);

    const alert = page.locator('[data-pago-error]');
    if (after === 'pagado') {
      const paid = page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' });
      await expect(paid).toBeVisible();
      // El botón se escondió: el foco pasa al titular.
      await expect(paid).toBeFocused();
      await expect(alert).toBeEmpty();
      expect(await chatText(page)).toContain(
        `Pago: en línea con Bold, aprobado. Referencia: ${orderId}`,
      );
      await expect(cartCount(page)).toContainText('0');
    } else if (after === 'rechazado') {
      await expect(alert).toHaveText('Este pedido ya no se puede pagar en línea.');
      await expect(rejected).toBeVisible();
      // El botón se va, la entrada no lo ofrece y WhatsApp pasa al frente, con el foco.
      await expect(retry).toBeHidden();
      await expect(page.locator('[data-pago-texto]')).toHaveText(
        `Bold no aprobó el pago del pedido ${orderId?.slice(0, 'TQC-XXXXXX'.length)}. Pídelo por WhatsApp y ahí acordamos el pago.`,
      );
      const chat = page.getByRole('link', { name: 'Pedir por WhatsApp' });
      await expect(chat).not.toHaveClass(/secundario/);
      await expect(chat).toBeFocused();
    } else {
      await expect(alert).toHaveText(
        'No pudimos abrir el pago en línea. Intenta de nuevo o pide por WhatsApp.',
      );
      await expect(rejected).toBeVisible();
      await expect(retry).toBeEnabled();
      // Mientras abría, el botón estuvo apagado: el foco vuelve a él.
      await expect(retry).toBeFocused();
    }
  });

test('si la base ya no tiene el pedido, reintentar se va y queda WhatsApp', async ({ page }) => {
  await fakeBackend(page, { checkout: (n) => (n === 1 ? 200 : 404) });
  const { orderId } = await payPack(page);

  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
  const retry = page.getByRole('button', { name: 'Intentar de nuevo' });
  await retry.click();
  await expect(page.locator('[data-pago-error]')).toHaveText(
    'Este pedido ya no se puede pagar en línea.',
  );
  await expect(retry).toBeHidden();
  await expect(page.locator('[data-pago-texto]')).toHaveText(
    `Bold no aprobó el pago del pedido ${orderId?.slice(0, 'TQC-XXXXXX'.length)}. Pídelo por WhatsApp y ahí acordamos el pago.`,
  );
  const chat = page.getByRole('link', { name: 'Pedir por WhatsApp' });
  await expect(chat).not.toHaveClass(/secundario/);
  await expect(chat).toBeFocused();
});

test('sin el pedido en la pestaña, el rechazo no promete reintentar', async ({ page }) => {
  // El banco puede devolver a otra pestaña o a otro navegador, sin el pedido guardado.
  await fakeBackend(page, { status: () => 'rechazado' });
  const reference = 'TQC-ABCDEF-abcd1234-p';
  await page.goto(`gracias/?bold-order-id=${reference}&bold-tx-status=rejected`);
  await expect(page.getByRole('heading', { name: 'Tu pago no pasó.' })).toBeVisible();
  await expect(page.locator('[data-pago-texto]')).toHaveText(
    'Bold no aprobó el pago del pedido TQC-ABCDEF. Escríbenos por WhatsApp y lo revisamos contigo.',
  );
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeHidden();
  // Sin el pedido, el mensaje no lo lleva: el botón dice que solo nos escribe.
  const chat = page.getByRole('link', { name: 'Escríbenos por WhatsApp' });
  await expect(chat).toBeVisible();
  await expect(chat).not.toHaveClass(/secundario/);
  expect(await chatText(page)).toBe(
    `Hola, quiero revisar el pago del pedido TQC-ABCDEF. Referencia: ${reference}.`,
  );
});

test('un pago anulado lo dice también en el mensaje de WhatsApp', async ({ page }) => {
  await fakeBackend(page, { status: () => 'anulado' });
  const { orderId } = await payPack(page);

  await page.goto(`gracias/?bold-order-id=${orderId}`);
  await expect(page.getByRole('heading', { name: 'Este pago se anuló.' })).toBeVisible();
  await expect(page).toHaveTitle('Este pago se anuló · The Quinn Co');
  // El mensaje lleva el pedido: la entrada y el botón lo dicen igual.
  await expect(page.locator('[data-pago-texto]')).toContainText(
    'Envíanos el pedido por WhatsApp y lo revisamos contigo.',
  );
  await expect(page.getByRole('link', { name: 'Enviar pedido por WhatsApp' })).toBeVisible();
  expect(await chatText(page)).toContain(
    `Pago: en línea con Bold, anulado. Referencia: ${orderId}`,
  );
});

test('si el pedido ya quedó pagado, no lo cobra otra vez y luego deja comprar de nuevo', async ({
  page,
}) => {
  // La primera consulta (la del carrito al volver) sigue pendiente; después ya está pagado.
  const calls = await fakeBackend(page, { status: (n) => (n === 1 ? 'pendiente' : 'pagado') });
  const { orderId } = await payPack(page);

  await page.goto('checkout/');
  await expect.poll(() => calls.statuses.length).toBe(1);
  await fillForm(page);
  await page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ }).click();
  await page.waitForURL(
    (url) =>
      url.pathname.endsWith('/gracias/') && url.searchParams.get('bold-order-id') === orderId,
  );
  await expect(page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' })).toBeVisible();
  await expect(cartCount(page)).toContainText('0');
  expect(calls.orders).toHaveLength(1);
  expect(calls.sessions).toHaveLength(1);

  // Pedir lo mismo otra vez es otra compra: otro pedido y otro pago.
  await page.goto('./');
  await add(page, 'pack-7');
  await page.goto('checkout/');
  await fillForm(page);
  await page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ }).click();
  await page.waitForURL('https://checkout.bold.co/btn**');
  expect(calls.orders).toHaveLength(2);
  expect(calls.orders[1]?.p_code).not.toBe(calls.orders[0]?.p_code);
  expect(boldConfig(page).orderId).toBe(`${calls.orders[1]?.p_code}-abcd2234-p`);
});

for (const [name, extra] of [
  ['se cambia la dirección', null],
  ['además se suma un scoop', 'scoop'],
] as const)
  test(`si el pedido ya quedó pagado y ${name}, no lo cobra otra vez`, async ({ page }) => {
    let base = 'pendiente';
    const calls = await fakeBackend(page, { status: () => base });
    const { orderId } = await payPack(page);

    if (extra) {
      await page.goto('./');
      await add(page, extra);
    }
    // Al volver, el formulario llega vacío y se escribe con otra dirección. El aviso de Bold
    // llega mientras tanto.
    await page.goto('checkout/');
    await expect.poll(() => calls.statuses.length).toBe(extra ? 2 : 1);
    base = 'pagado';
    await fillForm(page);
    await page.getByLabel('Dirección').fill('Calle 1 # 2-30, barrio Granada');
    await page.getByRole('button', { name: /^Pagar/ }).click();
    await page.waitForURL(
      (url) =>
        url.pathname.endsWith('/gracias/') && url.searchParams.get('bold-order-id') === orderId,
    );
    await expect(
      page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' }),
    ).toBeVisible();
    expect(calls.orders).toHaveLength(1);
    expect(calls.sessions).toHaveLength(1);
    // Lo pagado sale del carrito; lo que se sumó después se queda.
    await expect.poll(() => cartState(page)).toEqual(extra ? { [extra]: 1 } : {});
  });

for (const [name, sku] of [
  ['otros productos', 'scoop'],
  ['lo mismo', 'pack-7'],
] as const)
  test(`un pago que ya salió del carrito no frena otra compra de ${name}`, async ({
    page,
    context,
  }) => {
    const calls = await fakeBackend(page, { status: () => 'pagado' });
    const { orderId } = await payPack(page);

    // Otra pestaña saldó el pago: el pack salió del carrito y la nota se borró. El pedido de
    // esta pestaña no quedó marcado como pagado.
    const other = await context.newPage();
    await fakeBackend(other, { status: () => 'pagado' });
    await other.goto('./');
    await expect.poll(() => paymentNote(other)).toBeNull();
    expect(await cartState(other)).toEqual({});
    await other.close();

    await page.goto('./');
    await add(page, sku);
    await page.goto('checkout/');
    await fillForm(page);
    await page.getByRole('button', { name: /^Pagar/ }).click();
    await page.waitForURL(
      (url) => url.hostname === 'checkout.bold.co' || url.pathname.endsWith('/gracias/'),
    );
    expect(page.url()).toMatch(/^https:\/\/checkout\.bold\.co\/btn/);
    // Preguntó por el pago de antes y, como ya había salido del carrito, siguió como pedido
    // nuevo: lo del carrito no está pagado.
    expect(calls.statuses).toEqual([orderId]);
    expect(calls.orders).toHaveLength(2);
    expect(calls.orders[1]?.p_code).not.toBe(calls.orders[0]?.p_code);
    expect(boldConfig(page).orderId).toBe(`${calls.orders[1]?.p_code}-abcd2234-p`);
  });

for (const [name, after] of [
  ['la base confirma el pago', 'pagado'],
  ['la base no responde', null],
] as const)
  test(`si Bold ya no deja pagar el pedido y ${name}, no crea otro`, async ({ page }) => {
    // El aviso llega entre la consulta y el intento nuevo: la función responde 409. La consulta
    // del carrito y la de antes de pagar siguen pendientes; la de después del 409, no.
    const calls = await fakeBackend(page, {
      checkout: (n) => (n === 1 ? 200 : 409),
      status: (n) => (n <= 2 ? 'pendiente' : after),
    });
    const { orderId } = await payPack(page);

    await page.goto('checkout/');
    await expect.poll(() => calls.statuses.length).toBe(1);
    await fillForm(page);
    await page.getByRole('button', { name: /^Pagar \$\s?77\.800$/ }).click();
    if (after === 'pagado') {
      await page.waitForURL(
        (url) =>
          url.pathname.endsWith('/gracias/') && url.searchParams.get('bold-order-id') === orderId,
      );
      await expect(
        page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' }),
      ).toBeVisible();
    } else {
      await expect(page.locator('.pedido [role="alert"]')).toHaveText(
        'No pudimos abrir el pago en línea. Intenta de nuevo o pide por WhatsApp.',
      );
    }
    expect(calls.statuses.slice(0, 3)).toEqual([orderId, orderId, orderId]);
    expect(calls.sessions).toHaveLength(2);
    expect(calls.orders).toHaveLength(1);
  });

test('al volver con Atrás al pedido, revisa el pago y vacía el carrito si ya pasó', async ({
  page,
}) => {
  const calls = await fakeBackend(page, { status: (n) => (n === 1 ? 'pendiente' : 'pagado') });
  await payPack(page);

  await page.goto('checkout/');
  await expect.poll(() => calls.statuses.length).toBe(1);
  await expect(cartCount(page)).toContainText('1');
  await restore(page);
  await expect(page.getByText('Tu carrito está vacío')).toBeVisible();
  expect(calls.statuses).toHaveLength(2);
});

test('al volver con Atrás a la página de gracias, pregunta otra vez antes de reintentar', async ({
  page,
}) => {
  const calls = await fakeBackend(page, { status: (n) => (n <= 2 ? 'rechazado' : 'pagado') });
  const { orderId } = await payPack(page);

  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
  await expect(page.getByRole('heading', { name: 'Tu pago no pasó.' })).toBeVisible();
  await expect.poll(() => calls.statuses.length).toBe(2);
  await restore(page);
  await expect(page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeHidden();
});

test('al volver con Atrás a la página de un intento rechazado, sigue el intento nuevo', async ({
  page,
}) => {
  let base = 'rechazado';
  const calls = await fakeBackend(page, { status: () => base });
  const { orderId } = await payPack(page);
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await page.waitForURL('https://checkout.bold.co/btn**');
  const latest = boldConfig(page).orderId ?? '';

  // Con el intento nuevo, el pedido vuelve a pendiente. Bold lo aprueba, pero el aviso aún no
  // llega cuando se vuelve con Atrás a la página del intento rechazado.
  base = 'pendiente';
  const before = calls.statuses.length;
  await page.goBack();
  expect(new URL(page.url()).searchParams.get('bold-order-id')).toBe(orderId);
  // La del carrito y dos de la página: sigue esperando, no se quedó en el rechazo.
  await expect.poll(() => calls.statuses.length, { timeout: 10_000 }).toBeGreaterThan(before + 2);
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeHidden();
  base = 'pagado';
  await expect(page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' })).toBeVisible({
    timeout: 10_000,
  });
  expect(new Set(calls.statuses.slice(before))).toEqual(new Set([latest]));
});

test('si la página congelada es de un intento viejo, pasa al intento nuevo', async ({ page }) => {
  let base = 'rechazado';
  const calls = await fakeBackend(page, { status: () => base });
  const { orderId } = await payPack(page);
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=rejected`);
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();

  // Así queda la pestaña si «Intentar de nuevo» abrió otro intento y Atrás trae esta página
  // congelada: el pedido guardado ya tiene la referencia nueva.
  const latest = `${calls.orders[0]?.p_code}-nuevo234-p`;
  await page.evaluate((reference) => {
    const order = JSON.parse(sessionStorage.getItem('tqc:pedido') ?? '{}');
    sessionStorage.setItem('tqc:pedido', JSON.stringify({ ...order, reference }));
  }, latest);
  base = 'pendiente';
  await restore(page);
  await page.waitForURL(
    (url) =>
      url.searchParams.get('bold-order-id') === latest && !url.searchParams.has('bold-tx-status'),
  );
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeHidden();
  base = 'pagado';
  await expect(page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' })).toBeVisible({
    timeout: 10_000,
  });
});

test('de la página de gracias sale del carrito solo lo que se pagó', async ({ page }) => {
  const calls = await fakeBackend(page, { status: (n) => (n === 1 ? 'pendiente' : 'pagado') });
  const { orderId } = await payPack(page);

  // Mientras Bold confirmaba, el carrito cambió.
  await page.goto('./');
  await expect.poll(() => calls.statuses.length).toBe(1);
  await add(page, 'scoop');
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=approved`);
  await expect(page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' })).toBeVisible();
  await expect.poll(() => paymentNote(page)).toBeNull();
  // El pack pagado sale; el scoop que se agregó después se queda.
  await expect.poll(() => cartState(page)).toEqual({ scoop: 1 });
  await expect(cartCount(page)).toContainText('1');
});

for (const first of ['la página de gracias', 'el carrito de otra pestaña'] as const)
  test(`lo pagado sale del carrito una sola vez, aunque primero salde ${first}`, async ({
    page,
    context,
  }) => {
    let base = 'pendiente';
    await fakeBackend(page, { status: () => base });
    const { orderId } = await payPack(page);

    // Mientras se paga un pack, en otra pestaña se suma otro.
    const other = await context.newPage();
    await fakeBackend(other, { status: () => base });
    await other.goto('./');
    await add(other, 'pack-7');
    expect(await cartState(other)).toEqual({ 'pack-7': 2 });

    base = 'pagado';
    if (first === 'el carrito de otra pestaña') {
      // Cualquier página revisa el pago con el carrito, antes de que se vuelva a /gracias/.
      await other.reload();
      await expect.poll(() => paymentNote(other)).toBeNull();
      expect(await cartState(other)).toEqual({ 'pack-7': 1 });
    }
    await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=approved`);
    await expect(
      page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' }),
    ).toBeVisible();
    await expect.poll(() => paymentNote(page)).toBeNull();
    // Se pagó un pack: queda el que se sumó después.
    await expect.poll(() => cartState(page)).toEqual({ 'pack-7': 1 });
    await expect(cartCount(page)).toContainText('1');
  });

test('la página de gracias no borra la nota de otro pago', async ({ page }) => {
  const other = 'TQC-ZZZZZZ-abcd9234-p';
  const calls = await fakeBackend(page, {
    status: (n, reference) => (reference === other || n === 1 ? 'pendiente' : 'pagado'),
  });
  const { orderId } = await payPack(page);

  // En otra pestaña se abrió el pago de otro pedido.
  await page.goto('./');
  await expect.poll(() => calls.statuses.length).toBe(1);
  await page.evaluate(
    (reference) =>
      localStorage.setItem(
        'tqc:pago',
        JSON.stringify({ reference, cart: '[["pack-7",1]]', at: Date.now() }),
      ),
    other,
  );
  await page.goto(`gracias/?bold-order-id=${orderId}&bold-tx-status=approved`);
  await expect(page.getByRole('heading', { name: 'Listo: tu pedido está pagado.' })).toBeVisible();
  await expect.poll(() => calls.statuses.includes(other)).toBe(true);
  expect(await paymentNote(page)).toMatchObject({ reference: other });
  await expect(cartCount(page)).toContainText('1');
});

test('mientras espera, no reescribe el aviso en cada consulta', async ({ page }) => {
  const calls = await fakeBackend(page);
  const { orderId } = await payPack(page);

  await page.clock.install();
  await page.goto(`gracias/?bold-order-id=${orderId}`);
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();
  await page.evaluate(() => {
    const box = document.querySelector('[data-pago] .estado');
    const changes = { count: 0 };
    Object.assign(window, { changes });
    new MutationObserver((records) => {
      changes.count += records.length;
    }).observe(box as Node, { subtree: true, childList: true, characterData: true });
  });
  for (let i = 0; i < 3; i++) {
    const before = calls.statuses.length;
    await page.clock.runFor(3000);
    await expect.poll(() => calls.statuses.length).toBeGreaterThan(before);
  }
  expect(
    await page.evaluate(() => (window as unknown as { changes: { count: number } }).changes.count),
  ).toBe(0);
});

for (const [name, base, said] of [
  ['la base no confirma a tiempo', null, ''],
  ['la base sigue en el rechazo de otro intento', 'rechazado', '&bold-tx-status=approved'],
  // Bold deja cambiar de medio con la misma referencia: el rechazo puede ser de la tarjeta de
  // antes, con un PSE en curso.
  ['el pago sigue en curso y la base ya traía un rechazo', 'rechazado', '&bold-tx-status=pending'],
] as const)
  test(`si ${name}, ofrece revisar otra vez y escribir por WhatsApp`, async ({ page }) => {
    const calls = await fakeBackend(page, { status: () => base });
    const { orderId } = await payPack(page);

    // El reloj falso deja pasar el minuto de espera sin esperarlo.
    await page.clock.install();
    await page.goto(`gracias/?bold-order-id=${orderId}${said}`);
    await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago.' })).toBeVisible();
    const late = page.getByRole('heading', { name: 'Tu pago sigue en revisión.' });
    await advanceUntil(page, calls.statuses, () => late.isVisible());
    await expect(late).toBeVisible();
    await expect(page).toHaveTitle('Tu pago sigue en revisión · The Quinn Co');
    // Sin saber si el pago pasó, no se ofrece pagar otra vez.
    await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeHidden();
    // Con el pedido en la pestaña, el mensaje lo lleva: la entrada y el botón lo dicen igual.
    await expect(page.locator('[data-pago-texto]')).toContainText(
      'envíanos el pedido por WhatsApp',
    );
    await expect(page.getByRole('link', { name: 'Enviar pedido por WhatsApp' })).toBeVisible();
    expect(await chatText(page)).toContain(`por confirmar. Referencia: ${orderId}`);

    // Revisar de nuevo esconde el botón: el foco pasa al titular.
    await page.getByRole('button', { name: 'Revisar de nuevo' }).click();
    const waiting = page.getByRole('heading', { name: 'Estamos confirmando tu pago.' });
    await expect(waiting).toBeVisible();
    await expect(waiting).toBeFocused();
  });

test('con pago en línea, privacidad y términos nombran a Bold y la base', async ({ page }) => {
  const section = (name: string) =>
    page.locator('article.pagina section', {
      has: page.getByRole('heading', { name, exact: true }),
    });
  await page.goto('legal/privacidad/');
  await expect(section('Dónde quedan')).toContainText('base de datos de la tienda');
  await expect(section('Dónde quedan')).toContainText(
    'Bold, que procesa el pago, recibe tu nombre, celular, dirección y ciudad',
  );
  await page.goto('legal/terminos/');
  await expect(section('Cómo se cierra un pedido')).toContainText('cuando Bold confirma el pago');
  await expect(section('Pagos')).toContainText('tarjeta de crédito, tarjeta débito, PSE y Nequi');
});
