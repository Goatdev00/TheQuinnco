import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { toLines } from './split';

/**
 * Los titulares suben por renglones, una vez. Cada uno se parte justo antes de entrar,
 * para no medir todos de golpe al cargar, y al terminar vuelve a ser texto corrido.
 */
export function revealTitles(): void {
  const ready = new Map<Element, gsap.core.Tween>();
  const width = window.innerWidth;

  const prepare = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        prepare.unobserve(target);
        // Con otro ancho los renglones cambian: lo que falta se queda quieto.
        if (window.innerWidth !== width) continue;
        const split = toLines(target as HTMLElement);
        if (!split) continue;
        const finish = () => {
          ready.delete(target);
          play.unobserve(target);
          split.restore();
        };
        ready.set(
          target,
          gsap.fromTo(
            split.pieces,
            { yPercent: 125 },
            {
              yPercent: 0,
              duration: 0.9,
              ease: 'power4.out',
              stagger: 0.09,
              paused: true,
              onComplete: finish,
            },
          ),
        );
        play.observe(target);
      }
    },
    { rootMargin: '0px 0px 40% 0px' },
  );
  const play = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries)
        if (isIntersecting) ready.get(target)?.play();
    },
    { rootMargin: '0px 0px -12% 0px' },
  );

  window.addEventListener('resize', () => {
    if (window.innerWidth !== width) [...ready.values()].forEach((tween) => tween.progress(1));
  });
  document.querySelectorAll<HTMLElement>('[data-titular]').forEach((title) => {
    // Lo que ya se ve al cargar no se esconde para volver a mostrarlo.
    if (title.getBoundingClientRect().top >= window.innerHeight * 0.9) prepare.observe(title);
  });
}

/** El botón principal se acerca al puntero. Solo con mouse o trackpad. */
export function magneticButtons(): void {
  gsap.matchMedia().add('(hover: hover) and (pointer: fine)', () => {
    const undo = Array.from(document.querySelectorAll<HTMLElement>('[data-iman]'), (button) => {
      const x = gsap.quickTo(button, 'x', { duration: 0.5, ease: 'power3.out' });
      const y = gsap.quickTo(button, 'y', { duration: 0.5, ease: 'power3.out' });
      const move = (event: PointerEvent) => {
        const box = button.getBoundingClientRect();
        x((event.clientX - box.left - box.width / 2) * 0.22);
        y((event.clientY - box.top - box.height / 2) * 0.34);
      };
      const leave = () => {
        x(0);
        y(0);
      };
      button.addEventListener('pointermove', move);
      button.addEventListener('pointerleave', leave);
      return () => {
        button.removeEventListener('pointermove', move);
        button.removeEventListener('pointerleave', leave);
      };
    });
    return () => undo.forEach((off) => off());
  });
}

export function parallax(): void {
  document.querySelectorAll<HTMLElement>('[data-paralaje]').forEach((box) => {
    const image = box.querySelector('img');
    if (!image) return;
    gsap.fromTo(
      image,
      { yPercent: 0 },
      {
        yPercent: -10.7,
        ease: 'none',
        scrollTrigger: { trigger: box, start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  });
  const rail = document.querySelector<HTMLElement>('[data-carril-lista]');
  if (!rail) return;
  gsap.fromTo(
    rail,
    { x: () => window.innerWidth * 0.12 },
    {
      x: 0,
      ease: 'none',
      scrollTrigger: { trigger: rail, start: 'top bottom', end: 'center center', scrub: 0.4 },
    },
  );
}

/** La marquesina toma velocidad con el scroll y se puede pausar. */
export function marquee(): void {
  const root = document.querySelector<HTMLElement>('[data-marquesina]');
  const strip = root?.querySelector<HTMLElement>('[data-tira]');
  const toggle = root?.querySelector<HTMLButtonElement>('[data-pausa]');
  if (!root || !strip || !toggle) return;
  const set = gsap.quickSetter(strip, 'x', 'px') as (value: number) => void;
  const period = () => {
    const [a, b] = Array.from(strip.children, (el) => (el as HTMLElement).offsetWidth);
    return (a ?? 0) + (b ?? 1);
  };
  let loop = period();
  let offset = 0;
  let boost = 0;
  let paused = false;
  const trigger = ScrollTrigger.create({
    trigger: root,
    start: 'top bottom',
    end: 'bottom top',
    onToggle: () => (loop = period()),
    onUpdate: (self) => (boost = self.getVelocity() / 260),
  });
  gsap.ticker.add((_time, delta) => {
    if (!trigger.isActive || paused) return;
    boost *= 0.94;
    offset -= (1.1 + boost) * (delta / 16.7);
    offset = ((offset % loop) - loop) % loop;
    set(offset);
  });
  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.toggleAttribute('data-quieta', paused);
    toggle.setAttribute('aria-label', `${paused ? 'Reanudar' : 'Pausar'} la frase en movimiento`);
  });
}

/** La bolsa vuela al carrito y el contador pierde un mordisco. */
export function flyToCart(image: string, source: Element): void {
  const target = document.querySelector<HTMLElement>('[data-anillo]');
  if (!target) return;
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const size = Math.min(150, Math.max(90, from.height));
  const bag = new Image();
  bag.src = image;
  bag.alt = '';
  bag.style.cssText = `position:fixed;left:0;top:0;width:${size}px;height:${size}px;object-fit:contain;z-index:60;pointer-events:none`;
  document.body.append(bag);
  const x = from.left + from.width / 2 - size / 2;
  const y = from.top + from.height / 2 - size / 2;
  gsap
    .timeline({
      onComplete: () => {
        bag.remove();
        target.classList.remove('muerde');
        void target.offsetWidth;
        target.classList.add('muerde');
      },
    })
    .set(bag, { x, y, rotation: -6 })
    .to(bag, { scale: 1.12, duration: 0.16, ease: 'power2.out' })
    .to(bag, { x: to.left + to.width / 2 - size / 2, duration: 0.54, ease: 'power1.in' }, 0.12)
    .to(bag, { y: to.top + to.height / 2 - size / 2, duration: 0.54, ease: 'power3.inOut' }, 0.12)
    .to(bag, { scale: 0.12, rotation: 140, duration: 0.5, ease: 'power2.in' }, 0.16);
}
