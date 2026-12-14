import { loops, readyPhotos, voices } from './media';
import { shop } from './shop';
import { watchTone } from './tone';

const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let fly: ((image: string, source: Element) => void) | null = null;

shop(() => fly);
watchTone();
loops(still);
voices();

/** Después del primer pintado, cuando el navegador tenga un respiro. */
const later = (run: () => void) => {
  const idle = () =>
    'requestIdleCallback' in window
      ? window.requestIdleCallback(run, { timeout: 600 })
      : setTimeout(run, 80);
  requestAnimationFrame(() => requestAnimationFrame(idle));
};

/** Ejecuta cuando el elemento está a una pantalla de distancia. */
const near = (element: Element, run: () => void) => {
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      run();
    },
    { rootMargin: '100% 0px' },
  );
  observer.observe(element);
};

later(() => {
  readyPhotos();
  if (still) {
    const hero = document.querySelector<HTMLElement>('[data-hero]');
    if (hero) void import('./hero').then(({ mountCereal }) => mountCereal(hero, true));
    return;
  }
  void import('./scenes').then(({ play, flyToCart }) => {
    fly = flyToCart;
    return play();
  });
});

const scoop = document.querySelector<HTMLElement>('[data-scoop]');
if (scoop)
  near(scoop, () => void import('./scoop').then(({ scoopScene }) => scoopScene(scoop, still)));
