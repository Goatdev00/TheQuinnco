import { gsap } from 'gsap';
import type { Crunch, Ledge } from './crunch';
import { toLetters } from './split';

/** Borde superior de cada bolsa, en fracciones de su imagen. */
const LEDGES = {
  familiar: [0.52, 0, 0.99, 0.25],
  mini: [0, 0.07, 0.6, 0],
} as const;

/**
 * Qué parte de lo que cae justo encima se suelta sobre cada bolsa. Encima cae más de lo que
 * cabe y lo demás rueda al piso: con un tercio, la bolsa pequeña queda con la mitad.
 */
const KEEP: Partial<Record<keyof typeof LEDGES, number>> = { mini: 0.35 };

function findLedges(stage: HTMLElement): Ledge[] {
  return Object.entries(LEDGES).flatMap(([name, [x1, y1, x2, y2]]) => {
    const image = stage.querySelector<HTMLElement>(`[data-mano="${name}"] img`);
    const hand = stage.querySelector<HTMLElement>(`[data-mano="${name}"]`);
    if (!image || !hand) return [];
    // Medidas de reposo: si la mano ya se está yendo, no cuenta su transformación.
    const left = hand.offsetLeft;
    const top = hand.offsetTop;
    const { offsetWidth: w, offsetHeight: h } = image;
    return [
      {
        x1: left + x1 * w,
        y1: top + y1 * h,
        x2: left + x2 * w,
        y2: top + y2 * h,
        keep: KEEP[name as keyof typeof LEDGES],
      },
    ];
  });
}

/**
 * Carga la física cuando la portada ya se pintó, y la rehace si cambia el tamaño del
 * escenario, salvo mientras el carrito esconde la barra de scroll.
 */
export async function mountCereal(
  hero: HTMLElement,
  still: boolean,
  onBuild?: (crunch: Crunch) => void,
): Promise<void> {
  const stage = hero.querySelector<HTMLElement>('[data-escena]');
  const canvas = hero.querySelector<HTMLCanvasElement>('[data-cereal]');
  if (!stage || !canvas) return;
  const { Crunch: Engine } = await import('./crunch');
  await Promise.all(
    Array.from(stage.querySelectorAll('img'), (img) => img.decode().catch(() => undefined)),
  );

  let crunch: Crunch | null = null;
  const size = () => `${stage.clientWidth}×${stage.clientHeight}`;
  let built = '';
  const build = () => {
    crunch?.destroy();
    const buy = stage.querySelector<HTMLElement>('[data-compra]');
    const room = buy ? stage.clientHeight - buy.offsetTop - buy.offsetHeight : 0;
    crunch = new Engine({ canvas, stage, ledges: findLedges(stage), room, still });
    built = size();
    onBuild?.(crunch);
  };
  build();

  // Se rehace cuando el escenario cambia de tamaño con la ventana. En táctil, su alto no cambia
  // con las barras del navegador (ver --svh en global.css). En computador, al abrir el carrito
  // se va la barra de scroll y el escenario se ensancha: mientras tanto no se rehace, porque
  // haría caer el cereal otra vez, y al cerrarlo vuelve al tamaño con que se armó. Si al
  // cerrarlo queda de otro tamaño, porque la ventana cambió o porque se armó sin la barra, se
  // rehace entonces.
  const open = () => document.documentElement.classList.contains('lenis-stopped');
  let timer = 0;
  const check = () => {
    clearTimeout(timer);
    if (open() || size() === built) return;
    timer = window.setTimeout(() => {
      if (!open()) build();
    }, 200);
  };
  new ResizeObserver(check).observe(stage);
  // Donde la barra de scroll no ocupa espacio, como en un Mac con trackpad, cerrar el carrito
  // no cambia el escenario y no avisa lo anterior: se revisa también cuando Lenis vuelve a andar.
  let stopped = open();
  new MutationObserver(() => {
    if (stopped && !open()) check();
    stopped = open();
  }).observe(document.documentElement, { attributeFilter: ['class'] });
  new IntersectionObserver(([entry]) => crunch?.setVisible(entry?.isIntersecting ?? true)).observe(
    stage,
  );
}

/**
 * «aburrido?» se agacha y se estira letra por letra, una sola vez. Todo pasa por debajo
 * de su propia altura, así que nunca toca el renglón de arriba. Al final el texto queda entero.
 */
function hop(hero: HTMLElement): void {
  const word = hero.querySelector<HTMLElement>('[data-remate]');
  if (!word) return;
  const split = toLetters(word);
  gsap
    .timeline({ delay: 0.35, defaults: { stagger: 0.055 }, onComplete: split.restore })
    .to(
      split.pieces,
      { scaleY: 0.62, transformOrigin: '50% 84%', duration: 0.16, ease: 'power2.out' },
      0,
    )
    .to(split.pieces, { scaleY: 1, duration: 0.5, ease: 'bounce.out' }, 0.16);
}

/**
 * Salida con el scroll: cada mano se lleva su bolsa por donde entró y el cereal
 * se va detrás. Todo depende del avance, así que al devolver el scroll vuelve.
 */
export function heroMotion(hero: HTMLElement): void {
  const stage = hero.querySelector<HTMLElement>('[data-escena]');
  if (!stage) return;
  if (window.scrollY < window.innerHeight * 0.2) hop(hero);

  let crunch: Crunch | null = null;
  let speed = 0;
  const state = { exit: 0 };
  const push = () => crunch?.setExit(state.exit, speed);

  const wide = '(width >= 40rem) and (orientation: landscape)';
  gsap.matchMedia().add({ wide, narrow: `not all and ${wide}` }, (context) => {
    const isWide = Boolean(context.conditions?.wide);
    const height = () => stage.clientHeight;
    const timeline = gsap.timeline({
      defaults: { ease: 'power1.in' },
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.35,
        invalidateOnRefresh: true,
        onUpdate: (self) => (speed = self.getVelocity()),
      },
    });
    timeline
      .to(
        '[data-mano="familiar"]',
        { xPercent: -118, yPercent: 16, rotation: -21, duration: 0.82 },
        0,
      )
      .to(
        '[data-mano="mini"]',
        { xPercent: 124, yPercent: -20, rotation: 24, duration: 0.82 },
        0.06,
      )
      .to(state, { exit: 1, duration: 0.94, ease: 'none', onUpdate: push }, 0);

    if (isWide) {
      timeline.to(
        '[data-titulo]',
        {
          scale: 1.14,
          y: () => height() * 0.03,
          transformOrigin: '50% 0%',
          duration: 0.9,
          ease: 'power1.inOut',
        },
        0.1,
      );
      const buy = stage.querySelector<HTMLElement>('[data-compra]');
      if (buy) {
        // En un teléfono acostado no hay tanto espacio: el botón no se sale por abajo.
        const free = () => height() - buy.offsetTop - buy.offsetHeight - 20;
        timeline.to(
          buy,
          {
            y: () => Math.max(0, Math.min(height() * 0.105, free())),
            duration: 0.9,
            ease: 'power1.inOut',
          },
          0.1,
        );
      }
    } else {
      // Al quedar el espacio libre, el titular y el botón se juntan en el centro.
      const title = stage.querySelector<HTMLElement>('[data-titulo]');
      const buy = stage.querySelector<HTMLElement>('[data-compra]');
      if (title && buy) {
        const gap = 36;
        const top = () =>
          Math.max(88, (height() - title.offsetHeight - buy.offsetHeight - gap) / 2);
        timeline
          .to(title, { y: () => top() - title.offsetTop, duration: 0.8, ease: 'power1.inOut' }, 0.2)
          .to(
            buy,
            {
              y: () => top() + title.offsetHeight + gap - buy.offsetTop,
              duration: 0.8,
              ease: 'power1.inOut',
            },
            0.2,
          );
      }
    }
    timeline.to({}, { duration: 0.06 });
  });

  void mountCereal(hero, false, (built) => {
    crunch = built;
    push();
  });
}
