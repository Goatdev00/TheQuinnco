/**
 * Módulo compartido de las Edge Functions de Bold y freno de llaves del build. Corre en Node,
 * sin abrir el navegador: las firmas se comparan con node:crypto y con el vector de la
 * documentación de Bold.
 */
import { spawnSync } from 'node:child_process';
import { createHash, createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import {
  allowedOrigins,
  checkoutError,
  corsHeaders,
  equalHex,
  integritySignature,
  readAttempt,
  readBoldEvent,
  readCheckoutRequest,
  serviceHeaders,
  testMode,
  testModeOpen,
  testModeWarning,
  toBase64,
  verifyWebhook,
  webhookSignature,
} from '../supabase/functions/_shared/bold.ts';

const SECRET = 'kgfq2nN0o52XqnuXZWIN2F';
const bytes = (text: string) => new TextEncoder().encode(text);
/** Como lo calcula el plugin oficial de Bold: HMAC del Base64 de los bytes crudos. */
const nodeSignature = (raw: Uint8Array, secret: string) =>
  createHmac('sha256', secret).update(Buffer.from(raw).toString('base64')).digest('hex');

// Ejemplos de la documentación del webhook de Bold (developers.bold.co/webhook).
const PSE = `{
  "id": "7d9b5c2a-1f8e-4a3d-9b0c-2e1f4a5b6c7d",
  "type": "SALE_APPROVED",
  "subject": "TEWGMSUI9L7",
  "source": "/payments/pse/payments",
  "spec_version": "1.0",
  "time": 1761066500000000000,
  "data": {
    "payment_id": "TEWGMSUI9L7",
    "merchant_id": "MRCH543210PSE",
    "created_at": "2025-10-21T13:05:00-05:00",
    "amount": {
      "currency": "COP",
      "total": 99900,
      "taxes": [{ "base": 84000, "type": "VAT", "value": 15960 }],
      "tip": 0
    },
    "user_id": "pse_transaction_id_789012",
    "metadata": { "reference": "ECOM-FACT-10556" },
    "bold_code": "B000",
    "payer_email": "usuario.pse@comprasweb.co",
    "payment_method": "PSE",
    "integration": "LINK"
  },
  "datacontenttype": "application/json",
  "seller": { "name": "María", "last_name": "Rodríguez", "email": "XXXX@XXX.XX" }
}`;
const CARD_WEB = {
  id: 'a9c1d0f5-3b7e-4d2a-9f6c-8e4b5d2f0a1b',
  type: 'SALE_APPROVED',
  subject: 'CNPCGSPS2WBA8',
  data: {
    payment_id: 'CNPCGSPS2WBA8',
    amount: { currency: 'COP', total: 59900, tip: 500 },
    metadata: { reference: 'WEB-ORD-009876' },
    payment_method: 'CARD_WEB',
    integration: 'LINK',
  },
};
const QR = {
  id: '2d49ef9b-ee8b-47d9-8bb1-ce60bc214116',
  type: 'SALE_APPROVED',
  data: {
    payment_id: 'TS1CGZVLR3P',
    amount: { currency: 'COP', total: 1000, taxes: [], tip: 0 },
    metadata: { reference: null },
    payment_method: 'QR',
    integration: 'POS',
  },
};
// El rechazo que devuelve la consulta de avisos no trae moneda.
const REJECTED = {
  id: '191850cb-00f8-4f64-aa5f-4975848e9428',
  type: 'SALE_REJECTED',
  data: {
    payment_id: 'CP332C3C9WZU',
    amount: { total: 111111, tip: 9662 },
    metadata: { reference: 'ORD-SHOP03-1719242727607215713' },
  },
};

test.describe('firma de integridad', () => {
  test('coincide con el vector de la documentación de Bold', async () => {
    expect(await integritySignature('inv0334', '39400', 'COP', SECRET)).toBe(
      '620a64c6eab8858d0f96d4f818a1d77be5e9b9eb9dc681f527de1af54fc1b739',
    );
  });

  test('es SHA-256 de referencia, monto, moneda y llave, pegados', async () => {
    const reference = 'TQC-ABC234-k3j9x0qa-p';
    const expected = createHash('sha256').update(`${reference}46000COP${SECRET}`).digest('hex');
    expect(await integritySignature(reference, '46000', 'COP', SECRET)).toBe(expected);
    expect(await integritySignature(reference, 46000, 'COP', SECRET)).toBe(expected);
  });
});

test.describe('firma del webhook', () => {
  const bodies: Record<string, Uint8Array> = {
    ascii: bytes('{"type":"SALE_APPROVED"}'),
    'con tildes': bytes(PSE),
    'con emoji': bytes('{"nota":"¡Qué rico! 🥣"}'),
    'más grande que un trozo': bytes(JSON.stringify({ relleno: 'ñ'.repeat(40_000) })),
    vacío: new Uint8Array(0),
  };

  for (const [name, body] of Object.entries(bodies)) {
    test(`coincide con node:crypto: ${name}`, async () => {
      expect(toBase64(body)).toBe(Buffer.from(body).toString('base64'));
      expect(await webhookSignature(body, SECRET)).toBe(nodeSignature(body, SECRET));
      // Llave vacía de los avisos de prueba: node:crypto la acepta tal cual.
      expect(await webhookSignature(body, '')).toBe(nodeSignature(body, ''));
    });
  }

  test('acepta la firma buena y rechaza las alteradas', async () => {
    const body = bytes(PSE);
    const good = nodeSignature(body, SECRET);
    const changed = good.slice(0, -1) + (good.endsWith('0') ? '1' : '0');
    expect(await verifyWebhook(body, good, SECRET)).toBe(true);
    expect(await verifyWebhook(body, ` ${good.toUpperCase()} `, SECRET)).toBe(true);
    expect(await verifyWebhook(body, changed, SECRET)).toBe(false);
    expect(await verifyWebhook(body, good.slice(0, 63), SECRET)).toBe(false);
    expect(await verifyWebhook(body, null, SECRET)).toBe(false);
    expect(await verifyWebhook(body, good, 'otra-llave')).toBe(false);
    expect(await verifyWebhook(bytes(PSE.replace('99900', '99901')), good, SECRET)).toBe(false);
  });

  test('la firma de prueba solo pasa con allowTestKey', async () => {
    const body = bytes(PSE);
    const signed = nodeSignature(body, '');
    expect(await verifyWebhook(body, signed, SECRET)).toBe(false);
    expect(await verifyWebhook(body, signed, '')).toBe(false);
    expect(await verifyWebhook(body, signed, SECRET, { allowTestKey: true })).toBe(true);
    expect(await verifyWebhook(body, signed, '', { allowTestKey: true })).toBe(true);
  });

  test('el modo de pruebas vale solo en su tramo, de una semana como mucho', () => {
    // 23:30 del 14 de diciembre en Colombia, ya 15 de diciembre en UTC.
    const now = new Date('2026-12-15T04:30:00Z');
    // Un solo día vale solo ese día, en fecha de Colombia.
    expect(testModeOpen('2026-12-14', now)).toBe(true);
    expect(testModeOpen(' 2026-12-14 ', now)).toBe(true);
    expect(testModeOpen('2026-12-15', now)).toBe(false);
    expect(testModeOpen('2026-12-13', now)).toBe(false);
    // Tramo con el primer y el último día incluidos: hasta 7 días.
    expect(testModeOpen('2026-12-14..2026-12-20', now)).toBe(true);
    expect(testModeOpen('2026-12-08..2026-12-14', now)).toBe(true);
    expect(testModeOpen(' 2026-12-12 .. 2026-12-16 ', now)).toBe(true);
    expect(testModeOpen('2026-12-15..2026-12-18', now)).toBe(false);
    expect(testModeOpen('2026-12-07..2026-12-13', now)).toBe(false);
    // Más de 7 días, al revés o mal escrito: nunca vale, ni dentro de sus fechas.
    for (const value of [
      undefined,
      null,
      '',
      'si',
      '2026-02-31',
      '14/12/2026',
      '2026-12-14x',
      '2026-12-14..2026-12-21',
      '2026-12-01..2027-01-31',
      '2026-12-16..2026-12-14',
      '2026-12-14..',
      '..2026-12-14',
      '2026-12-14...2026-12-15',
      '2026-12-13..2026-12-14..2026-12-15',
    ])
      expect(testModeOpen(value, now)).toBe(false);
  });

  test('una fecha lejana no abre sola el modo de pruebas', () => {
    // Antes, `2027-01-15` se abría sola la semana anterior a esa fecha.
    const at = (day: string) => new Date(`${day}T17:00:00Z`);
    for (const day of ['2026-12-15', '2027-01-08', '2027-01-14', '2027-01-16'])
      expect(testModeOpen('2027-01-15', at(day))).toBe(false);
    expect(testModeOpen('2027-01-15', at('2027-01-15'))).toBe(true);
    for (const day of ['2026-12-15', '2027-01-08', '2027-01-15'])
      expect(testModeOpen('2026-12-15..2027-01-15', at(day))).toBe(false);
  });

  test('los Logs dicen por qué el modo de pruebas no vale hoy', () => {
    // Mediodía del 15 de diciembre en Colombia.
    const now = new Date('2026-12-15T17:00:00Z');
    expect(testMode(undefined, now)).toEqual({ state: 'apagado' });
    expect(testMode(' ', now)).toEqual({ state: 'apagado' });
    expect(testMode('2026-12-15..2026-12-21', now)).toEqual({ state: 'abierto' });
    expect(testMode('2027-01-10..2027-01-15', now)).toEqual({
      state: 'antes',
      start: '2027-01-10',
    });
    expect(testMode('2026-12-10..2026-12-14', now)).toEqual({ state: 'vencido' });
    expect(testMode('2026-12-15..2026-12-22', now)).toEqual({ state: 'invalido' });

    const warning = (value: string | undefined) => testModeWarning(testMode(value, now));
    expect(warning('2026-12-15..2027-01-15')).toBe(
      'BOLD_MODO_PRUEBAS está mal escrito o es de más de 7 días: nunca vale; corrígelo o bórralo',
    );
    expect(warning('15/12/2026')).toContain('mal escrito');
    expect(warning('2027-01-15')).toBe('BOLD_MODO_PRUEBAS todavía no empieza (abre el 2027-01-15)');
    expect(warning('2026-12-10..2026-12-14')).toBe('BOLD_MODO_PRUEBAS ya terminó: bórralo');
    expect(warning('2026-12-15')).toBeNull();
    expect(warning(undefined)).toBeNull();
  });

  test('compara sin cortar y solo firmas del mismo largo', () => {
    expect(equalHex('a1b2', 'a1b2')).toBe(true);
    expect(equalHex('a1b2', 'a1b3')).toBe(false);
    expect(equalHex('a1b2', 'a1b')).toBe(false);
  });
});

test.describe('avisos de Bold', () => {
  test('pago con PSE', () => {
    expect(readBoldEvent(JSON.parse(PSE))).toEqual({
      eventKey: 'TEWGMSUI9L7:SALE_APPROVED',
      type: 'SALE_APPROVED',
      reference: 'ECOM-FACT-10556',
      paymentId: 'TEWGMSUI9L7',
      amount: 99900,
      currency: 'COP',
    });
  });

  test('tarjeta web: el total ya trae la propina', () => {
    expect(readBoldEvent(CARD_WEB)).toMatchObject({ reference: 'WEB-ORD-009876', amount: 59900 });
  });

  test('venta con QR, sin referencia', () => {
    expect(readBoldEvent(QR)).toMatchObject({
      eventKey: 'TS1CGZVLR3P:SALE_APPROVED',
      reference: null,
    });
  });

  test('rechazo sin moneda', () => {
    expect(readBoldEvent(REJECTED)).toMatchObject({
      eventKey: 'CP332C3C9WZU:SALE_REJECTED',
      amount: 111111,
      currency: null,
    });
  });

  test('sin payment_id usa el id del aviso', () => {
    expect(readBoldEvent({ id: 'aviso-1', type: 'VOID_REJECTED', data: {} })).toEqual({
      eventKey: 'aviso-1',
      type: 'VOID_REJECTED',
      reference: null,
      paymentId: null,
      amount: null,
      currency: null,
    });
  });

  test('descarta lo que no es un aviso', () => {
    for (const value of [null, 'texto', [], {}, { type: 'SALE_APPROVED' }, { id: 'x', data: {} }]) {
      expect(readBoldEvent(value)).toBeNull();
    }
  });
});

test.describe('ayudas de las funciones', () => {
  test('orígenes permitidos y CORS', () => {
    expect(allowedOrigins(undefined)).toEqual(['https://thequinnco.co']);
    expect(allowedOrigins(' https://thequinnco.co/ , http://localhost:4321 ')).toEqual([
      'https://thequinnco.co',
      'http://localhost:4321',
    ]);
    const allowed = allowedOrigins('');
    expect(corsHeaders('https://thequinnco.co', allowed)).toMatchObject({
      'access-control-allow-origin': 'https://thequinnco.co',
      'access-control-allow-headers': 'apikey, content-type, authorization, x-client-info',
    });
    expect(corsHeaders('https://otro.co', allowed)).toBeNull();
    expect(corsHeaders(null, allowed)).toBeNull();
  });

  test('el navegador solo manda código y celular válidos', () => {
    expect(readCheckoutRequest({ code: 'TQC-ABC234', phone: '3001234567' })).toEqual({
      code: 'TQC-ABC234',
      phone: '3001234567',
    });
    for (const value of [
      { code: 'TQC-ABC23O', phone: '3001234567' },
      { code: 'TQC-ABC234', phone: '300123456' },
      { code: 'TQC-ABC234' },
      null,
    ]) {
      expect(readCheckoutRequest(value)).toBeNull();
    }
  });

  test('clave de servicio: primero la nueva, luego la heredada', () => {
    const env =
      (values: Record<string, string>) =>
      (name: string): string | undefined =>
        values[name];
    expect(serviceHeaders(env({ SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}' }))).toEqual({
      apikey: 'sb_secret_x',
    });
    // Después de cambiar la clave en Supabase: la nueva tiene otro nombre y no hay heredada.
    expect(
      serviceHeaders(env({ SUPABASE_SECRET_KEYS: '{"rotated_secret_key":"sb_secret_y"}' })),
    ).toEqual({ apikey: 'sb_secret_y' });
    // La rotada va antes que la heredada, que se puede desactivar.
    expect(
      serviceHeaders(
        env({
          SUPABASE_SECRET_KEYS: '{"rotated_secret_key":"sb_secret_y"}',
          SUPABASE_SERVICE_ROLE_KEY: 'eyJ.x.y',
        }),
      ),
    ).toEqual({ apikey: 'sb_secret_y' });
    // Mientras existen las dos, sigue la que se llama default.
    expect(
      serviceHeaders(
        env({
          SUPABASE_SECRET_KEYS: '{"rotated_secret_key":"sb_secret_y","default":"sb_secret_x"}',
        }),
      ),
    ).toEqual({ apikey: 'sb_secret_x' });
    expect(
      serviceHeaders(
        env({
          SUPABASE_SECRET_KEYS: '{"otra":"no-es-secreta"}',
          SUPABASE_SERVICE_ROLE_KEY: 'eyJ.x.y',
        }),
      ),
    ).toEqual({ apikey: 'eyJ.x.y', authorization: 'Bearer eyJ.x.y' });
    expect(
      serviceHeaders(env({ SUPABASE_SECRET_KEYS: '{}', SUPABASE_SERVICE_ROLE_KEY: 'eyJ.x.y' })),
    ).toEqual({ apikey: 'eyJ.x.y', authorization: 'Bearer eyJ.x.y' });
    expect(serviceHeaders(env({ SUPABASE_SECRET_KEYS: 'no es json' }))).toBeNull();
  });

  test('errores de la base a respuestas para el navegador', () => {
    expect(checkoutError({ code: 'PT404' })).toEqual({ status: 404, error: 'pedido' });
    expect(checkoutError({ code: 'PT409' })).toEqual({ status: 409, error: 'no_pagable' });
    expect(checkoutError({ code: 'PT429' })).toEqual({ status: 429, error: 'intentos' });
    expect(checkoutError({ code: '22023' })).toEqual({ status: 400, error: 'datos' });
    expect(checkoutError({ code: 'PGRST202' })).toEqual({ status: 502, error: 'base' });
    expect(checkoutError(null)).toEqual({ status: 502, error: 'base' });
  });

  test('solo acepta un intento con referencia que termina en letra y monto de Bold', () => {
    const reference = 'TQC-ABC234-k3j9x0qa-p';
    expect(readAttempt([{ reference, amount: 46000 }])).toEqual({ reference, amount: 46000 });
    expect(readAttempt([{ reference: 'TQC-ABC234-12', amount: 46000 }])).toBeNull();
    expect(readAttempt([{ reference, amount: 999 }])).toBeNull();
    expect(readAttempt([{ reference, amount: '46000' }])).toBeNull();
    expect(readAttempt([])).toBeNull();
  });
});

test.describe('clave de Supabase del sitio', () => {
  /**
   * Carga astro.config.mjs en otro proceso, una vez por clave, como al construir.
   * Devuelve el error de cada carga, o null si cargó bien.
   */
  function loadConfig(keys: string[]): (string | null)[] {
    const script = `
      const out = [];
      for (const [i, key] of JSON.parse(process.env.CLAVES).entries()) {
        process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
        try {
          await import('./astro.config.mjs?caso=' + i);
          out.push(null);
        } catch (error) {
          out.push(error.message);
        }
      }
      console.log(JSON.stringify(out));`;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, CLAVES: JSON.stringify(keys) },
      encoding: 'utf8',
    });
    const out: unknown = JSON.parse(run.stdout.trim().split('\n').pop() || 'null');
    if (!Array.isArray(out)) throw new Error(`No se pudo probar astro.config.mjs: ${run.stderr}`);
    return out;
  }

  /** Clave heredada de Supabase: un JWT con el rol en el segmento del medio. */
  const jwt = (role: string) =>
    [
      { alg: 'HS256', typ: 'JWT' },
      { iss: 'supabase', ref: 'abcdefghijklmnopqrst', role },
    ]
      .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
      .join('.') + '.firma';

  test('el build sigue solo con una clave publishable y no muestra la que rechaza', () => {
    const secret = 'sb_secret_AbCdEf0123456789';
    const service = jwt('service_role');
    // La secreta, como puede quedar pegada en la variable de GitHub o en el .env.
    const secrets = [
      secret,
      ` ${secret} `,
      `"${secret}"`,
      `'${secret}'`,
      `PUBLIC_SUPABASE_PUBLISHABLE_KEY=${secret}`,
      `Bearer ${secret}`,
      service,
      `"${service}"`,
      `Bearer ${service}`,
    ];
    const others = [
      '"sb_publishable_prueba"',
      'sb_publishable_prueba otra',
      'mi-clave',
      jwt('authenticated'),
    ];
    const good = ['sb_publishable_prueba', ' sb_publishable_Ab-9_x ', jwt('anon'), '', ' '];
    const results = loadConfig([...secrets, ...others, ...good]);

    for (const [i, error] of results.slice(0, secrets.length).entries()) {
      expect(error, secrets[i]).toContain(
        'PUBLIC_SUPABASE_PUBLISHABLE_KEY tiene la clave secreta de Supabase',
      );
      expect(error, secrets[i]).toContain(
        'quedó a la vista en sus registros: cámbiala en Supabase',
      );
      expect(error, secrets[i]).toContain('docs/04-supabase-y-bold.md, «Si algo no funciona»');
      expect(error, secrets[i]).not.toContain(secret);
      expect(error, secrets[i]).not.toContain(service);
    }
    for (const [i, error] of results.slice(secrets.length, -good.length).entries()) {
      expect(error, others[i]).toContain(
        'PUBLIC_SUPABASE_PUBLISHABLE_KEY no es una clave publishable de Supabase',
      );
      expect(error, others[i]).toContain('docs/04-supabase-y-bold.md, paso 10');
      expect(error, others[i]).not.toContain(others[i]);
    }
    expect(results.slice(-good.length)).toEqual(good.map(() => null));
  });
});
