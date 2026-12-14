/**
 * Descarga y decodifica cada foto antes de que llegue a la pantalla, de a una.
 * Sin esto, las grandes se decodifican justo al entrar y el scroll se traba un instante.
 */
export function readyPhotos(): void {
  let queue: Promise<unknown> = Promise.resolve();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        const image = target as HTMLImageElement;
        image.loading = 'eager';
        queue = queue.then(() => image.decode().catch(() => undefined));
      }
    },
    { rootMargin: '150% 0px' },
  );
  document
    .querySelectorAll<HTMLImageElement>('img[loading="lazy"]')
    .forEach((image) => observer.observe(image));
}

/** Arrancar un video cuesta varios cuadros: se hace cuando el scroll descansa. */
let lastScroll = 0;
const whenCalm = (run: () => void) => {
  if (performance.now() - lastScroll > 160) run();
  else setTimeout(() => whenCalm(run), 100);
};

/** Loops sin audio: se cargan cerca de la pantalla y se pausan al salir o con el botón. */
export function loops(still: boolean): void {
  window.addEventListener('scroll', () => (lastScroll = performance.now()), { passive: true });
  document.querySelectorAll<HTMLElement>('[data-loop]').forEach((box) => {
    const video = box.querySelector('video');
    const toggle = box.querySelector<HTMLButtonElement>('[data-pausa]');
    const source = box.dataset.loop;
    if (!video || !toggle || !source) return;
    // Con movimiento reducido solo arranca si la persona lo pide.
    let wanted = !still;
    let near = false;
    const sync = () => {
      toggle.hidden = false;
      toggle.textContent = wanted ? 'Pausar' : 'Reproducir';
      if (!near || !wanted) {
        video.pause();
        return;
      }
      whenCalm(() => {
        if (!near || !wanted) return;
        if (!video.src) video.src = source;
        video.play().then(
          () => box.classList.add('activo'),
          () => undefined,
        );
      });
    };
    new IntersectionObserver(
      ([entry]) => {
        near = entry?.isIntersecting ?? false;
        sync();
      },
      { rootMargin: '200px 0px' },
    ).observe(box);
    toggle.addEventListener('click', () => {
      wanted = !wanted;
      sync();
    });
  });
}

/** Videos con voz: nada se descarga hasta que alguien toca el botón. */
export function voices(): void {
  document.querySelectorAll<HTMLElement>('[data-voz]').forEach((box) => {
    const button = box.querySelector('button');
    button?.addEventListener('click', () => {
      const video = document.createElement('video');
      video.src = box.dataset.voz ?? '';
      video.controls = true;
      video.playsInline = true;
      video.autoplay = true;
      box.append(video);
      button.remove();
      video.focus();
    });
  });
}
