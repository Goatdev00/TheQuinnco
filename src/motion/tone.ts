/** La cabecera cambia de color según la sección que tiene debajo. */
const under = new Set<HTMLElement>();
const wide = window.matchMedia('(width >= 56rem)');
let header: HTMLElement | null = null;
/** Hasta dónde la marca va suelta, sin nada debajo que tapar. */
let free = 24;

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
  // El color va siempre al día, para que la cinta no llegue con el de otra sección.
  if (wide.matches) header.style.setProperty('--cinta', surfaceOf(last, tone));
}

/**
 * Al bajar se esconde la marca, que taparía el texto, y al subir vuelve con fondo.
 * En el teléfono no vuelve hasta arriba: una cinta que entra y sale con cada cambio
 * de sentido se siente como un salto.
 */
function watchScroll(): void {
  let turn = window.scrollY;
  let down = true;
  let queued = false;
  const update = () => {
    queued = false;
    if (!header) return;
    const y = window.scrollY;
    // Solo cuenta como cambio de sentido si avanza un buen tramo.
    if (down ? y > turn : y < turn) turn = y;
    else if (Math.abs(y - turn) > 40) {
      down = !down;
      turn = y;
    }
    const state = y < free ? '' : down || !wide.matches ? 'oculta' : 'cinta';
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
    const hero = document.querySelector<HTMLElement>('[data-hero]');
    if (hero) free = hero.offsetHeight * 0.71;
    // La primera tanda trae todas las secciones. Hasta entonces valen las anteriores.
    let first = true;
    observer = new IntersectionObserver(
      (entries) => {
        if (first) under.clear();
        first = false;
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
