import { gsap } from 'gsap';
import { cluster, seeded, SPRITE_HALF } from './pieces';

/** Qué tan abajo queda el cereal dentro del bowl en cada nivel. */
const LEVELS = [
  { yPercent: 46, scale: 0.8 },
  { yPercent: 19, scale: 0.92 },
  { yPercent: 0, scale: 1 },
] as const;

const COPY = [
  { count: 'El bowl está vacío.', action: 'Servir un scoop' },
  { count: '1 scoop. Falta uno.', action: 'Servir otro scoop' },
  { count: '2 scoops: 30\u00a0g, una porción.', action: 'Vaciar y repetir' },
] as const;

export function scoopScene(section: HTMLElement, still: boolean): void {
  const button = section.querySelector<HTMLButtonElement>('[data-servir-boton]');
  const note = section.querySelector<HTMLElement>('[data-cuenta]');
  const heap = section.querySelector<HTMLElement>('[data-monton]');
  const tool = section.querySelector<HTMLElement>('[data-servir]');
  const rain = section.querySelector<HTMLElement>('[data-lluvia]');
  if (!button || !note || !heap || !tool || !rain) return;

  const random = seeded(23);
  let level = 0;
  let busy = false;

  const say = () => {
    const copy = COPY[level];
    if (!copy) return;
    note.textContent = copy.count;
    button.textContent = copy.action;
    section.dataset.nivel = String(level);
  };
  gsap.set(heap, { ...LEVELS[0], transformOrigin: '50% 60%' });
  say();
  section.dataset.listo = '';

  const pour = () => {
    const width = rain.clientWidth;
    const drops = Array.from({ length: 22 }, () => {
      const r = width * (0.02 + random() * 0.016);
      const drop = cluster(r, random);
      const size = r * SPRITE_HALF * 2;
      drop.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;visibility:hidden`;
      return drop;
    });
    rain.replaceChildren(...drops);
    const timeline = gsap.timeline({ onComplete: () => rain.replaceChildren() });
    drops.forEach((drop, i) => {
      const at = 0.2 + i * 0.022;
      const duration = 0.42 + random() * 0.12;
      timeline
        .set(drop, { autoAlpha: 1 }, at)
        .fromTo(
          drop,
          { x: width * (0.4 + random() * 0.12), y: -width * 0.08 },
          {
            x: width * (0.24 + random() * 0.46),
            y: width * (0.2 + random() * 0.08),
            rotation: 300 * (random() - 0.5),
            duration,
            ease: 'power2.in',
          },
          at,
        )
        .set(drop, { autoAlpha: 0 }, at + duration);
    });
    return timeline;
  };

  // Tocar el scoop también sirve. El botón sigue siendo el camino con teclado.
  tool.addEventListener('click', () => button.click());

  button.addEventListener('click', () => {
    if (busy) return;
    level = (level + 1) % LEVELS.length;
    const target = LEVELS[level] ?? LEVELS[0];
    if (still) {
      gsap.set(heap, target);
      say();
      return;
    }
    busy = true;
    const timeline = gsap.timeline({ onComplete: () => (busy = false) });
    if (level === 0) {
      timeline.to(heap, { ...target, duration: 0.5, ease: 'power2.in' }).add(say, 0.1);
      return;
    }
    timeline
      .to(tool, { xPercent: -18, yPercent: -8, rotation: -38, duration: 0.34, ease: 'power2.out' })
      .add(pour(), 0.06)
      .to(heap, { ...target, duration: 0.55, ease: 'back.out(1.4)' }, 0.52)
      .add(say, 0.6)
      .to(
        tool,
        { xPercent: 0, yPercent: 0, rotation: 8, duration: 0.6, ease: 'back.out(1.5)' },
        0.86,
      );
  });
}
