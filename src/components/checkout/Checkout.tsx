import { useStore } from '@nanostores/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { MAX_QUANTITY, type Sku } from '@/data/products';
import { track } from '@/lib/analytics';
import { $count, $lines, $total, setQuantity } from '@/lib/cart';
import { checkout } from '@/lib/checkout';
import { formatSubtotal, formatTotal } from '@/lib/money';
import { buildOrder, type Customer } from '@/lib/order';
import { url } from '@/lib/url';
import { normalizePhone, validate, type Errors } from '@/lib/validate';
import PendingPrice from '../cart/PendingPrice';
import './checkout.css';

interface Props {
  thumbs: Record<Sku, string>;
  shipping: string;
}

const text = (data: FormData, name: string) => String(data.get(name) ?? '').trim();

export default function Checkout({ thumbs, shipping }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const lines = useStore($lines);
  const count = useStore($count);
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    setReady(true);
    if ($count.get() > 0) track('begin_checkout', { items: $count.get(), total: $total.get() });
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

  async function submit(event: Event) {
    event.preventDefault();
    if (!form.current || sending) return;
    const data = new FormData(form.current);
    const customer: Customer = {
      name: text(data, 'name'),
      phone: text(data, 'phone'),
      city: text(data, 'city'),
      address: text(data, 'address'),
      notes: text(data, 'notes'),
    };
    const found = validate(customer, data.get('consent') === 'on');
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.current.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    customer.phone = normalizePhone(customer.phone) ?? customer.phone;
    setSending(true);
    setProblem('');
    try {
      const { next } = await checkout.submit(buildOrder(customer, $lines.get()));
      window.location.assign(next);
    } catch {
      setSending(false);
      setProblem(
        'No pudimos preparar el pedido. Tus datos siguen aquí: intenta enviarlo de nuevo.',
      );
    }
  }

  const total = formatTotal(lines);

  const field = (
    name: keyof Customer,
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
        {field('city', 'Ciudad', { autocomplete: 'address-level2', maxLength: 80 })}
        {field('address', 'Dirección', { autocomplete: 'street-address', maxLength: 200 })}
        <div class="campo">
          <label for="notes">
            Notas <span>(opcional)</span>
          </label>
          <textarea id="notes" name="notes" rows={3} maxLength={400} />
        </div>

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

        <button class="boton" type="submit" disabled={sending || !checkout.available}>
          {checkout.available
            ? sending
              ? 'Preparando el pedido…'
              : checkout.action
            : 'Pedidos próximamente'}
        </button>
        <p class="ayuda">
          Se abre WhatsApp con el pedido escrito. Ahí confirmamos el envío y la forma de pago.
        </p>
        <p class="error" role="alert">
          {problem}
        </p>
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
              <div class="cantidad" role="group" aria-label={`Cantidad de ${product.name}`}>
                <button
                  type="button"
                  aria-label={`Quitar uno de ${product.name}`}
                  onClick={() => setQuantity(product.sku, quantity - 1)}
                >
                  −
                </button>
                <output>{quantity}</output>
                <button
                  type="button"
                  aria-label={`Agregar uno de ${product.name}`}
                  disabled={quantity >= MAX_QUANTITY}
                  onClick={() => setQuantity(product.sku, quantity + 1)}
                >
                  +
                </button>
              </div>
            </li>
          ))}
        </ul>
        <p class="total">
          <span>{total.label}</span>
          <output class="precio" data-total aria-live="polite">
            {total.value}
          </output>
        </p>
        <PendingPrice lines={lines} />
        <p>{shipping}</p>
      </section>
    </div>
  );
}
