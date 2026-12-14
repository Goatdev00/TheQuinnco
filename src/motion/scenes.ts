/** Todo lo que usa GSAP. Llega después del primer pintado. */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { $cartOpen } from '@/lib/cart';
import { casaMotion } from './casa';
import { heroMotion } from './hero';
import { magneticButtons, marquee, parallax, revealTitles } from './micro';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

/** Lenis solo con mouse o trackpad: en táctil manda el scroll del teléfono. */
async function smoothScroll(): Promise<void> {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const { default: Lenis } = await import('lenis');
  const lenis = new Lenis({ lerp: 0.12, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  // Si un cuadro se demora, el scroll sigue desde donde iba en vez de recuperar
  // de un brinco todo el tiempo perdido.
  let clock = 0;
  gsap.ticker.add((_time, delta) => {
    clock += Math.min(delta, 34);
    lenis.raf(clock);
  });
  $cartOpen.subscribe((open) => (open ? lenis.stop() : lenis.start()));
}

export async function play(): Promise<void> {
  const hero = document.querySelector<HTMLElement>('[data-hero]');
  const casa = document.querySelector<HTMLElement>('[data-casa-contigo]');
  if (hero) heroMotion(hero);
  if (casa) casaMotion(casa);
  await document.fonts.ready;
  revealTitles();
  magneticButtons();
  parallax();
  marquee();
  void smoothScroll();
  ScrollTrigger.refresh();
}

export { flyToCart } from './micro';
