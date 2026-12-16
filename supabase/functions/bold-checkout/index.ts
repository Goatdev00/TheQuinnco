/**
 * Prepara el pago con Bold de un pedido que ya está en la base.
 *
 * El navegador manda solo el código y el celular del pedido. El valor sale de la base
 * (`start_bold_payment`) y la firma se hace aquí con la llave secreta, que nunca sale de
 * Supabase. Corre sin verificación de JWT (ver supabase/config.toml): el pedido solo se
 * encuentra con su código y su celular, y solo se firma el valor que dice la base.
 *
 * Respuestas de error, siempre `{ "error": clave }`: 400 datos, 403 origen, 404 pedido,
 * 409 no_pagable, 429 intentos, 502 base, 503 configuracion. Con cualquiera, la web ofrece
 * seguir por WhatsApp.
 */
import {
  allowedOrigins,
  checkoutError,
  corsHeaders,
  integritySignature,
  readAttempt,
  readCheckoutRequest,
  serviceHeaders,
} from '../_shared/bold.ts';

// Lo poco que se usa de Deno, para que `astro check` revise este archivo. En Supabase manda el real.
declare const Deno: {
  serve(handler: (request: Request) => Response | Promise<Response>): unknown;
  env: { get(name: string): string | undefined };
};

const json = (body: unknown, status: number, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...headers,
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });

/** Lee un JSON sin lanzar. Nulo si no es JSON o si pasa del límite. */
async function readJson(source: Request | Response, limit: number): Promise<unknown> {
  try {
    const body = await source.text();
    return body.length > limit ? null : JSON.parse(body);
  } catch {
    return null;
  }
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  const cors = corsHeaders(origin, allowedOrigins(Deno.env.get('ORIGENES_PERMITIDOS')));
  if (!cors) {
    // Sin CORS, el navegador no ve este error: esta línea en Logs es la única pista.
    const shown = origin ? origin.slice(0, 200) : 'sin origen';
    console.warn(
      `bold-checkout: origen no permitido: ${shown}. Si es tu sitio, agrégalo a ORIGENES_PERMITIDOS`,
    );
    return json({ error: 'origen' }, 403);
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json({ error: 'datos' }, 405, cors);

  const input = readCheckoutRequest(await readJson(request, 2048));
  if (!input) return json({ error: 'datos' }, 400, cors);

  const identityKey = Deno.env.get('BOLD_IDENTITY_KEY');
  const secretKey = Deno.env.get('BOLD_SECRET_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const service = serviceHeaders((name) => Deno.env.get(name));
  if (!identityKey || !secretKey || !supabaseUrl || !service) {
    console.error('bold-checkout: faltan BOLD_IDENTITY_KEY, BOLD_SECRET_KEY o la clave secreta');
    return json({ error: 'configuracion' }, 503, cors);
  }

  let reply: Response;
  try {
    reply = await fetch(`${supabaseUrl}/rest/v1/rpc/start_bold_payment`, {
      method: 'POST',
      headers: { ...service, 'content-type': 'application/json' },
      body: JSON.stringify({ p_code: input.code, p_phone: input.phone }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    console.error('bold-checkout: la base no respondió');
    return json({ error: 'base' }, 502, cors);
  }

  const data = await readJson(reply, 65_536);
  if (!reply.ok) {
    const { status, error } = checkoutError(data);
    if (error === 'base') console.error('bold-checkout: la base falló', reply.status, data);
    return json({ error }, status, cors);
  }
  const attempt = readAttempt(data);
  if (!attempt) {
    console.error('bold-checkout: la base devolvió un intento inválido', data);
    return json({ error: 'base' }, 502, cors);
  }

  // El monto que se firma y el que se manda a Bold deben ser el mismo texto.
  const amount = String(attempt.amount);
  return json(
    {
      orderId: attempt.reference,
      amount,
      currency: 'COP',
      integritySignature: await integritySignature(attempt.reference, amount, 'COP', secretKey),
      apiKey: identityKey,
      description: `Pedido The Quinn Co ${input.code}`,
    },
    200,
    cors,
  );
});
