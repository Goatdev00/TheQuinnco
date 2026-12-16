/**
 * Cereal dibujado: racimos de quinoa y granos sueltos, sin anillos.
 * Los colores están medidos sobre la foto macro. Cada pieza se dibuja una sola
 * vez en su propio canvas y después solo se copia.
 */
const BROWNS = ['#8a6250', '#7a5040', '#6b4535', '#5a382b', '#946c58'];
const SHADOW = '#33190f';

export type Random = () => number;

/** Secuencia repetible, para que la composición sea siempre la misma. */
export function seeded(seed: number): Random {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

const pick = <T>(list: readonly T[], random: Random): T =>
  list[Math.floor(random() * list.length)] as T;

function sheet(half: number, density: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.ceil(half * 2 * density);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Sin canvas 2D');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(density, density);
  return [canvas, ctx];
}

/** Margen del sprite respecto al radio físico. */
export const SPRITE_HALF = 1.36;

export function cluster(r: number, random: Random, density = 2): HTMLCanvasElement {
  const [canvas, ctx] = sheet(r * SPRITE_HALF, density);
  const count = 3 + Math.floor(random() * 3);
  const lobes = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + random();
    return { x: Math.cos(a) * r * 0.42, y: Math.sin(a) * r * 0.34, r: r * (0.42 + random() * 0.2) };
  });
  const grains = Array.from({ length: 70 }, () => {
    const lobe = pick(lobes, random);
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * lobe.r;
    return {
      x: lobe.x + Math.cos(a) * d,
      y: lobe.y + Math.sin(a) * d * 0.9,
      r: r * (0.15 + random() * 0.09),
      z: random() * r * 0.25,
    };
  }).sort((a, b) => a.y + a.z - (b.y + b.z));

  for (const g of grains) {
    const color = pick(BROWNS, random);
    ctx.beginPath();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const q = g.r * (0.84 + random() * 0.3);
      ctx.lineTo(g.x + Math.cos(a) * q, g.y + Math.sin(a) * q);
    }
    ctx.closePath();
    const light = ctx.createLinearGradient(g.x - g.r / 2, g.y - g.r, g.x + g.r / 2, g.y + g.r);
    light.addColorStop(0, color);
    light.addColorStop(0.55, color);
    light.addColorStop(1, SHADOW);
    ctx.fillStyle = light;
    ctx.fill();
    for (let k = 0; k < 6; k++) {
      const a = random() * Math.PI * 2;
      const d = random() * g.r * 0.8;
      ctx.fillStyle = random() < 0.55 ? '#c9a18c66' : '#1c0d0966';
      ctx.fillRect(g.x + Math.cos(a) * d, g.y + Math.sin(a) * d, r * 0.035, r * 0.035);
    }
  }
  return canvas;
}

/** Un grano de quinoa inflado, suelto: ovalado, con luz arriba y sombra abajo. */
export function grain(r: number, random: Random, density = 2): HTMLCanvasElement {
  const [canvas, ctx] = sheet(r * SPRITE_HALF, density);
  const color = pick(BROWNS, random);
  const flat = 0.78 + random() * 0.17;
  ctx.rotate(random() * Math.PI);
  ctx.beginPath();
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    const q = r * (0.9 + random() * 0.16);
    ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q * flat);
  }
  ctx.closePath();
  const light = ctx.createLinearGradient(-r / 2, -r, r / 2, r);
  light.addColorStop(0, color);
  light.addColorStop(0.5, color);
  light.addColorStop(1, SHADOW);
  ctx.fillStyle = light;
  ctx.fill();
  // Brillo suave y algunas pecas, como en los granos de los racimos.
  ctx.fillStyle = '#c9a18c55';
  ctx.beginPath();
  ctx.ellipse(-r * 0.25, -r * 0.3 * flat, r * 0.38, r * 0.22 * flat, -0.4, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 5; k++) {
    const a = random() * Math.PI * 2;
    const d = random() * r * 0.7;
    ctx.fillStyle = random() < 0.5 ? '#c9a18c66' : '#1c0d0966';
    ctx.fillRect(Math.cos(a) * d, Math.sin(a) * d * flat, r * 0.12, r * 0.12);
  }
  return canvas;
}
