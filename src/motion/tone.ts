/** La cabecera cambia de color según la sección que tiene debajo. */
const under = new Set<HTMLElement>();
const wide = window.matchMedia('(width >= 56rem)');
let header: HTMLElement | null = null;

/** El color de fondo que se ve detrás de la cabecera. */
function surfaceOf(section: HTMLElement | undefined, tone: string): string {
  if (section?.matches('[data-casa-contigo]'))
    return tone === 'oscuro' ? 'var(--canela)' : 'var(--mostaza)';
  for (let el: Element | null | undefined = section; el; el = el.parentElement) {
    const { backgroundColor } = getComputedStyle(el);
    if (backgroundColor !== 'rgba(0, 0, 0, 0)') return backgroundColor;
  }
  return 'var(--mostaza)';
}

export function refreshTone(): void {
  if (!header) return;
  const current = [...under];
  const ribbon = header.dataset.estado === 'cinta';
  const split = wide.matches && !ribbon ? current.find((el) => el.dataset.tonoAncho) : undefined;
  const last = current.filter((el) => el.dataset.tono).at(-1);
  const tone = last?.dataset.tono ?? 'claro';
  header.dataset.tono = split?.dataset.tonoAncho ?? tone;
  if (!ribbon) return;
  header.style.setProperty('--cinta', surfaceOf(last, tone));
}

/** Al bajar se esconde la marca, que taparía el texto. Al subir vuelve, con fondo. */
function watchScroll(): void {
  let last = window.scrollY;
  let queued = false;
  const update = () => {
    queued = false;
    if (!header) return;
    const y = window.scrollY;
    if (Math.abs(y - last) < 6 && y > 8) return;
    const hero = document.querySelector<HTMLElement>('[data-hero]');
    const free = hero ? hero.offsetHeight - window.innerHeight * 0.5 : 24;
    const state = y < free ? '' : y > last ? 'oculta' : 'cinta';
    last = y;
    if (header.dataset.estado === state) return;
    header.dataset.estado = state;
    refreshTone();
  };
  window.addEventListener(
    'scroll',
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    },
    { passive: true },
  );
}

export function watchTone(): void {
  header = document.querySelector('[data-cabecera]');
  if (!header) return;
  const line = 34;
  let observer: IntersectionObserver | null = null;
  const start = () => {
    observer?.disconnect();
    under.clear();
    observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          under.delete(target as HTMLElement);
          if (isIntersecting) under.add(target as HTMLElement);
        }
        refreshTone();
      },
      { rootMargin: `-${line}px 0px -${Math.max(0, window.innerHeight - line - 1)}px 0px` },
    );
    document
      .querySelectorAll('[data-tono]:not([data-cabecera]), [data-tono-ancho], [data-casa-contigo]')
      .forEach((el) => observer?.observe(el));
  };
  start();
  watchScroll();
  window.addEventListener('resize', start);
}
