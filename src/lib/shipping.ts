import { CITIES, ZONES, type Zone } from '@/data/shipping';
import { formatCOP } from './money';

const { bogota, principal } = ZONES;
const price = (value: number | null) => (value === null ? 'por cotizar' : formatCOP(value));

/** Para el carrito, la ficha de producto y el pedido antes de elegir ciudad. */
export const shippingSummary = `Envío a todo Colombia: Bogotá ${price(bogota.price)} y ciudades principales ${price(principal.price)}. A otros municipios te lo cotizamos por WhatsApp.`;

/**
 * Cuánto tarda, para mostrar en la página: «1 a 2 días hábiles» sin cortar entre los números,
 * que en texto justificado se lee mal. El mensaje de WhatsApp usa el texto tal cual.
 */
export const arrival = (zone: Zone): string =>
  (ZONES[zone].days ?? '').replace(/(\d) a (\d)/g, '$1\u00a0a\u00a0$2');

/** Las ciudades principales, para los textos de envíos y preguntas. */
export const mainCities = CITIES.filter((c) => c.zone === 'principal').map((c) => c.name);

const cityList = `${mainCities.slice(0, -1).join(', ')} y ${mainCities.at(-1) ?? ''}`;

/** Tarifas y tiempos en frases completas, para las preguntas y la página de envíos. */
export const shippingRates = `A Bogotá cuesta ${price(bogota.price)} y llega en ${arrival('bogota')}. A ${cityList} cuesta ${price(principal.price)} y llega en ${arrival('principal')}. A otros municipios te lo cotizamos por WhatsApp.`;

/** Lo que cuesta y tarda el envío a una ciudad, para el mensaje del pedido. */
export function shippingTo(zone: Zone, city: string): { price: number | null; text: string } {
  const { price: cost, days } = ZONES[zone];
  if (cost === null) return { price: null, text: `Envío a ${city}: te lo cotizamos por WhatsApp.` };
  return { price: cost, text: `Envío a ${city}: ${formatCOP(cost)}. Llega en ${days}.` };
}

/** La ayuda bajo el selector de ciudad. `null`: aún no se elige. */
export function shippingHint(zone: Zone | null): string {
  if (zone === null)
    return `El envío cuesta ${price(bogota.price)} en Bogotá y ${price(principal.price)} en ciudades principales.`;
  const cost = ZONES[zone].price;
  return cost === null
    ? 'Te cotizamos el envío por WhatsApp.'
    : `Envío: ${formatCOP(cost)}. Llega en ${arrival(zone)}.`;
}
