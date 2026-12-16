import { useStore } from '@nanostores/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { MAX_QUANTITY, type Sku } from '@/data/products';
import { CITIES, OTHER_TOWN, ZONES, zoneOf, type Zone } from '@/data/shipping';
import { track } from '@/lib/analytics';
import { $count, $lines, $total, setQuantity } from '@/lib/cart';
import { checkout } from '@/lib/checkout';
import { BoldError, boldProblem, payOnline } from '@/lib/checkout/bold';
import { boldEnabled, METHODS, type Method, type MethodId } from '@/lib/checkout/methods';
import { settlePayment } from '@/lib/checkout/pending';
import { formatCOP, formatSubtotal, formatTotal } from '@/lib/money';
import { buildOrder, type Customer } from '@/lib/order';
import { arrival, shippingHint } from '@/lib/shipping';
import { url } from '@/lib/url';
import { normalizePhone, validate, type Errors } from '@/lib/validate';
import PendingPrice from '../cart/PendingPrice';
import MethodIcon from './MethodIcon';
import './checkout.css';

interface Props {
  thumbs: Record<Sku, string>;
  /** Tarifas de envío en una frase, para antes de elegir ciudad. */
  shipping: string;
}

type FieldName = 'name' | 'phone' | 'town' | 'address';

const text = (data: FormData, name: string) => String(data.get(name) ?? '').trim();

/** Bold va junto a WhatsApp; con otra forma de pedido configurada, no se ofrece. */
const offerBold = boldEnabled && checkout.mode === 'whatsapp';
const whatsappMethod = METHODS.find((m) => m.payment === 'whatsapp') as Method;

export default function Checkout({ thumbs, shipping }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const send = useRef<HTMLButtonElement>(null);
  const toWhatsapp = useRef<HTMLButtonElement>(null);
  const lines = useStore($lines);
  const count = useStore($count);
  const products = useStore($total);
  const [ready, setReady] = useState(false);
  const [choice, setChoice] = useState('');
  const [method, setMethod] = useState<MethodId>(offerBold ? 'credito' : 'whatsapp');
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const [boldFailed, setBoldFailed] = useState(false);

  useEffect(() => {
    setReady(true);
    if ($count.get() > 0) track('begin_checkout', { items: $count.get(), total: $total.get() });
    // Volver atrás desde Bold o WhatsApp puede traer la página congelada: el botón vuelve a
    // servir y, si el pago pasó mientras tanto, el carrito se vacía para no cobrarlo otra vez.
    const thaw = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setSending(false);
      void settlePayment();
    };
    window.addEventListener('pageshow', thaw);
    return () => window.removeEventListener('pageshow', thaw);
  }, []);

  if (!ready) return <p class="lead">Cargando tu carrito…</p>;

  if (count === 0)
    return (
      <div class="pedido-vacio">
        <p class="lead">Tu carrito está vacío. Agrega algo y vuelve aquí para enviar el pedido.</p>
        <a class="boton" href={url('#tienda')}>
          Ver la tienda
        </a>
      </div>
    );

  const zone: Zone | null = choice === '' ? null : choice === OTHER_TOWN ? 'otra' : zoneOf(choice);
  const allPriced = lines.every((l) => l.subtotal !== null);
  const anyPriced = lines.some((l) => l.subtotal !== null);
  const shipPrice = zone === null ? null : ZONES[zone].price;
  // Para pagar en línea hace falta saber todo el valor: productos con precio y envío con tarifa.
  const online = offerBold && allPriced && zone !== 'otra';
  const picked = METHODS.find((m) => m.id === method) ?? whatsappMethod;
  const active = online || picked.payment === 'whatsapp' ? picked : whatsappMethod;
  const due = allPriced && shipPrice !== null ? products + shipPrice : null;

  /**
   * Mientras envía, el botón se apaga y el foco se pierde. Al terminar, el foco vuelve a él, o
   * a `target` si lo que sigue es otro botón.
   */
  function refocus(target: { current: HTMLElement | null } = send) {
    requestAnimationFrame(() => {
      const current = document.activeElement;
      if (!current || current === document.body || current === send.current)
        target.current?.focus();
    });
  }

  async function submit(event: Event) {
    event.preventDefault();
    if (!form.current || sending) return;
    const data = new FormData(form.current);
    const selected = text(data, 'city');
    const other = selected === OTHER_TOWN;
    const customer: Customer = {
      name: text(data, 'name'),
      phone: text(data, 'phone'),
      city: other ? text(data, 'town') : selected,
      zone: other ? 'otra' : zoneOf(selected),
      address: text(data, 'address'),
      notes: text(data, 'notes'),
    };
    const found = validate(customer, data.get('consent') === 'on', selected !== '');
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.current.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    customer.phone = normalizePhone(customer.phone) ?? customer.phone;
    setSending(true);
    setProblem('');
    setBoldFailed(false);
    const order = buildOrder(customer, $lines.get(), active.payment, active.label);
    if (active.payment === 'bold') {
      track('add_payment_info', { method: active.label });
      try {
        // Bold lleva a su página. Si algo falla antes, se queda aquí con el aviso.
        await payOnline(order);
      } catch (error) {
        setSending(false);
        setBoldFailed(true);
        setProblem(boldProblem(error));
        // Con el tope de intentos, pagar otra vez no sirve: el foco va a pedir por WhatsApp.
        refocus(error instanceof BoldError && error.problem === 'intentos' ? toWhatsapp : send);
      }
      return;
    }
    try {
      const { next } = await checkout.submit(order);
      window.location.assign(next);
    } catch {
      setSending(false);
      setProblem(
        'No pudimos preparar el pedido. Tus datos siguen aquí: intenta enviarlo de nuevo.',
      );
      refocus();
    }
  }

  const field = (
    name: FieldName,
    label: string,
    props: Record<string, string | number> = {},
    hint?: string,
  ) => (
    <div class="campo">
      <label for={name}>{label}</label>
      <input
        id={name}
        name={name}
        type="text"
        maxLength={120}
        aria-invalid={errors[name] ? 'true' : undefined}
        aria-describedby={errors[name] ? `${name}-error` : hint ? `${name}-ayuda` : undefined}
        {...props}
      />
      {errors[name] ? (
        <p class="error" id={`${name}-error`}>
          {errors[name]}
        </p>
      ) : (
        hint && (
          <p class="ayuda" id={`${name}-ayuda`}>
            {hint}
          </p>
        )
      )}
    </div>
  );

  const productsTotal = formatTotal(lines, 'Productos');
  const total = !anyPriced
    ? { label: 'Total', value: 'Por confirmar' }
    : {
        label: !allPriced ? 'Total parcial' : shipPrice === null ? 'Total sin envío' : 'Total',
        value: formatCOP(products + (shipPrice ?? 0)),
      };
  const shippingValue =
    zone === null ? 'Según la ciudad' : shipPrice === null ? 'Por cotizar' : formatCOP(shipPrice);
  const shippingNote =
    zone === null
      ? shipping
      : shipPrice === null
        ? 'A otros municipios te cotizamos el envío por WhatsApp.'
        : `Llega en ${arrival(zone)}.`;

  const whyNotOnline = !offerBold
    ? ''
    : zone === 'otra'
      ? 'Con otro municipio, el pedido sigue por WhatsApp: ahí te cotizamos el envío.'
      : !allPriced
        ? 'Hay productos con precio por confirmar, así que este pedido sigue por WhatsApp.'
        : '';

  const action = !checkout.available
    ? 'Pedidos próximamente'
    : active.payment === 'bold'
      ? sending
        ? 'Abriendo el pago…'
        : due === null
          ? 'Ir a pagar'
          : `Pagar ${formatCOP(due)}`
      : sending
        ? 'Preparando el pedido…'
        : checkout.action;

  const help =
    active.payment === 'bold'
      ? 'Te llevamos a Bold para pagar. Allá eliges el medio y, al terminar, vuelves aquí.'
      : `Se abre WhatsApp con el pedido escrito. Ahí ${zone === 'otra' ? 'te cotizamos el envío y ' : ''}acordamos el pago.`;

  return (
    <div class="pedido">
      <form ref={form} onSubmit={submit} noValidate>
        {field('name', 'Nombre y apellido', { autocomplete: 'name' })}
        {field(
          'phone',
          'Celular',
          { type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', maxLength: 20 },
          'Por aquí coordinamos el envío.',
        )}

        <div class="campo">
          <label for="city">Ciudad</label>
          <select
            id="city"
            name="city"
            autocomplete="address-level2"
            value={choice}
            onChange={(event) => setChoice(event.currentTarget.value)}
            aria-invalid={errors.city ? 'true' : undefined}
            aria-describedby={errors.city ? 'city-error' : 'city-ayuda'}
          >
            <option value="" disabled>
              Elige tu ciudad
            </option>
            {CITIES.map(({ name }) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value={OTHER_TOWN}>Otro municipio</option>
          </select>
          {errors.city ? (
            <p class="error" id="city-error">
              {errors.city}
            </p>
          ) : (
            <p class="ayuda" id="city-ayuda">
              {shippingHint(zone)}
            </p>
          )}
        </div>
        {choice === OTHER_TOWN &&
          field('town', 'Municipio', { autocomplete: 'address-level2', maxLength: 80 })}
        {field('address', 'Dirección', { autocomplete: 'street-address', maxLength: 200 })}
        <div class="campo">
          <label for="notes">
            Notas <span>(opcional)</span>
          </label>
          <textarea id="notes" name="notes" rows={3} maxLength={400} />
        </div>

        {offerBold && (
          <fieldset class="pago" aria-describedby={whyNotOnline ? 'pago-nota' : undefined}>
            <legend>Medio de pago</legend>
            <div class="medios">
              {METHODS.map((m) => {
                const off = m.payment === 'bold' && !online;
                return (
                  <label key={m.id} class="medio" data-apagado={off ? '' : undefined}>
                    <input
                      type="radio"
                      name="method"
                      value={m.id}
                      checked={active.id === m.id}
                      disabled={off}
                      onChange={() => {
                        setMethod(m.id);
                        setProblem('');
                        setBoldFailed(false);
                      }}
                    />
                    <MethodIcon icon={m.icon} />
                    <span class="medio-texto">
                      <strong>{m.label}</strong>
                      <span>{m.detail}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {whyNotOnline && (
              <p class="ayuda" id="pago-nota">
                {whyNotOnline}
              </p>
            )}
          </fieldset>
        )}

        <div class="campo">
          <label class="acepta">
            <input
              type="checkbox"
              name="consent"
              aria-invalid={errors.consent ? 'true' : undefined}
              aria-describedby={errors.consent ? 'consent-error' : undefined}
            />
            <span>
              Autorizo el <a href={url('legal/privacidad')}>tratamiento de mis datos</a> para
              preparar y enviar este pedido.
            </span>
          </label>
          {errors.consent && (
            <p class="error" id="consent-error">
              {errors.consent}
            </p>
          )}
        </div>

        <button
          ref={send}
          class="boton"
          type="submit"
          disabled={sending || !checkout.available}
          aria-describedby="pedido-ayuda"
        >
          {action}
        </button>
        <p class="ayuda" id="pedido-ayuda">
          {help}
        </p>
        <p class="error" role="alert">
          {problem}
        </p>
        {boldFailed && (
          <button
            ref={toWhatsapp}
            type="button"
            class="cambiar"
            onClick={() => {
              setMethod(whatsappMethod.id);
              setProblem('');
              setBoldFailed(false);
              // Este botón desaparece: el foco sigue en el de enviar, ya con su texto nuevo.
              requestAnimationFrame(() => send.current?.focus());
            }}
          >
            Mejor pedir por WhatsApp
          </button>
        )}
      </form>

      <section class="resumen mostaza" aria-labelledby="resumen-titulo">
        <h2 id="resumen-titulo">Lo que llevas</h2>
        <ul>
          {lines.map(({ product, quantity, subtotal }) => (
            <li key={product.sku}>
              <img src={thumbs[product.sku]} alt="" width="64" height="64" />
              <div>
                <strong>{product.name}</strong>
                <span>{product.size}</span>
              </div>
              <span class="precio">{formatSubtotal({ subtotal })}</span>
              {/* Mientras se envía, el pedido ya está hecho: cambiar cantidades no lo cambia. */}
              <div class="cantidad" role="group" aria-label={`Cantidad de ${product.name}`}>
                <button
                  type="button"
                  aria-label={`Quitar uno de ${product.name}`}
                  disabled={sending}
                  onClick={() => setQuantity(product.sku, quantity - 1)}
                >
                  −
                </button>
                <output>{quantity}</output>
                <button
                  type="button"
                  aria-label={`Agregar uno de ${product.name}`}
                  disabled={sending || quantity >= MAX_QUANTITY}
                  onClick={() => setQuantity(product.sku, quantity + 1)}
                >
                  +
                </button>
              </div>
            </li>
          ))}
        </ul>
        <dl class="cuentas">
          <div>
            <dt>{productsTotal.label}</dt>
            <dd data-productos>{productsTotal.value}</dd>
          </div>
          <div>
            <dt>Envío</dt>
            <dd data-envio>{shippingValue}</dd>
          </div>
        </dl>
        <p class="total">
          <span>{total.label}</span>
          <output class="precio" data-total aria-live="polite">
            {total.value}
          </output>
        </p>
        <PendingPrice lines={lines} />
        <p>{shippingNote}</p>
      </section>
    </div>
  );
}
