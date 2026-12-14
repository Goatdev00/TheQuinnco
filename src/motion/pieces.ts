/**
 * Cereal dibujado: racimos de quinoa y el anillo que suelta el germen al abrirse.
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
  if (random() < 0.45) {
    const a = random() * Math.PI * 2;
    ctx.lineCap = 'round';
    ctx.lineWidth = r * 0.09;
    ctx.strokeStyle = '#b07842';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.35, r * 0.2, a, a + 4.4);
    ctx.stroke();
  }
  return canvas;
}

export function ring(r: number, density = 2): HTMLCanvasElement {
  const [canvas, ctx] = sheet(r * SPRITE_HALF, density);
  ctx.lineCap = 'round';
  for (const [width, color, drop] of [
    [0.26, '#6e3f22', 0.05],
    [0.2, '#a86c38', 0],
  ] as const) {
    ctx.lineWidth = r * width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, r * drop, r * 0.7, 0.35, 5.6);
    ctx.quadraticCurveTo(r * 0.7, -r * 0.2, r * 1.02, -r * 0.42 + r * drop);
    ctx.stroke();
  }
  ctx.lineWidth = r * 0.05;
  ctx.strokeStyle = '#ddae77';
  ctx.beginPath();
  ctx.arc(0, -r * 0.02, r * 0.73, 3.5, 5);
  ctx.stroke();
  return canvas;
}
