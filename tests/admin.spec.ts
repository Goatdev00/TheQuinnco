import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { crc32, deflateSync } from 'node:zlib';

/** Panel de eventos contra un Supabase de mentira: auth, la tabla `events` y el bucket. */
const SUPABASE = 'https://prueba.supabase.test';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

interface Call {
  method: string;
  path: string;
  search: string;
  headers: Record<string, string>;
  body: unknown;
}

type Row = Record<string, unknown> & { id: string };

/**
 * Falla para la próxima llamada de un tipo, como `POST /rest/v1/events`. La consulta de un evento
 * por id es `GET /rest/v1/events?id`. Con `guarda`, la base hace el cambio y lo que falla es la
 * respuesta; sin él, el cambio no llega.
 */
interface Fault {
  status: number | 'sin-respuesta';
  guarda?: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const OFFLINE = 'No pudimos conectar. Intenta de nuevo.';
const DAILY =
  'La copia que leen los buscadores se actualiza en la publicación diaria de las 6:00 a. m.';

/** PNG de un color, armado aquí: la prueba no depende de fotos de la marca. */
function png(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8); // 8 bits por canal, RGB
  // Cada fila empieza con el filtro 0 y sigue con píxeles mostaza.
  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.alloc(width * 3, Buffer.from([233, 167, 57])),
  ]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const event = (n: number, name: string, date: string): Row => ({
  id: `6f1c2d3e-0000-4000-8000-00000000000${n}`,
  name,
  city: 'Bogotá',
  place: null,
  event_date: date,
  summary: null,
  photo: `2026/6f1c2d3e-0000-4000-8000-00000000000${n}-1600.webp`,
  photo_small: `2026/6f1c2d3e-0000-4000-8000-00000000000${n}-800.webp`,
  photo_alt: 'Mesa de The Quinn Co con bolsas de cereal',
  photo_width: 1600,
  photo_height: 1067,
  published: true,
  created_at: `${date}T12:00:00+00:00`,
  updated_at: `${date}T12:00:00+00:00`,
});

/** Una llamada retenida en camino: llega a la base cuando se llama `open()`. */
function gate() {
  let open = () => {};
  const held = new Promise<void>((done) => (open = done));
  return { held, open: () => open() };
}

const photosOf = (row: Row) => [String(row.photo), String(row.photo_small)];

/** Lo que comparten dos pestañas del mismo navegador: la base y el bucket. */
interface Shared {
  calls: Call[];
  removed: string[];
  bucket: Set<string>;
}

async function supabase(
  page: Page,
  {
    login = 'ok' as 'ok' | 'mal' | 'clave',
    admin = true,
    events = [] as Row[],
    faults = {} as Record<string, Fault[]>,
    /** Llamadas que esperan, por tipo como en `faults`, antes de llegar a la base. */
    holds = {} as Record<string, Promise<void>[]>,
    shared = undefined as Shared | undefined,
  } = {},
) {
  const calls = shared?.calls ?? [];
  const removed = shared?.removed ?? [];
  /** Archivos del bucket: las fotos de los eventos iniciales y las subidas, menos las borradas. */
  const bucket = shared?.bucket ?? new Set(events.flatMap(photosOf));
  let tokens = 0;
  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const headers = await request.allHeaders();
    const isJson = /json/.test(headers['content-type'] ?? '');
    const body: unknown = isJson ? request.postDataJSON() : request.postDataBuffer();
    calls.push({ method, path: url.pathname, search: url.search, headers, body });
    const reply = (status: number, json?: unknown) =>
      route.fulfill({ status, headers: CORS, ...(json !== undefined && { json }) });
    const id = url.searchParams.get('id');
    const kind = `${method} ${url.pathname}${method === 'GET' && id ? '?id' : ''}`;
    await holds[kind]?.shift();
    const index = events.findIndex((row) => `eq.${row.id}` === id);

    const fault = faults[kind]?.shift();
    const fail = ({ status }: Fault) =>
      status === 'sin-respuesta' ? route.abort('failed') : reply(status, { message: 'falla' });
    // Sin `guarda`, la falla pasa antes de llegar a la base: nada cambia.
    if (fault && !fault.guarda) return fail(fault);
    const answer = (status: number, json?: unknown) => (fault ? fail(fault) : reply(status, json));

    switch (`${method} ${url.pathname}`) {
      case 'POST /auth/v1/token':
        if (login === 'mal' && url.searchParams.get('grant_type') === 'password')
          return reply(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid' });
        // Así responde Supabase a una clave secreta en el navegador o a una clave vieja.
        if (login === 'clave') return reply(401, { message: 'Invalid API key' });
        tokens += 1;
        return reply(200, {
          access_token: `token-${tokens}`,
          refresh_token: `refresh-${tokens}`,
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { email: 'admin@thequinnco.co' },
        });
      case 'POST /auth/v1/logout':
        return reply(204);
      case 'POST /rest/v1/rpc/am_i_admin':
        return reply(200, admin);
      case 'GET /rest/v1/events':
        return answer(200, id ? events.slice(Math.max(index, 0), index + 1) : events);
      case 'POST /rest/v1/events': {
        const row = { id: 'nuevo', created_at: new Date().toISOString(), ...(body as object) };
        // El id es la llave de la tabla: PostgREST responde 409 si ya existe.
        if (events.some((item) => item.id === row.id))
          return answer(409, { code: '23505', message: 'duplicate key value' });
        events.push(row);
        return answer(201, [row]);
      }
      case 'PATCH /rest/v1/events':
        Object.assign(events[index] ?? {}, body);
        return answer(200, events.slice(Math.max(index, 0), index + 1));
      case 'DELETE /rest/v1/events':
        return answer(200, index < 0 ? [] : events.splice(index, 1));
      case 'DELETE /storage/v1/object/eventos': {
        const { prefixes } = body as { prefixes: string[] };
        removed.push(...prefixes);
        for (const path of prefixes) bucket.delete(path);
        return reply(200, []);
      }
    }
    if (method === 'POST' && url.pathname.startsWith('/storage/v1/object/eventos/')) {
      bucket.add(url.pathname.split('/eventos/')[1] ?? '');
      return reply(200, { Key: url.pathname.slice('/storage/v1/object/'.length) });
    }
    if (url.pathname.startsWith('/storage/v1/object/public/eventos/'))
      return route.fulfill({ headers: CORS, contentType: 'image/png', body: png(8, 8) });
    return reply(404, { message: 'sin simular' });
  });
  return { calls, removed, events, bucket };
}

/** Fotos que usa alguna fila y ya no están en el bucket: en la web salen rotas. */
const broken = (events: Row[], bucket: Set<string>) =>
  events.flatMap(photosOf).filter((path) => !bucket.has(path));

/** Fotos del bucket que ninguna fila usa: siguen públicas en su dirección. */
const unused = (events: Row[], bucket: Set<string>) => {
  const used = new Set(events.flatMap(photosOf));
  return [...bucket].filter((path) => !used.has(path));
};

/** Rutas que se subieron al bucket, en el orden de las llamadas, de a dos por intento. */
const uploaded = (calls: Call[]) =>
  calls
    .filter(
      ({ method, path }) => method === 'POST' && path.startsWith('/storage/v1/object/eventos/'),
    )
    .map(({ path }) => path.split('/eventos/')[1]);

/** Las dos fotos del intento `n` (desde 0), en orden: la grande y la pequeña. */
const attempt = (calls: Call[], n: number) =>
  uploaded(calls)
    .slice(n * 2, n * 2 + 2)
    .sort();

const inserts = (calls: Call[]) =>
  calls.filter(({ method, path }) => method === 'POST' && path === '/rest/v1/events');

const lookups = (calls: Call[]) =>
  calls.filter(
    ({ method, path, search }) =>
      method === 'GET' && path === '/rest/v1/events' && search.startsWith('?id='),
  );

/** Cargas de la lista completa. */
const listings = (calls: Call[]) =>
  calls.filter(
    ({ method, path, search }) =>
      method === 'GET' && path === '/rest/v1/events' && !search.startsWith('?id='),
  );

/** Llena el formulario de un evento nuevo, con fecha de hace diez días y foto. */
async function fillNew(page: Page, name: string) {
  const date = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Nombre del evento').fill(name);
  await page.getByLabel('Ciudad').fill('Cali');
  await page.getByLabel('Fecha').fill(date);
  await page
    .getByLabel('Foto', { exact: true })
    .setInputFiles({ name: 'evento.png', mimeType: 'image/png', buffer: png(2000, 1500) });
  await expect(page.getByText('Foto lista')).toBeVisible();
  await page.getByLabel('Descripción de la foto').fill('Mesa de The Quinn Co con bolsas de cereal');
}

async function enter(page: Page) {
  await page.getByLabel('Correo').fill('admin@thequinnco.co');
  await page.getByLabel('Contraseña').fill('una clave larga');
  await page.getByRole('button', { name: 'Entrar' }).click();
}

const stored = (page: Page) => page.evaluate(() => sessionStorage.getItem('tqc:admin'));

const axe = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
  ).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`);

test('con la contraseña mala no entra y lo dice claro', async ({ page }) => {
  const { calls } = await supabase(page, { login: 'mal' });
  await page.goto('admin/');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByLabel('Correo')).toBeFocused();
  await expect(page.getByLabel('Correo')).toHaveAttribute('aria-invalid', 'true');
  expect(await axe(page)).toEqual([]);
  await enter(page);
  await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.');
  const login = calls.find(({ path }) => path === '/auth/v1/token');
  expect(login?.search).toBe('?grant_type=password');
  expect(login?.headers).toMatchObject({ apikey: 'sb_publishable_prueba' });
  expect(login?.headers.authorization).toBeUndefined();
  expect(await stored(page)).toBeNull();
});

test('si Supabase rechaza la clave del sitio, no culpa a la contraseña', async ({ page }) => {
  await supabase(page, { login: 'clave' });
  await page.goto('admin/');
  await enter(page);
  await expect(page.getByRole('alert')).toHaveText(
    'La clave de Supabase del sitio no sirve. Mira docs/04-supabase-y-bold.md, paso 10.',
  );
  expect(await stored(page)).toBeNull();
});

test('una cuenta que no es admin ve el aviso y puede salir', async ({ page }) => {
  const { calls } = await supabase(page, { admin: false });
  await page.goto('admin/');
  await enter(page);
  await expect(
    page.getByText('Esta cuenta no tiene permiso para administrar eventos.'),
  ).toBeVisible();
  const check = calls.find(({ path }) => path === '/rest/v1/rpc/am_i_admin');
  expect(check?.headers.authorization).toBe('Bearer token-1');
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByLabel('Correo')).toBeVisible();
  await expect
    .poll(() => calls.find(({ path }) => path === '/auth/v1/logout')?.headers.authorization)
    .toBe('Bearer token-1');
  expect(await stored(page)).toBeNull();
});

test('crea un evento: sube las dos fotos y guarda solo rutas', async ({ page }) => {
  const { calls } = await supabase(page);
  // Diez días atrás: el panel no acepta fechas futuras.
  const date = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
  await page.goto('admin/');
  await enter(page);
  await expect(page.getByText('Todavía no hay eventos')).toBeVisible();
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  // El campo de foto no muestra su texto, que en un celular se corta: lo dice la línea de estado.
  await expect(page.locator('#photo-estado')).toHaveText('Ninguna foto elegida.');
  expect(
    await page.getByLabel('Foto', { exact: true }).evaluate((el) => getComputedStyle(el).color),
  ).toBe('rgba(0, 0, 0, 0)');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByLabel('Nombre del evento')).toBeFocused();
  await expect(page.getByText('Elige una foto del evento.')).toBeVisible();
  // Con el error de la foto, la línea de estado no lo repite.
  await expect(page.locator('#photo-estado')).toHaveText('');
  // Lo que no puede salir en la foto, según las reglas de la marca.
  await expect(page.locator('#photo-aviso')).toHaveText(
    'Sube fotos donde no se reconozca a los asistentes, sin códigos QR de pago ni marcas de otras empresas.',
  );
  expect(await axe(page)).toEqual([]);

  // Un nombre o una descripción más largos que la tarjeta: se guardan, pero el panel avisa.
  const name = page.getByLabel('Nombre del evento');
  await name.fill('Feria Fit Cali 2026 en el Parque del Perro con clases');
  await expect(page.locator('#name-corte')).toHaveText(
    'En la tarjeta se ven unos 35 caracteres; el resto queda cortado.',
  );
  await expect(name).toHaveAttribute('aria-describedby', /name-corte/);
  await name.fill('Feria Fit Cali');
  await expect(page.locator('#name-corte')).toHaveText('');
  const summary =
    'Servimos bowls con yogur y fruta a quienes salían de la clase de funcional. Muchos probaron el cereal por primera vez.';
  await page.getByLabel('Descripción corta').fill(summary);
  await expect(page.locator('#summary-corte')).toHaveText(
    'En la tarjeta se ven unos 95 caracteres; el resto queda cortado.',
  );
  await expect(page.getByLabel('Descripción corta')).toHaveAttribute(
    'aria-describedby',
    /summary-corte/,
  );

  await page.getByLabel('Ciudad').fill('Cali');
  await page.getByLabel('Fecha').fill(date);
  // Fecha, ciudad y lugar van en dos líneas de la tarjeta: si no caben, el panel avisa.
  const place = page.getByLabel('Lugar');
  await place.fill('Centro de Convenciones Plaza Mayor del Valle del Cauca');
  await expect(page.locator('#place-corte')).toHaveText(
    'En la tarjeta no cabe entero con la fecha y la ciudad; el final queda cortado.',
  );
  await expect(place).toHaveAttribute('aria-describedby', /place-corte/);
  await place.fill('Parque del Perro');
  await expect(page.locator('#place-corte')).toHaveText('');
  // Una foto que no sirve: el error dice por qué y la línea de estado no dice «ninguna».
  const photo = page.getByLabel('Foto', { exact: true });
  await photo.setInputFiles({ name: 'chica.png', mimeType: 'image/png', buffer: png(500, 400) });
  await expect(
    page.getByText('La foto es muy pequeña: mide 500 px de lado mayor y necesita al menos 600.'),
  ).toBeVisible();
  await expect(page.locator('#photo-estado')).toHaveText('No pudimos usar esa foto.');
  await photo.setInputFiles({ name: 'evento.png', mimeType: 'image/png', buffer: png(2000, 1500) });
  await expect(page.getByText('Foto lista')).toBeVisible();
  await page.getByLabel('Descripción de la foto').fill('Mesa de The Quinn Co con bolsas de cereal');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  // Mientras el formulario sigue en pantalla también está el aviso de la foto.
  await expect(page.getByRole('status').filter({ hasText: 'Guardado.' })).toHaveText(
    'Guardado. Ya aparece en la sección de eventos de la web.',
  );
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toBeVisible();

  const uploads = calls.filter(
    ({ method, path }) => method === 'POST' && path.startsWith('/storage/v1/object/eventos/'),
  );
  expect(uploads).toHaveLength(2);
  for (const { headers } of uploads)
    expect(headers).toMatchObject({
      apikey: 'sb_publishable_prueba',
      authorization: 'Bearer token-1',
      'content-type': 'image/webp',
      'cache-control': 'max-age=31536000',
    });
  const [big, small] = uploads.map(({ path }) => path.split('/eventos/')[1]).sort();
  expect(big).toMatch(/^\d{4}\/[0-9a-f-]{36}-1600\.webp$/);
  expect(small).toMatch(/^\d{4}\/[0-9a-f-]{36}-800\.webp$/);
  const insert = calls.find(({ method, path }) => method === 'POST' && path === '/rest/v1/events');
  expect(insert?.headers.prefer).toBe('return=representation');
  expect(insert?.body).toMatchObject({
    name: 'Feria Fit Cali',
    city: 'Cali',
    event_date: date,
    summary,
    photo: big,
    photo_small: small,
    photo_width: 1600,
    photo_height: 1200,
    published: true,
  });
  // El id lo pone el formulario: un reintento del mismo evento no crea otro.
  expect((insert?.body as Row).id).toMatch(UUID);
  // A la base van rutas dentro del bucket, nunca direcciones.
  expect(JSON.stringify(insert?.body)).not.toMatch(/https?:|blob:|data:/);
});

test('si se pierde la respuesta al crear, pregunta por el evento y no borra sus fotos', async ({
  page,
}) => {
  const { calls, removed, events } = await supabase(page, {
    faults: { 'POST /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }] },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado.' })).toHaveText(
    'Guardado. Ya aparece en la sección de eventos de la web.',
  );
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toBeVisible();
  const id = (inserts(calls)[0]?.body as Row).id;
  expect(lookups(calls).map(({ search }) => search)).toEqual([`?id=eq.${id}`]);
  expect(events).toHaveLength(1);
  expect(events[0]?.photo).toBe(attempt(calls, 0)[0]);
  expect(removed).toEqual([]);
});

test('sin saber si se guardó no borra nada, y el reintento no lo duplica', async ({ page }) => {
  const { calls, removed, events } = await supabase(page, {
    faults: {
      'POST /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
      'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
    },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  const save = page.getByRole('button', { name: 'Guardar evento' });
  await save.click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  // El evento sí quedó con estas fotos: borrarlas dejaría la web con la foto rota.
  expect(events[0]?.photo).toBe(attempt(calls, 0)[0]);
  expect(removed).toEqual([]);

  // El segundo intento choca con el mismo id: el evento ya estaba guardado. Se aplica como
  // edición, con las fotos de este intento.
  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado.' })).toHaveText(
    'Guardado. Ya aparece en la sección de eventos de la web.',
  );
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toHaveCount(1);
  const [first, second] = inserts(calls).map(({ body }) => (body as Row).id);
  expect(first).toMatch(UUID);
  expect(second).toBe(first);
  expect(events).toHaveLength(1);
  expect(events[0]?.photo).toBe(attempt(calls, 1)[0]);
  // Las del primer intento ya no las usa nadie.
  expect(removed.toSorted()).toEqual(attempt(calls, 0));
});

test('el reintento guarda lo que se ve en el formulario: otra foto, otro nombre y oculto', async ({
  page,
}) => {
  const { calls, removed, events } = await supabase(page, {
    faults: {
      'POST /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
      'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
    },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  const save = page.getByRole('button', { name: 'Guardar evento' });
  await save.click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  expect(events[0]).toMatchObject({ name: 'Feria Fit Cali', published: true });

  // En la foto se reconoce a alguien: el admin la cambia, corrige el nombre y lo oculta.
  await page
    .getByLabel('Foto', { exact: true })
    .setInputFiles({ name: 'otra.png', mimeType: 'image/png', buffer: png(1800, 1200) });
  await expect(page.getByText('Foto lista: 1600 × 1067 px.')).toBeVisible();
  await page.getByLabel('Nombre del evento').fill('Feria Fit Cali 2026');
  await page.getByLabel('Visible en la web').uncheck();
  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado.' })).toHaveText(
    'Guardado. Está oculto: sale en la web cuando lo muestres.',
  );
  const [big, small] = attempt(calls, 1);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
    name: 'Feria Fit Cali 2026',
    published: false,
    photo: big,
    photo_small: small,
    photo_height: 1067,
  });
  const id = (inserts(calls)[0]?.body as Row).id;
  const patch = calls.find(({ method }) => method === 'PATCH');
  expect(patch?.search).toBe(`?id=eq.${id}`);
  await expect(page.getByRole('listitem').filter({ hasText: 'Feria Fit Cali 2026' })).toContainText(
    'Oculto',
  );
  // La foto del primer intento se borra. En el bucket solo queda la que usa el evento.
  await expect.poll(() => removed.toSorted()).toEqual(attempt(calls, 0));
  const kept = uploaded(calls).filter((path) => !removed.includes(path ?? ''));
  expect(kept.toSorted()).toEqual([big, small]);
});

for (const exit of ['Cancelar', 'Volver a los eventos']) {
  test(`con «${exit}» tras una doble falla, la lista se pide de nuevo y muestra el evento`, async ({
    page,
  }) => {
    const { calls, removed, events } = await supabase(page, {
      faults: {
        // El primer intento no llega a la base; el segundo queda guardado, sin respuesta.
        'POST /rest/v1/events': [
          { status: 'sin-respuesta' },
          { status: 'sin-respuesta', guarda: true },
        ],
        'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }, { status: 'sin-respuesta' }],
      },
    });
    await page.goto('admin/');
    await enter(page);
    await expect(page.getByText('Todavía no hay eventos')).toBeVisible();
    await page.getByRole('button', { name: 'Agregar evento' }).click();
    await fillNew(page, 'Feria Fit Cali');
    const save = page.getByRole('button', { name: 'Guardar evento' });
    await save.click();
    await expect(page.getByRole('alert')).toHaveText(OFFLINE);
    await save.click();
    await expect.poll(() => lookups(calls).length).toBe(2);
    await expect(save).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText(OFFLINE);
    expect(events).toHaveLength(1);
    expect(removed).toEqual([]);

    await page.getByRole('button', { name: exit }).click();
    await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toBeVisible();
    await expect(page.getByText('Todavía no hay eventos')).toHaveCount(0);
    // Con la lista completa, la foto que ninguna fila usa se borra; la del evento, no.
    await expect.poll(() => removed.toSorted()).toEqual(attempt(calls, 0));
    expect(events[0]?.photo).toBe(attempt(calls, 1)[0]);

    // La lista ya muestra lo que hay: «Agregar evento» abre sin revisar nada más.
    await page.getByRole('button', { name: 'Agregar evento' }).click();
    await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
    expect(lookups(calls)).toHaveLength(2);
  });
}

test('mientras guarda, «Cancelar» y «Volver a los eventos» no hacen nada: el evento no queda dos veces', async ({
  page,
}) => {
  const slow = gate();
  const { calls, events } = await supabase(page, {
    holds: { 'POST /rest/v1/events': [slow.held] },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect.poll(() => inserts(calls).length).toBe(1);

  // La señal va lenta y el admin quiere salir. Si saliera, el evento todavía no estaría en la
  // lista y podría crearlo otra vez.
  for (const name of ['Cancelar', 'Volver a los eventos']) {
    const button = page.getByRole('button', { name });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await button.click({ force: true });
  }
  await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardando…' })).toBeVisible();
  expect(await axe(page)).toEqual([]);

  slow.open();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toHaveCount(1);
  expect(events).toHaveLength(1);
  // Sin un guardado en curso, «Cancelar» sale como siempre.
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await expect(page.getByRole('button', { name: 'Cancelar' })).not.toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('heading', { name: 'Eventos', exact: true })).toBeVisible();
});

test('si el guardado falla, lo que se tocó mientras guardaba no saca del formulario', async ({
  page,
}) => {
  const slow = gate();
  const { calls, events } = await supabase(page, {
    holds: { 'POST /rest/v1/events': [slow.held] },
    faults: {
      'POST /rest/v1/events': [{ status: 'sin-respuesta' }],
      'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
    },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect.poll(() => inserts(calls).length).toBe(1);
  for (const name of ['Cancelar', 'Volver a los eventos'])
    await page.getByRole('button', { name }).click({ force: true });

  slow.open();
  // El clic no quedó guardado para después: el formulario sigue, con lo escrito, para intentar
  // otra vez, y los botones vuelven a servir.
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
  await expect(page.getByLabel('Nombre del evento')).toHaveValue('Feria Fit Cali');
  await expect(page.getByRole('button', { name: 'Cancelar' })).not.toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(events).toHaveLength(0);
});

test('un guardado que termina después de cerrar la sesión no saca al admin del formulario', async ({
  page,
}) => {
  const slow = gate();
  const { calls, events } = await supabase(page, {
    holds: { 'POST /rest/v1/events': [slow.held] },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect.poll(() => inserts(calls).length).toBe(1);

  // Cierra la sesión a mitad del guardado, entra de nuevo y empieza otro evento.
  await page.getByRole('button', { name: 'Salir' }).click();
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await page.getByLabel('Nombre del evento').fill('Bazar Saludable Medellín');
  const answered = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' && response.url().endsWith('/rest/v1/events'),
  );
  slow.open();
  await answered;
  // El panel termina el guardado viejo en un instante; se le da tiempo de sobra.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 300)));
  await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
  await expect(page.getByLabel('Nombre del evento')).toHaveValue('Bazar Saludable Medellín');
  expect(events).toHaveLength(1);

  // La lista quedó al día con el evento que terminó de guardarse.
  await page.getByRole('button', { name: 'Volver a los eventos' }).click();
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('');
});

test('al salir del formulario, la lista que había sigue a la vista mientras carga y si falla', async ({
  page,
}) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const faults: Record<string, Fault[]> = {};
  const { calls } = await supabase(page, { events: [feria], faults });
  await page.goto('admin/');
  await enter(page);
  await expect(page.getByRole('heading', { name: 'Feria Fit Bogotá' })).toBeVisible();
  await page.getByRole('button', { name: 'Agregar evento' }).click();

  // La lista tarda en llegar y después falla.
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(
    (url) => url.href.startsWith(`${SUPABASE}/rest/v1/events?select=`),
    async (route) => {
      if (route.request().method() === 'GET') await held;
      return route.fallback();
    },
  );
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('heading', { name: 'Eventos', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Feria Fit Bogotá' })).toBeVisible();
  await expect(page.getByText('Cargando los eventos…')).toHaveCount(0);
  faults['GET /rest/v1/events'] = [{ status: 500 }];
  release();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Feria Fit Bogotá' })).toBeVisible();
  expect(listings(calls)).toHaveLength(2);

  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await expect(page.getByText(OFFLINE)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Feria Fit Bogotá' })).toBeVisible();
  expect(listings(calls)).toHaveLength(3);
});

test('si al cancelar la lista tampoco carga, revisa el evento en duda antes de crear otro', async ({
  page,
}) => {
  const faults: Record<string, Fault[]> = {
    'POST /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
    'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
  };
  const { calls, events } = await supabase(page, { faults });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  expect(events).toHaveLength(1);

  // Sigue sin señal: la lista tampoco carga, y el panel no dice que no hay eventos.
  faults['GET /rest/v1/events'] = [{ status: 'sin-respuesta' }];
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await expect(page.getByText('Todavía no hay eventos')).toHaveCount(0);

  // La revisión tampoco responde: el formulario no abre y el aviso dice por qué.
  faults['GET /rest/v1/events?id'] = [{ status: 'sin-respuesta' }];
  const add = page.getByRole('button', { name: 'Agregar evento' });
  await add.click();
  await expect(page.getByRole('status')).toHaveText(
    'No pudimos revisar si «Feria Fit Cali» quedó guardado. Intenta de nuevo.',
  );
  await expect(page.getByLabel('Nombre del evento')).toHaveCount(0);

  // Vuelve la señal: el evento sí quedó y aparece en la lista en vez de crearse otra vez.
  await add.click();
  await expect(page.getByRole('status')).toHaveText('«Feria Fit Cali» sí quedó guardado.');
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toBeVisible();
  await expect(page.getByText(OFFLINE)).toHaveCount(0);
  await expect(page.getByLabel('Nombre del evento')).toHaveCount(0);
  const id = (inserts(calls)[0]?.body as Row).id;
  expect(lookups(calls).map(({ search }) => search)).toEqual(Array(3).fill(`?id=eq.${id}`));

  // Resuelta la duda, el formulario abre sin otra revisión.
  await add.click();
  await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
  expect(lookups(calls)).toHaveLength(3);
  expect(events).toHaveLength(1);
});

test('una lista pedida antes del guardado no resuelve la duda', async ({ page }) => {
  const faults: Record<string, Fault[]> = {
    'POST /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
    'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
  };
  const { removed, events } = await supabase(page, { faults });
  // Una foto anotada de antes: cuando la primera lista termina, la borra. Así se sabe que llegó.
  const loose = '2026/suelta-1600.webp';
  await page.addInitScript(
    (path) => localStorage.setItem('tqc:admin:fotos-sueltas', JSON.stringify([path])),
    loose,
  );
  // La primera lista sale de la base antes del guardado y llega después, sin el evento.
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  let first = true;
  await page.route(
    (url) => url.href.startsWith(`${SUPABASE}/rest/v1/events?select=`),
    async (route) => {
      if (!first) return route.fallback();
      first = false;
      const before = structuredClone(events);
      await held;
      return route.fulfill({ headers: CORS, json: before });
    },
  );
  await page.goto('admin/');
  await enter(page);
  await expect(page.getByText('Cargando los eventos…')).toBeVisible();
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  release();
  await expect.poll(() => removed).toEqual([loose]);

  faults['GET /rest/v1/events'] = [{ status: 'sin-respuesta' }];
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await expect(page.getByRole('status')).toHaveText('«Feria Fit Cali» sí quedó guardado.');
  await expect(page.getByLabel('Nombre del evento')).toHaveCount(0);
  expect(events).toHaveLength(1);
});

test('si el evento en duda no quedó, «Agregar evento» revisa y abre el formulario', async ({
  page,
}) => {
  const faults: Record<string, Fault[]> = {
    // El intento no llega a la base y la consulta se pierde.
    'POST /rest/v1/events': [{ status: 'sin-respuesta' }],
    'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
  };
  const { calls, removed, events } = await supabase(page, { faults });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  faults['GET /rest/v1/events'] = [{ status: 'sin-respuesta' }];
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText(OFFLINE)).toBeVisible();

  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
  expect(lookups(calls)).toHaveLength(2);
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toHaveCount(1);
  expect(events).toHaveLength(1);
  // La lista había fallado, así que se pide entera; con ella se borran las fotos del intento
  // que no llegó.
  await expect(page.getByText(OFFLINE)).toHaveCount(0);
  await expect.poll(() => removed.toSorted()).toEqual(attempt(calls, 0));
  expect(events[0]?.photo).toBe(attempt(calls, 1)[0]);
});

test('el evento en duda se revisa aunque el admin recargue la página y la lista no cargue', async ({
  page,
}) => {
  const faults: Record<string, Fault[]> = {
    'POST /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
    'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
  };
  const { calls, events } = await supabase(page, { faults });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  expect(events).toHaveLength(1);

  // Recarga la página y la lista tampoco carga: «Agregar evento» revisa antes de abrir.
  faults['GET /rest/v1/events'] = [{ status: 'sin-respuesta' }];
  await page.reload();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await expect(page.getByRole('status')).toHaveText('«Feria Fit Cali» sí quedó guardado.');
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toBeVisible();
  await expect(page.getByLabel('Nombre del evento')).toHaveCount(0);
  const id = (inserts(calls)[0]?.body as Row).id;
  expect(lookups(calls).map(({ search }) => search)).toEqual(Array(2).fill(`?id=eq.${id}`));
  expect(events).toHaveLength(1);

  // Resuelta la duda, ya no queda anotada: aunque la lista falle otra vez, abre sin revisar.
  faults['GET /rest/v1/events'] = [{ status: 'sin-respuesta' }];
  await page.reload();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
  expect(lookups(calls)).toHaveLength(2);
});

test('si la revisión del evento en duda falla y después carga la lista, su aviso se va', async ({
  page,
}) => {
  const faults: Record<string, Fault[]> = {
    'POST /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
    'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }, { status: 'sin-respuesta' }],
  };
  const { calls } = await supabase(page, { faults });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  faults['GET /rest/v1/events'] = [{ status: 'sin-respuesta' }];
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  const notice = page.getByRole('status');
  await expect(notice).toHaveText(
    'No pudimos revisar si «Feria Fit Cali» quedó guardado. Intenta de nuevo.',
  );

  // La lista carga y muestra el evento: el aviso de la revisión ya no dice la verdad.
  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toBeVisible();
  await expect(notice).toHaveText('');
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
  expect(lookups(calls)).toHaveLength(2);
});

test('si la lista carga mientras revisa el evento en duda, la revisión que falla no deja aviso', async ({
  page,
}) => {
  const faults: Record<string, Fault[]> = {
    'POST /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
    'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
  };
  const holds: Record<string, Promise<void>[]> = {};
  const { calls } = await supabase(page, { faults, holds });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  faults['GET /rest/v1/events'] = [{ status: 'sin-respuesta' }];
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText(OFFLINE)).toBeVisible();

  // La revisión tarda y al final falla. Mientras tanto, la lista carga y muestra el evento.
  const slow = gate();
  holds['GET /rest/v1/events?id'] = [slow.held];
  faults['GET /rest/v1/events?id'] = [{ status: 'sin-respuesta' }];
  const add = page.locator('#agregar-evento');
  await add.click();
  await expect(add).toHaveText('Revisando…');
  await expect.poll(() => lookups(calls).length).toBe(2);
  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await expect(page.getByRole('heading', { name: 'Feria Fit Cali' })).toBeVisible();
  slow.open();
  await expect(add).toHaveText('Agregar evento');
  await expect(page.getByRole('status')).toHaveText('');
  await add.click();
  await expect(page.getByRole('heading', { name: 'Nuevo evento' })).toBeVisible();
  expect(lookups(calls)).toHaveLength(2);
});

test('si la base no guardó el evento, borra las fotos que subió', async ({ page }) => {
  const { calls, removed, events } = await supabase(page, {
    faults: { 'POST /rest/v1/events': [{ status: 400 }, { status: 504 }] },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  const save = page.getByRole('button', { name: 'Guardar evento' });

  // Un rechazo de la base: las fotos sobran y no hace falta preguntar.
  await save.click();
  await expect(page.getByRole('alert')).toHaveText(
    'La base no aceptó los datos. Revisa el formulario e intenta de nuevo.',
  );
  await expect.poll(() => removed.toSorted()).toEqual(attempt(calls, 0));
  expect(lookups(calls)).toHaveLength(0);

  // Un 504: pregunta, el evento no está y entonces sí borra.
  await save.click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  await expect.poll(() => removed.length).toBe(4);
  expect(removed.slice(2).toSorted()).toEqual(attempt(calls, 1));
  expect(lookups(calls)).toHaveLength(1);
  expect(events).toHaveLength(0);
});

test('al cambiar la foto, si el cambio quedó aunque falle la respuesta, borra solo las viejas', async ({
  page,
}) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const old = [feria.photo, feria.photo_small];
  const { calls, removed, events } = await supabase(page, {
    events: [feria],
    faults: { 'PATCH /rest/v1/events': [{ status: 502, guarda: true }] },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Editar Feria Fit Bogotá' }).click();
  await page
    .getByLabel('Cambiar la foto')
    .setInputFiles({ name: 'nueva.png', mimeType: 'image/png', buffer: png(1500, 2000) });
  await expect(page.getByText('Foto lista')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  // Ya salía en la web: el aviso dice que la copia publicada cambia en la mañana.
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toHaveText(
    `Guardado: quien visita la web ve el cambio enseguida. ${DAILY}`,
  );
  const [big, small] = attempt(calls, 0);
  expect(events[0]).toMatchObject({ photo: big, photo_small: small });
  const patch = calls.find(({ method }) => method === 'PATCH');
  expect(patch?.search).toBe(`?id=eq.${feria.id}`);
  expect(lookups(calls).map(({ search }) => search)).toEqual([`?id=eq.${feria.id}`]);
  await expect.poll(() => removed.toSorted()).toEqual(old.toSorted());
});

test('al cambiar la foto, si el primer intento quedó sin saberlo, el reintento borra también esa foto', async ({
  page,
}) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const old = [feria.photo, feria.photo_small];
  const { calls, removed, events } = await supabase(page, {
    events: [feria],
    faults: {
      'PATCH /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
      'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
    },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Editar Feria Fit Bogotá' }).click();
  await page
    .getByLabel('Cambiar la foto')
    .setInputFiles({ name: 'nueva.png', mimeType: 'image/png', buffer: png(1500, 2000) });
  await expect(page.getByText('Foto lista')).toBeVisible();
  const save = page.getByRole('button', { name: 'Guardar evento' });
  await save.click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  // El primer intento sí quedó y la web ya muestra su foto. Sin saberlo, no se borra nada.
  expect(events[0]?.photo).toBe(attempt(calls, 0)[0]);
  expect(removed).toEqual([]);

  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toHaveText(
    `Guardado: quien visita la web ve el cambio enseguida. ${DAILY}`,
  );
  expect(events[0]?.photo).toBe(attempt(calls, 1)[0]);
  // La vieja y la del primer intento sobran. Se borran al guardar, sin esperar otra lista.
  await expect.poll(() => removed.toSorted()).toEqual([...old, ...attempt(calls, 0)].toSorted());
  expect(listings(calls)).toHaveLength(1);
  const kept = uploaded(calls).filter((path) => !removed.includes(path ?? ''));
  expect(kept.toSorted()).toEqual(attempt(calls, 1));
});

test('dos guardados del mismo evento no se pisan: ninguna foto queda rota ni suelta', async ({
  page,
}) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const old = [feria.photo, feria.photo_small];
  const slow = gate();
  const { calls, removed, events, bucket } = await supabase(page, {
    events: [feria],
    holds: { 'PATCH /rest/v1/events': [slow.held] },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Editar Feria Fit Bogotá' }).click();
  await page
    .getByLabel('Cambiar la foto')
    .setInputFiles({ name: 'nueva.png', mimeType: 'image/png', buffer: png(1500, 2000) });
  await expect(page.getByText('Foto lista')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect.poll(() => calls.filter(({ method }) => method === 'PATCH').length).toBe(1);

  // La señal va lenta: cierra la sesión, entra de nuevo y edita el mismo evento, que en la lista
  // sigue con la foto de antes.
  await page.getByRole('button', { name: 'Salir' }).click();
  await enter(page);
  await page.getByRole('button', { name: 'Editar Feria Fit Bogotá' }).click();
  await page
    .getByLabel('Cambiar la foto')
    .setInputFiles({ name: 'otra.png', mimeType: 'image/png', buffer: png(1800, 1200) });
  await expect(page.getByText('Foto lista: 1600 × 1067 px.')).toBeVisible();
  const save = page.getByRole('button', { name: 'Guardar evento' });
  await save.click();
  // Si los dos siguieran, la limpieza de uno borraría la foto que el otro deja en la fila.
  await expect(page.getByRole('alert')).toHaveText(
    'Este evento todavía se está guardando. Espera un momento e intenta de nuevo.',
  );
  expect(uploaded(calls)).toHaveLength(2);

  // Llega el primero y borra la foto de antes. El panel sigue en el formulario.
  slow.open();
  await expect.poll(() => removed.toSorted()).toEqual(old.toSorted());
  expect(events[0]?.photo).toBe(attempt(calls, 0)[0]);
  await expect(page.getByRole('heading', { name: 'Editar evento' })).toBeVisible();

  // Ahora sí guarda. El formulario partió de la foto de antes, pero también se borra la del
  // primer guardado, que ya salía en la web.
  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toHaveText(
    `Guardado: quien visita la web ve el cambio enseguida. ${DAILY}`,
  );
  expect(events[0]?.photo).toBe(attempt(calls, 1)[0]);
  await expect.poll(() => unused(events, bucket)).toEqual([]);
  expect(broken(events, bucket)).toEqual([]);
  expect([...bucket].toSorted()).toEqual(attempt(calls, 1));
});

test('al ocultar un evento desde el formulario, avisa cuándo cambia la copia publicada', async ({
  page,
}) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const { events } = await supabase(page, { events: [feria] });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Editar Feria Fit Bogotá' }).click();
  await page.getByLabel('Visible en la web').uncheck();
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toHaveText(
    `Guardado y oculto: quien visita la web deja de verlo enseguida. ${DAILY}`,
  );
  expect(events[0]?.published).toBe(false);
});

test('si la lista no cargó, al guardar un evento la pide entera', async ({ page }) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const { calls } = await supabase(page, {
    events: [feria],
    faults: { 'GET /rest/v1/events': [{ status: 500 }] },
  });
  await page.goto('admin/');
  await enter(page);
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado.' })).toBeVisible();
  // Con solo el evento nuevo parecería que los demás se perdieron.
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Feria Fit Cali',
    'Feria Fit Bogotá',
  ]);
  expect(listings(calls)).toHaveLength(2);
});

test('lista, oculta y borra un evento con sus fotos', async ({ page }) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const besties = event(2, 'Encuentro Besties', '2026-09-14');
  const { calls, removed } = await supabase(page, { events: [feria, besties] });
  await page.goto('admin/');
  await enter(page);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Feria Fit Bogotá',
    'Encuentro Besties',
  ]);
  const list = calls.find(({ method, path }) => method === 'GET' && path === '/rest/v1/events');
  expect(list?.search).toBe('?select=*&order=event_date.desc,created_at.desc');
  const item = page.getByRole('listitem').filter({ hasText: 'Feria Fit Bogotá' });
  await expect(item).toContainText('Bogotá · 22 de noviembre de 2026');
  await expect(item).toContainText('Visible en la web');
  expect(await axe(page)).toEqual([]);

  await page.getByRole('button', { name: 'Ocultar Feria Fit Bogotá' }).click();
  await expect(item).toContainText('Oculto');
  await expect(page.getByRole('button', { name: 'Mostrar Feria Fit Bogotá' })).toBeFocused();
  // La web lo quita enseguida; la copia publicada, en la publicación de la mañana.
  await expect(page.getByRole('status')).toHaveText(
    `«Feria Fit Bogotá» quedó oculto: quien visita la web deja de verlo enseguida. ${DAILY}`,
  );
  const patch = calls.find(({ method }) => method === 'PATCH');
  expect(patch?.search).toBe(`?id=eq.${feria.id}`);
  expect(patch?.body).toEqual({ published: false });

  await page.getByRole('button', { name: 'Borrar Encuentro Besties' }).click();
  await expect(page.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(page.getByRole('status')).toHaveText(
    `Borraste «Encuentro Besties»: quien visita la web deja de verlo enseguida. ${DAILY}`,
  );
  await expect(page.getByRole('heading', { name: 'Encuentro Besties' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Editar Feria Fit Bogotá' })).toBeFocused();
  const remove = calls.find(
    ({ method, path }) => method === 'DELETE' && path === '/rest/v1/events',
  );
  expect(remove?.search).toBe(`?id=eq.${besties.id}`);
  expect(removed.toSorted()).toEqual([besties.photo, besties.photo_small]);
});

test('si se pierde la respuesta al borrar, pregunta, y el reintento termina sin dejar fotos', async ({
  page,
}) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const besties = event(2, 'Encuentro Besties', '2026-09-14');
  const faults: Record<string, Fault[]> = {
    'DELETE /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
  };
  const { removed, events } = await supabase(page, { events: [feria, besties], faults });
  const failed = page.getByRole('alert').filter({ hasText: OFFLINE });
  await page.goto('admin/');
  await enter(page);

  // Se pierde la respuesta, pero la consulta dice que ya no está: borrado.
  await page.getByRole('button', { name: 'Borrar Feria Fit Bogotá' }).click();
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(page.getByRole('status')).toHaveText(
    `Borraste «Feria Fit Bogotá»: quien visita la web deja de verlo enseguida. ${DAILY}`,
  );
  await expect.poll(() => removed.toSorted()).toEqual([feria.photo, feria.photo_small]);

  // Tampoco responde la consulta: no se sabe si quedó y lo dice.
  faults['DELETE /rest/v1/events'] = [{ status: 'sin-respuesta', guarda: true }];
  faults['GET /rest/v1/events?id'] = [{ status: 'sin-respuesta' }];
  await page.getByRole('button', { name: 'Borrar Encuentro Besties' }).click();
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(failed).toBeVisible();
  expect(events).toHaveLength(0);
  expect(removed).toHaveLength(2);

  // El reintento recibe una lista vacía: ya estaba borrado. Termina y borra sus fotos.
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(page.getByRole('status')).toHaveText(
    `Borraste «Encuentro Besties»: quien visita la web deja de verlo enseguida. ${DAILY}`,
  );
  await expect(failed).toHaveCount(0);
  await expect(page.getByText('Todavía no hay eventos')).toBeVisible();
  await expect
    .poll(() => removed.toSorted())
    .toEqual([besties.photo, besties.photo_small, feria.photo, feria.photo_small].toSorted());
});

test('las fotos en duda se borran aunque el admin cierre la pestaña', async ({ page, context }) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const besties = event(2, 'Encuentro Besties', '2026-09-14');
  const old = [feria.photo, feria.photo_small];
  const events = [feria, besties];
  const faults: Record<string, Fault[]> = {
    'PATCH /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
    'GET /rest/v1/events?id': [{ status: 'sin-respuesta' }],
  };
  const mock = await supabase(page, { events, faults });
  const { calls, bucket } = mock;
  await page.goto('admin/');
  await enter(page);

  // Cambia la foto: el cambio queda, pero se pierden la respuesta y la consulta. Sin saber cuál
  // usa la fila, no borra ninguna. Cierra la pestaña.
  await page.getByRole('button', { name: 'Editar Feria Fit Bogotá' }).click();
  await page
    .getByLabel('Cambiar la foto')
    .setInputFiles({ name: 'nueva.png', mimeType: 'image/png', buffer: png(1500, 2000) });
  await expect(page.getByText('Foto lista')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('alert')).toHaveText(OFFLINE);
  expect(unused(events, bucket).toSorted()).toEqual(old.toSorted());
  await page.close();

  // En otra pestaña del mismo navegador, la lista borra la foto vieja: quizá se reconocía a
  // alguien en ella.
  const second = await context.newPage();
  await supabase(second, { events, faults, shared: mock });
  await second.goto('admin/');
  await enter(second);
  await expect(second.getByRole('heading', { name: 'Feria Fit Bogotá' })).toBeVisible();
  await expect.poll(() => unused(events, bucket)).toEqual([]);

  // Borra otro evento: el borrado queda, pero se pierden la respuesta y la consulta. Ese evento
  // ya no sale en la lista, así que el panel no tendría cómo borrar sus fotos. Cierra la pestaña.
  faults['DELETE /rest/v1/events'] = [{ status: 'sin-respuesta', guarda: true }];
  faults['GET /rest/v1/events?id'] = [{ status: 'sin-respuesta' }];
  await second.getByRole('button', { name: 'Borrar Encuentro Besties' }).click();
  await second.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(second.getByRole('alert').filter({ hasText: OFFLINE })).toBeVisible();
  expect(events).toHaveLength(1);
  await second.close();

  const third = await context.newPage();
  await supabase(third, { events, faults, shared: mock });
  await third.goto('admin/');
  await enter(third);
  await expect(third.getByRole('heading', { name: 'Feria Fit Bogotá' })).toBeVisible();
  await expect.poll(() => unused(events, bucket)).toEqual([]);
  expect(broken(events, bucket)).toEqual([]);
  expect([...bucket].toSorted()).toEqual(attempt(calls, 0));
});

test('si la sesión vence sin saber si cambió la foto, al volver a entrar borra la que sobra', async ({
  page,
}) => {
  const feria = event(1, 'Feria Fit Bogotá', '2026-11-22');
  const old = [feria.photo, feria.photo_small];
  const { calls, removed, events } = await supabase(page, {
    events: [feria],
    faults: {
      'PATCH /rest/v1/events': [{ status: 'sin-respuesta', guarda: true }],
      'GET /rest/v1/events?id': [{ status: 401 }],
    },
  });
  await page.goto('admin/');
  await enter(page);
  await page.getByRole('button', { name: 'Editar Feria Fit Bogotá' }).click();
  await page
    .getByLabel('Cambiar la foto')
    .setInputFiles({ name: 'nueva.png', mimeType: 'image/png', buffer: png(1500, 2000) });
  await expect(page.getByText('Foto lista')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('alert')).toHaveText('Tu sesión terminó. Entra de nuevo.');
  // Sin saber cuál usa el evento, no borra ninguna.
  expect(removed).toEqual([]);

  await enter(page);
  await expect(page.getByRole('heading', { name: 'Feria Fit Bogotá' })).toBeVisible();
  // El cambio sí quedó: la foto vieja sobra y se borra con la lista. La nueva se queda.
  const [big, small] = attempt(calls, 0);
  expect(events[0]).toMatchObject({ photo: big, photo_small: small });
  await expect.poll(() => removed.toSorted()).toEqual(old.toSorted());
});

test('renueva la sesión antes de que venza y guarda el refresh nuevo', async ({ page }) => {
  const { calls } = await supabase(page);
  const soon = Math.floor(Date.now() / 1000) + 30;
  await page.addInitScript(
    (session) => sessionStorage.setItem('tqc:admin', session),
    JSON.stringify({ access_token: 'viejo', refresh_token: 'refresh-viejo', expires_at: soon }),
  );
  await page.goto('admin/');
  await expect(page.getByRole('heading', { name: 'Eventos', exact: true })).toBeVisible();
  const refresh = calls.find(({ search }) => search === '?grant_type=refresh_token');
  expect(refresh?.body).toEqual({ refresh_token: 'refresh-viejo' });
  const check = calls.find(({ path }) => path === '/rest/v1/rpc/am_i_admin');
  expect(check?.headers.authorization).toBe('Bearer token-1');
  expect(JSON.parse((await stored(page)) ?? '{}')).toMatchObject({ refresh_token: 'refresh-1' });
});

/**
 * Sirve el sitio en `thequinnco.test`, con y sin https: un dominio que no es localhost, así que
 * por http no es un contexto seguro. `/marco/` es una página http con el panel https adentro.
 * `alsoAt` lo sirve también en otro origen.
 */
async function servedAs(page: Page, baseURL: string | undefined) {
  const local = new URL(baseURL ?? '');
  const handler = async (route: Route) => {
    const { pathname, search } = new URL(route.request().url());
    if (pathname === '/marco/')
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><title>Marco</title><iframe src="https://thequinnco.test${local.pathname}admin/"></iframe>`,
      });
    const response = await route.fetch({
      url: `${local.origin}${pathname}${search}`,
      headers: { 'accept-encoding': 'identity' },
    });
    return route.fulfill({
      status: response.status(),
      contentType: response.headers()['content-type'] ?? 'text/html',
      body: await response.body(),
    });
  };
  const alsoAt = (origin: string) => page.route(`${origin}/**`, handler);
  await alsoAt('http://thequinnco.test');
  await alsoAt('https://thequinnco.test');
  return { base: local.pathname, alsoAt };
}

test('por http pasa a https antes de pintar: la contraseña solo se pide con candado', async ({
  page,
  baseURL,
}) => {
  const { base } = await servedAs(page, baseURL);
  // Anota en qué protocolo aparece un campo de contraseña.
  const asked = new Set<string>();
  await page.exposeBinding('pideClave', (_source, protocol: string) => asked.add(protocol));
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('input[type="password"]'))
        (window as unknown as { pideClave: (protocol: string) => void }).pideClave(
          location.protocol,
        );
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`http://thequinnco.test${base}admin/?desde=feria`);
  await expect(page.getByLabel('Contraseña')).toBeVisible();
  expect(page.url()).toBe(`https://thequinnco.test${base}admin/?desde=feria`);
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  expect([...asked]).toEqual(['https:']);
});

test('si la página sigue sin ser segura, no pide la contraseña y manda a la de https', async ({
  page,
  baseURL,
}) => {
  const { base, alsoAt } = await servedAs(page, baseURL);
  const { calls } = await supabase(page);
  // Dentro de una página http, el panel https tampoco es un contexto seguro y ya está en https.
  await page.goto(`http://thequinnco.test/marco/`);
  const panel = page.frameLocator('iframe');
  await expect(panel.getByText('Entra por')).toBeVisible();
  const frame = page.frame({ url: `https://thequinnco.test${base}admin/` });
  expect(await frame?.evaluate(() => [isSecureContext, location.protocol])).toEqual([
    false,
    'https:',
  ]);
  await expect(panel.getByLabel('Contraseña')).toHaveCount(0);
  await expect(panel.getByLabel('Correo')).toHaveCount(0);
  expect(calls).toEqual([]);

  // El botón saca el panel del marco: la página entera pasa a la dirección con candado.
  const link = panel.getByRole('link', { name: 'Abrir el panel seguro' });
  const href = (await link.getAttribute('href')) ?? '';
  expect(href).toMatch(new RegExp(`^https://[^/]+${base}admin/$`));
  await expect(panel.getByText(`Entra por ${href}`)).toBeVisible();
  // Es la acción de la pantalla: un botón como los demás, no un enlace en la frase.
  await expect(link).toHaveClass(/\bboton\b/);
  expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await alsoAt(new URL(href).origin);
  await link.click();
  await expect(page).toHaveURL(href);
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  await expect(page.getByLabel('Contraseña')).toBeVisible();
});

test('sin crypto.randomUUID, el formulario abre y los ids son UUID v4', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(Crypto.prototype, 'randomUUID'));
  const { calls } = await supabase(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('admin/');
  expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe('undefined');
  await enter(page);
  await page.getByRole('button', { name: 'Agregar evento' }).click();
  await fillNew(page, 'Feria Fit Cali');
  await page.getByRole('button', { name: 'Guardar evento' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado.' })).toBeVisible();
  const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  expect((inserts(calls)[0]?.body as Row).id).toMatch(v4);
  const [big, small] = attempt(calls, 0);
  expect(big?.slice(5, 41)).toMatch(v4);
  expect(small?.slice(5, 41)).toBe(big?.slice(5, 41));
  expect(errors).toEqual([]);
});
