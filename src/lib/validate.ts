import type { Customer } from './order';

export type Errors = Partial<Record<keyof Customer | 'consent' | 'town', string>>;

/** Celular colombiano: 10 dígitos que empiezan por 3, con o sin +57. */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '');
  return /^3\d{9}$/.test(digits) ? digits : null;
}

/** `chosen`: si se eligió algo en el selector de ciudad. Con «Otro municipio», `city` es lo escrito. */
export function validate(customer: Customer, consent: boolean, chosen = true): Errors {
  const errors: Errors = {};
  if (customer.name.length < 3) errors.name = 'Escribe tu nombre y apellido.';
  if (!normalizePhone(customer.phone))
    errors.phone = 'Ese celular no está completo. Son 10 dígitos y empieza por 3.';
  if (!chosen) errors.city = 'Elige la ciudad de entrega.';
  else if (customer.city.length < 3) errors.town = 'Escribe el municipio de entrega.';
  if (customer.address.length < 6)
    errors.address = 'Escribe la dirección completa, con número y barrio.';
  if (!consent) errors.consent = 'Para preparar el pedido necesitamos tu autorización de datos.';
  return errors;
}
