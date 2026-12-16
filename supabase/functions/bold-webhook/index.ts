/**
 * Recibe los avisos de pago de Bold y los anota en la base (`record_bold_event`).
 *
 * Corre sin verificación de JWT (ver supabase/config.toml): la firma `x-bold-signature` es
 * su única protección. Bold espera un 200 en menos de 2 segundos; sin él, reintenta a los
 * 15 minutos, 1 hora, 4, 8 y 24 horas. Por eso responde 200 también cuando ignora el aviso,
 * y 500 solo si la base no pudo anotarlo y vale la pena que Bold lo repita.
 *
 * `BOLD_MODO_PRUEBAS` acepta además la firma de prueba (llave vacía), solo en el tramo de fechas
 * que dice y de una semana como mucho: con esa firma cualquiera puede fingir un aviso. El valor
 * fija cuándo abre y cuándo cierra; si no vale hoy, cada aviso deja en Logs por qué.
 */
import {
  readBoldEvent,
  serviceHeaders,
  testMode,
  testModeWarning,
  verifyWebhook,
} from '../_shared/bold.ts';

// Lo poco que se usa de Deno, para que `astro check` revise este archivo. En Supabase manda el real.
declare const Deno: {
  serve(handler: (request: Request) => Response | Promise<Response>): unknown;
  env: { get(name: string): string | undefined };
};

/** Un aviso de Bold pesa 1 o 2 KB. */
const MAX_BODY = 65_536;

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'metodo' }, 405);

  const secret = Deno.env.get('BOLD_SECRET_KEY') ?? '';
  const test = testMode(Deno.env.get('BOLD_MODO_PRUEBAS'));
  const testOpen = test.state === 'abierto';
  const warning = testModeWarning(test);
  if (warning) console.warn(`bold-webhook: ${warning}`);
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const service = serviceHeaders((name) => Deno.env.get(name));
  if ((!secret && !testOpen) || !supabaseUrl || !service) {
    console.error('bold-webhook: faltan BOLD_SECRET_KEY o la clave secreta de Supabase');
    return json({ error: 'configuracion' }, 503);
  }

  // La firma se calcula sobre los bytes tal como llegaron, antes de leer el JSON.
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BODY) return json({ error: 'tamano' }, 413);
  const signature = request.headers.get('x-bold-signature');
  if (!(await verifyWebhook(bytes, signature, secret, { allowTestKey: testOpen }))) {
    // Sin la firma ni el cuerpo: solo la pista para quien revisa los Logs.
    console.warn(
      'bold-webhook: la firma no coincide; revisa BOLD_SECRET_KEY o, si es un aviso de prueba, BOLD_MODO_PRUEBAS',
    );
    return json({ error: 'firma' }, 401);
  }

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    parsed = null;
  }
  const event = readBoldEvent(parsed);
  if (!event) {
    console.warn('bold-webhook: aviso firmado sin los datos esperados');
    return json({ ok: true }, 200);
  }

  try {
    const reply = await fetch(`${supabaseUrl}/rest/v1/rpc/record_bold_event`, {
      method: 'POST',
      headers: { ...service, 'content-type': 'application/json' },
      body: JSON.stringify({
        p_event_key: event.eventKey,
        p_type: event.type,
        p_reference: event.reference,
        p_payment_id: event.paymentId,
        p_amount: event.amount,
        p_currency: event.currency,
      }),
      signal: AbortSignal.timeout(1200),
    });
    const outcome: unknown = await reply.json().catch(() => null);
    if (reply.ok) {
      const reference = event.reference ?? 'sin referencia';
      console.log(`bold-webhook: ${event.type} ${reference}: ${String(outcome)}`);
      return json({ ok: true }, 200);
    }
    // Un aviso que la base rechaza por sus datos no mejora con reintentos.
    if (reply.status === 400) {
      console.error('bold-webhook: la base rechazó el aviso', outcome);
      return json({ ok: true }, 200);
    }
    console.error('bold-webhook: la base falló', reply.status, outcome);
  } catch {
    console.error('bold-webhook: la base no respondió a tiempo');
  }
  return json({ error: 'base' }, 500);
});
