import { gsap } from 'gsap';
import { refreshTone } from './tone';

/**
 * En casa → Contigo. La bolsa de la foto se suelta, un círculo mostaza cubre la
 * cocina, la grande se vuelve mini y termina en la mano que la saca del bolso.
 */
export function casaMotion(section: HTMLElement): void {
  const find = (selector: string) => section.querySelector<HTMLElement>(selector);
  const bag = find('[data-viajera]');
  const mini = find('[data-mini]');
  const circle = find('[data-circulo]');
  const from = find('[data-marca="casa"]');
  const to = find('[data-marca="contigo"]');
  const photo = find('[data-bolso]');
  const textHome = find('[data-letra="casa"]');
  const textAway = find('[data-letra="contigo"]');
  const bowl = find('[data-bowl]');
  const stage = find('[data-fijo]');
  const big = bag?.firstElementChild;
  if (!bag || !mini || !big || !circle || !from || !to) return;
  if (!photo || !textHome || !textAway || !bowl || !stage) return;

  section.classList.add('armada');
  // Un solo tono para toda la escena: lo cambia la línea de tiempo.
  section
    .querySelectorAll<HTMLElement>('[data-tono]')
    .forEach((el) => el.removeAttribute('data-tono'));
  section.dataset.tono = 'oscuro';

  const moving = [bag, mini, big, circle, photo, textHome, textAway, bowl];
  let timeline: gsap.core.Timeline | null = null;

  const build = () => {
    timeline?.scrollTrigger?.kill();
    timeline?.kill();
    gsap.set(moving, { clearProps: 'all' });
    gsap.set(bag, { transformOrigin: '50% 50%' });

    const area = stage.getBoundingClientRect();
    // Posición, tamaño y giro de la bolsa dentro de cada foto.
    const place = (mark: HTMLElement) => {
      const box = mark.getBoundingClientRect();
      const scale = mark.offsetHeight / bag.offsetHeight;
      return {
        x: box.left + box.width / 2 - area.left - bag.offsetWidth / 2,
        y: box.top + box.height / 2 - area.top - bag.offsetHeight / 2,
        scaleX: scale,
        scaleY: scale,
        rotation: Number(mark.dataset.giro ?? 0),
      };
    };
    const start = place(from);
    const end = place(to);
    const cx = start.x + bag.offsetWidth / 2;
    const cy = start.y + bag.offsetHeight / 2;
    const size = circle.offsetWidth;
    const reach = Math.hypot(Math.max(cx, area.width - cx), Math.max(cy, area.height - cy));

    gsap.set(bag, { ...start, autoAlpha: 0 });
    gsap.set(circle, { x: cx - size / 2, y: cy - size / 2, scale: 0 });
    gsap.set([mini, photo, textAway], { autoAlpha: 0 });

    timeline = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.35,
        onUpdate: ({ progress }) => {
          const tone = progress > 0.42 ? 'claro' : 'oscuro';
          if (section.dataset.tono === tone) return;
          section.dataset.tono = tone;
          refreshTone();
        },
      },
    });

    // Lo que mide el círculo cuando ya asoma por detrás de toda la bolsa.
    const halo = (Math.hypot(from.offsetWidth, from.offsetHeight) * 1.12) / size;

    timeline
      .to(bag, { autoAlpha: 1, duration: 0.03 }, 0.04)
      .to(
        bag,
        {
          scaleX: start.scaleX * 1.06,
          scaleY: start.scaleY * 1.06,
          rotation: -4,
          duration: 0.14,
          ease: 'power2.out',
        },
        0.07,
      )
      .to(circle, { scale: halo, duration: 0.15, ease: 'power2.out' }, 0.07)
      .to(circle, { scale: (reach * 2.04) / size, duration: 0.28, ease: 'power2.in' }, 0.22)
      .to(bowl, { yPercent: -60, duration: 0.4, ease: 'power1.in' }, 0.08)
      .to(textHome, { xPercent: -14, autoAlpha: 0, duration: 0.14 }, 0.24)
      // La grande baja hasta la escala real de la mini y, en el cruce, se cambia por ella.
      .to(
        bag,
        {
          scaleX: start.scaleX * 0.56,
          scaleY: start.scaleY * 0.56,
          rotation: -10,
          duration: 0.26,
          ease: 'power2.inOut',
        },
        0.21,
      )
      .to(mini, { autoAlpha: 1, duration: 0.025 }, 0.4)
      .to(big, { autoAlpha: 0, duration: 0.02 }, 0.415)
      .to(bag, { ...end, duration: 0.26, ease: 'power2.inOut' }, 0.46)
      .fromTo(
        textAway,
        { yPercent: 10, autoAlpha: 0 },
        { yPercent: 0, autoAlpha: 1, duration: 0.14, ease: 'power2.out', immediateRender: false },
        0.54,
      )
      // La foto aparece cuando la mini ya está en su sitio: la mano llega a sacarla.
      .to(photo, { autoAlpha: 1, duration: 0.12 }, 0.71)
      .set(bag, { autoAlpha: 0 }, 0.84)
      .to({}, { duration: 0.16 }, 0.84);
  };

  build();
  // Las piezas que cambian de escala se quedan en su propia capa mientras la escena está cerca:
  // así el círculo no se vuelve a dibujar en cada cuadro.
  new IntersectionObserver(
    ([entry]) => section.classList.toggle('cerca', entry?.isIntersecting ?? false),
    { rootMargin: '60% 0px' },
  ).observe(section);

  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    build();
  });
}
