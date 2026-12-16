/**
 * El cereal del hero, con física real. Cae sobre el que ya está en el piso, rebota en el
 * borde de las bolsas, se apila abajo y responde al puntero. Al hacer scroll se va con las manos:
 * cada mitad sigue a la suya, y si devuelves el scroll, vuelve a su sitio.
 */
import Matter from 'matter-js';
import { cluster, grain, seeded, SPRITE_HALF, type Random } from './pieces';

const { Engine, Bodies, Body, Composite, Constraint, Sleeping } = Matter;

const STEP = 1000 / 60;
const FALL_GRAVITY = 2.3;
const REST_GRAVITY = 1.2;
/** Velocidad máxima por paso. Más rápido, un grano atravesaría el borde de una bolsa. */
const TOP_SPEED = 15;
/** Grosor de los bordes de las bolsas; crece hacia adentro, la cara de arriba no se mueve. */
const LEDGE = 16;
/** Después de un toque, lo que pasa de esta velocidad por paso suelta lo fijo que va a tocar. */
const FAST = 2;
/** Ancho de las franjas en que se reparte lo fijo del piso, para buscar solo en las cercanas. */
const COLUMN = 48;
/** Lo que ocupa una pieza dibujada, girada como sea, en medios lados de su dibujo. */
const BOUND = 1.5;
/** Con más cambios que estos en un cuadro, la capa de lo quieto se rehace entera. */
const MANY = 40;
/** Lo que tarda en aparecer, en ms, el cereal que ya está en el piso al arrancar. */
const SHOW = 400;
/**
 * Lo del piso está más junto de lo que la física deja, para que el montón no pase del botón.
 * Al soltarlo, Matter lo saca de sus vecinos en estos primeros pasos.
 */
const SETTLE = 6;
/** Cuánto queda en cada paso de lo que la pieza todavía no muestra que se movió. */
const GLIDE = 0.8;
/** Después de soltar un arrastre con el dedo, por cuántos ms el navegador no abre su menú. */
const MENU = 600;
/** Lo que una pieza de la capa puede correrse, en px, sin que se note que sigue donde estaba. */
const NUDGE = 0.5;

interface Piece {
  body: Matter.Body;
  sprite: HTMLCanvasElement;
  half: number;
  radius: number;
  /** Grano suelto: se dibuja sin el giro de la física (ver `paint`). */
  loose: boolean;
  /** Ya está dibujada en la capa de lo quieto, y dónde y con qué giro. */
  kept: boolean;
  kx: number;
  ky: number;
  ka: number;
  /** Salió de la capa y se dibuja aparte, encima de ella (ver `rising`). */
  risen: boolean;
  /** Cuánto se achica su forma de choque al soltarse del piso (ver `release`). */
  seat: number;
  /** Cuál de los dibujos de su tipo usa. */
  look: number;
  /**
   * Recién soltada del piso: cuánto falta por mostrar de lo que Matter la sacó de sus vecinos
   * (`ox`, `oy`), dónde estaba antes del paso (`bx`, `by`) y cuántos pasos más se cuentan.
   */
  ox: number;
  oy: number;
  bx: number;
  by: number;
  settle: number;
  /** Números propios de la pieza: cuánto sube, cuánto gira, qué tan cerca pasa. */
  lift: number;
  spin: number;
  near: number;
}

export interface Ledge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface Options {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  /** Bordes superiores de las bolsas, en coordenadas del escenario. */
  ledges: Ledge[];
  /** Alto libre entre el fondo y el botón: con él se calcula cuánto cae. */
  room: number;
  /** Sin animación: el cereal aparece ya apilado. */
  still: boolean;
}

/** Lo quieto ya dibujado, desde la fila `px` del canvas hacia abajo. */
interface Layer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  px: number;
}

/** Zona que cambió, en px de CSS ajustados a píxeles enteros del canvas. */
interface Zone {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const every = () => true;
/** Lo que se mueve y nunca salió de la capa: se dibuja encima de todo. */
const fresh = (piece: Piece) => !piece.kept && !piece.risen;

/**
 * Acomoda piezas sin física, una por una, como quedan al caer: cada una baja hasta tocar lo
 * que ya hay y rueda hacia el lado más bajo mientras la pendiente pase de unos 27°. Devuelve
 * el centro de cada pieza y, por columna de un píxel, la altura de la superficie que queda.
 * `lane` es la fracción del ancho donde cae; `radius`, su tamaño.
 */
function heap(
  width: number,
  floor: number,
  items: readonly { lane: number; radius: number }[],
): { spots: { x: number; y: number }[]; top: Float32Array } {
  // Para cada columna de un píxel, la altura de lo más alto que hay en ella.
  const top = new Float32Array(Math.ceil(width) + 1).fill(floor);
  const span = (x: number, r: number) => [
    Math.max(0, Math.floor(x - r)),
    Math.min(top.length - 1, Math.ceil(x + r)),
  ];
  const restAt = (x: number, r: number): number => {
    let y = floor - r;
    const [from = 0, to = 0] = span(x, r);
    for (let i = from; i <= to; i++) {
      const dx = i - x;
      y = Math.min(y, (top[i] ?? floor) - Math.sqrt(Math.max(0, r * r - dx * dx)));
    }
    return y;
  };
  const spots = items.map(({ lane, radius: r }) => {
    let x = Math.min(width - r, Math.max(r, width * lane));
    let y = restAt(x, r);
    const step = r * 0.8;
    for (let k = 0; k < 10; k++) {
      const left = x - step >= r ? restAt(x - step, r) : -Infinity;
      const right = x + step <= width - r ? restAt(x + step, r) : -Infinity;
      const lower = Math.max(left, right);
      if (lower < y + r * 0.4) break;
      x += left > right ? -step : step;
      y = lower;
    }
    const [from = 0, to = 0] = span(x, r);
    for (let i = from; i <= to; i++) {
      const dx = i - x;
      top[i] = Math.min(top[i] ?? floor, y - Math.sqrt(Math.max(0, r * r - dx * dx)));
    }
    return { x, y };
  });
  return { spots, top };
}

export class Crunch {
  private readonly engine = Engine.create({ enableSleeping: true });
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pieces: Piece[] = [];
  /** Las mismas piezas en el orden de dibujo de lo que se mueve: primero los granos. */
  private order: Piece[] = [];
  private readonly events = new AbortController();
  private readonly density = Math.min(window.devicePixelRatio || 1, 2);
  private readonly born = performance.now();
  private width = 0;
  private height = 0;
  private frame = 0;
  private last = 0;
  private carry = 0;
  private visible = true;
  private exit = 0;
  private gust = 0;
  private drag: Matter.Constraint | null = null;
  /** La pieza que va de la mano del puntero, y qué puntero la lleva. */
  private held: Piece | null = null;
  private grip = -1;
  /**
   * Lo que puede soltar el piso: lo que movió un toque que soltó algo del piso, y lo que se
   * soltó desde entonces. Sale al dormirse. Lo que cae sin que nadie lo toque se apoya en el
   * piso y no lo suelta.
   */
  private readonly stirred = new Set<Piece>();
  /** Lo recién soltado del piso que todavía se está acomodando (ver `step`). */
  private readonly easing = new Set<Piece>();
  private pointer = { x: 0, y: 0, t: 0 };
  /** Cuándo un dedo o un lápiz soltó lo que arrastraba. */
  private dropped = -Infinity;
  /**
   * Dónde va la pieza en el cuadro que se dibuja; se reutiliza para no crear basura. `turn` es
   * solo el giro de la salida, sin el de la física.
   */
  private readonly spot = { x: 0, y: 0, size: 0, angle: 0, turn: 0 };
  /**
   * Lo quieto (fijo en el piso o dormido), ya dibujado. Solo se rehace donde algo entra o sale,
   * así que cada cuadro dibuja aparte nada más lo que se mueve.
   */
  private layer: Layer | null = null;
  /**
   * Lo que está en la capa, de abajo hacia arriba, en el orden en que quedó quieto: lo que se
   * duerme queda encima de lo que ya estaba, como mientras se movía.
   */
  private readonly stack = new Set<Piece>();
  /**
   * Lo que salió de la capa, en el orden en que se dibuja: encima de ella y debajo de lo que se
   * mueve sin haber estado nunca en ella. Lo último que salió va más abajo, porque estaba debajo
   * de todo lo que ya se dibujaba aparte.
   */
  private rising: Piece[] = [];
  /** Lo más alto donde algo puede quedar quieto, en px de CSS: ahí empieza la capa. */
  private rest = 0;
  /** Zonas de la capa que cambiaron en este cuadro. */
  private dirty: Zone[] = [];
  /**
   * Lo que se dibuja antes que la pieza que se revisa, por franjas de `COLUMN` px, a medida que
   * la capa lo recorre en el orden de dibujo; y lo más que se corrió algo de eso que es de la
   * capa.
   */
  private readonly crowd: Piece[][] = [];
  private slack = 0;
  /** Piezas fijas del piso que todavía no están en la física: no las toca nada de lo que cae. */
  private readonly outside = new Set<Matter.Body>();
  /** Los racimos tapados por otros: entran a la física la primera vez que algo se suelta. */
  private buried: Matter.Body[] = [];
  /** Lo del piso, repartido por franjas de `COLUMN` px según dónde quedó. */
  private readonly columns: Piece[][] = [];
  /** El radio de la pieza más grande: hasta ahí hay que buscar a los lados. */
  private biggest = 0;
  /** El centro más alto de lo que está en el piso desde el comienzo. */
  private floorTop = 0;
  /** Si ya se dibujó el primer cuadro. */
  private shown = false;
  /** Los dibujos de las piezas, del tamaño mayor de cada tipo (ver `drawLooks`). */
  private looks: { clusters: HTMLCanvasElement[]; grains: HTMLCanvasElement[]; sizes: number[] } = {
    clusters: [],
    grains: [],
    sizes: [],
  };
  /** Dónde tiene color cada dibujo (ver `shows`), y si se está leyendo uno (ver `prefetch`). */
  private readonly alpha = new Map<HTMLCanvasElement, Uint8ClampedArray>();
  private fetching = false;

  constructor(private readonly options: Options) {
    const ctx = options.canvas.getContext('2d');
    if (!ctx) throw new Error('Sin canvas 2D');
    this.ctx = ctx;
    this.build();
    // Si la GPU se reinicia, el navegador devuelve el canvas en blanco.
    options.canvas.addEventListener('contextrestored', () => this.restore(), {
      signal: this.events.signal,
    });
    if (options.still) this.settle();
    else {
      this.listen();
      this.wake();
    }
  }

  /** De 0 (todo en su sitio) a 1 (nada en pantalla). `velocity` agita la salida. */
  setExit(progress: number, velocity = 0): void {
    if (progress === this.exit) return;
    this.exit = progress;
    this.gust = Math.max(-1, Math.min(1, velocity / 2600));
    this.wake();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    // Sin animación no hay nada que pausar: el apilado sigue, corto y sin mostrarse, aunque la
    // portada salga de la pantalla, y al volver ya está quieto.
    if (this.options.still) return;
    if (visible) this.wake();
    else this.pause();
  }

  destroy(): void {
    this.pause();
    this.events.abort();
    Composite.clear(this.engine.world, false);
    Engine.clear(this.engine);
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.options.canvas.width, this.options.canvas.height);
    this.layer = null;
    this.stack.clear();
    this.rising = [];
    this.held = null;
    this.drag = null;
    delete this.options.stage.dataset.arrastra;
    delete this.options.stage.dataset.apilado;
  }

  /**
   * Rehace todo el dibujo, igual que estaba: la capa se pinta otra vez entera, en el mismo
   * orden. Los dibujos de las piezas también pueden volver en blanco, así que se hacen otra
   * vez, iguales.
   */
  private restore(): void {
    const [cluster = 0, grain = 0] = this.looks.sizes;
    this.drawLooks(cluster, grain);
    for (const piece of this.pieces)
      piece.sprite = (piece.loose ? this.looks.grains : this.looks.clusters)[
        piece.look
      ] as HTMLCanvasElement;
    this.layer = null;
    // Sin animación se dibuja una sola vez, ya apilado. Si todavía se está apilando, ese dibujo
    // llega solo, con los dibujos nuevos: uno ahora mostraría el cereal a medio caer.
    if (this.options.still) {
      if (this.shown) this.draw();
    } else this.wake();
  }

  /**
   * Pocas piezas dibujadas, del tamaño mayor, que se reparten giradas y a escala: dibujar una
   * por pieza congelaba el arranque en equipos lentos. Con la misma secuencia salen iguales.
   */
  private drawLooks(clusterSize: number, grainSize: number): void {
    this.alpha.clear();
    const look = seeded(11);
    this.looks = {
      clusters: Array.from({ length: 16 }, () => cluster(clusterSize, look, this.density)),
      grains: Array.from({ length: 12 }, () => grain(grainSize, look, this.density)),
      sizes: [clusterSize, grainSize],
    };
  }

  private build(): void {
    const { canvas, stage, ledges, still, room } = this.options;
    const { clientWidth: w, clientHeight: h } = stage;
    this.width = w;
    this.height = h;
    canvas.width = Math.round(w * this.density);
    canvas.height = Math.round(h * this.density);

    const small = w < 896;
    const random = seeded(7);
    const wall = { isStatic: true, friction: 0.9 };
    this.engine.gravity.y = still ? REST_GRAVITY : FALL_GRAVITY;
    Composite.add(this.engine.world, [
      Bodies.rectangle(w / 2, h + 30, w * 2, 60, wall),
      Bodies.rectangle(-30, h / 2 - h, 60, h * 4, wall),
      Bodies.rectangle(w + 30, h / 2 - h, 60, h * 4, wall),
      ...ledges.map((l) => {
        const angle = Math.atan2(l.y2 - l.y1, l.x2 - l.x1);
        // Lo que crece va hacia abajo, dentro de la bolsa, en cualquier sentido del borde.
        const inward = ((LEDGE - 8) / 2) * Math.sign(Math.cos(angle) || 1);
        return Bodies.rectangle(
          (l.x1 + l.x2) / 2 - Math.sin(angle) * inward,
          (l.y1 + l.y2) / 2 + Math.cos(angle) * inward,
          Math.hypot(l.x2 - l.x1, l.y2 - l.y1),
          LEDGE,
          { ...wall, angle },
        );
      }),
    ]);

    // Mitad racimos y mitad granos sueltos. Tanto cereal como quepa debajo del botón, sin
    // tapar la frase: cada pareja, ya apilada, ocupa en promedio `area`. El tope cuida la
    // fluidez. Eso es lo que cae; otro tanto ya está en el piso al empezar (ver `heap`), así
    // que el montón es el doble. En un celular bajo sube por detrás del botón, que va encima;
    // donde manda el tope queda por debajo. Nunca llega a la frase.
    const phone = w < 600;
    const area = phone ? 260 : small ? 300 : 800;
    const most = phone ? 120 : small ? 160 : 200;
    const pairs = Math.round(Math.max(10, Math.min(most, (w * room) / area)));
    // Los racimos miden la mitad que antes; los granos, lo que un grano inflado.
    const chunk: readonly [number, number] = small ? [5.5, 10.5] : [7.5, 16];
    const loose: readonly [number, number] = small ? [2.4, 3.4] : [3, 4.4];
    this.biggest = chunk[1];
    this.drawLooks(chunk[1], loose[1]);
    // Para chocar bastan un cuadrado y un hexágono: cada lado de más encarece cada choque, y
    // un círculo de Matter tiene al menos diez. El grano no se dibuja girado, así que su
    // forma no se ve. Los radios compensan las esquinas: el tamaño medio del choque es
    // 0,93 `r` en los granos y 0,89 `r` en los racimos.
    const corner = (single: boolean) => (single ? 1.09 : 0.95);
    const shape = (x: number, y: number, r: number, single: boolean, angle: number) =>
      Bodies.polygon(x, y, single ? 4 : 6, r * corner(single), {
        restitution: single ? 0.2 : 0.28,
        friction: single ? 0.7 : 0.55,
        density: 0.002,
        angle,
        // Dormir pronto lo que ya está quieto ahorra la mitad del cálculo.
        sleepThreshold: 20,
        // Los granos sueltos no chocan entre sí: se acomodan entre los racimos y cuestan
        // mucho menos de calcular.
        ...(single && { collisionFilter: { group: -1 } }),
      });
    const add = (body: Matter.Body, r: number, single: boolean, i: number, random: Random) => {
      const pool = single ? this.looks.grains : this.looks.clusters;
      const look = Math.floor(i / 2) % pool.length;
      const piece: Piece = {
        body,
        sprite: pool[look] as HTMLCanvasElement,
        half: r * SPRITE_HALF,
        radius: r,
        loose: single,
        kept: false,
        kx: 0,
        ky: 0,
        ka: 0,
        risen: false,
        seat: 1,
        look,
        ox: 0,
        oy: 0,
        bx: 0,
        by: 0,
        settle: 0,
        lift: random(),
        spin: 1.5 + random() * 5,
        near: Math.max(0, random() - 0.66) * 3,
      };
      this.pieces.push(piece);
      return piece;
    };

    // Lo que ya está en el piso, con su propia secuencia: lo que cae es igual que si no
    // estuviera. Queda fijo y se dibuja una sola vez, en su capa, hasta que el puntero lo
    // mueve. En la física entran solo los racimos de encima, que son los que tocan lo que cae.
    // Los granos (lo que cae los atraviesa o casi no los nota) y los racimos tapados esperan
    // afuera: con todo adentro, cada paso de física costaba entre un 30 y un 55 % más.
    const floor = seeded(13);
    const bed = Array.from({ length: pairs * 2 }, (_, i) => {
      const single = i % 2 === 1;
      const [min, max] = single ? loose : chunk;
      const r = min + floor() * (max - min);
      const lane = small
        ? 0.06 + floor() * 0.88
        : floor() < 0.5
          ? 0.08 + floor() * 0.28
          : 0.6 + floor() * 0.3;
      // Se apoyan con la mitad de su radio, o menos los granos: al caer, las piezas encajan
      // entre sí y parte queda sobre las bolsas. Así el montón sube lo mismo que con física.
      return { single, r, lane, radius: r * (single ? 0.35 : 0.5) };
    });
    const { spots, top } = heap(w, h, bed);
    this.floorTop = h;
    spots.forEach(({ x, y }, i) => {
      const { single, r, radius } = bed[i] as (typeof bed)[number];
      // Los granos quedan un poco hundidos entre los racimos, como al caer.
      const body = shape(x, y + (single ? floor() * r * 0.5 : 0), r, single, floor() * 6);
      Body.setStatic(body, true);
      const piece = add(body, r, single, i, floor);
      // Fija, choca con su tamaño entero: es en lo que se apoya lo que cae, y con uno menor los
      // granos atravesaban el montón. Al soltarse choca con el tamaño con que se acomodó, con
      // los lados de su polígono a `radius` del centro (ver `release`).
      piece.seat = radius / Math.cos(Math.PI / (single ? 4 : 6)) / (r * corner(single));
      (this.columns[Math.floor(x / COLUMN)] ??= []).push(piece);
      this.floorTop = Math.min(this.floorTop, body.position.y);
      if (single) this.outside.add(body);
      // Tapado: su borde de arriba queda más de un racimo grande por debajo de la superficie.
      else if (body.position.y - r - (top[Math.round(x)] ?? h) > chunk[1]) {
        this.outside.add(body);
        this.buried.push(body);
      }
    });

    for (let i = 0; i < pairs * 2; i++) {
      const single = i % 2 === 1;
      const [min, max] = single ? loose : chunk;
      const r = min + random() * (max - min);
      let lane = 0.06 + random() * 0.88;
      // En pantallas anchas cae a los lados del titular.
      if (!small) lane = random() < 0.5 ? 0.08 + random() * 0.28 : 0.6 + random() * 0.3;
      add(
        shape(w * lane, -40 - random() * h * 0.62, r, single, random() * 6),
        r,
        single,
        i,
        random,
      );
    }
    Composite.add(
      this.engine.world,
      this.pieces.map((p) => p.body).filter((body) => !this.outside.has(body)),
    );
    this.order = [
      ...this.pieces.filter((piece) => piece.loose),
      ...this.pieces.filter((piece) => !piece.loose),
    ];
    // Lo más alto que queda quieto es el borde de una bolsa con unas piezas encima. Lo que
    // quede más arriba no entra a la capa: se dibuja aparte en cada cuadro.
    const shelf = Math.min(this.floorTop, ...ledges.flatMap((l) => [l.y1, l.y2]));
    this.rest = Math.max(0, shelf - chunk[1] * SPRITE_HALF * 3);
  }

  /** Un paso de física, sin dejar que nada vaya más rápido que `TOP_SPEED`. */
  private step(): void {
    this.loosen();
    for (const piece of this.easing) {
      piece.bx = piece.body.position.x;
      piece.by = piece.body.position.y;
    }
    Engine.update(this.engine, STEP);
    for (const piece of this.easing) this.glide(piece);
    for (const { body } of this.pieces) {
      if (body.isSleeping || body.speed <= TOP_SPEED) continue;
      const k = TOP_SPEED / body.speed;
      Body.setVelocity(body, { x: body.velocity.x * k, y: body.velocity.y * k });
    }
  }

  /**
   * Lo recién soltado del piso estaba encajado entre sus vecinos, y Matter lo saca de golpe:
   * eso no se dibuja de una vez sino de a poco, como si saliera empujado. Lo demás de su
   * movimiento se ve tal cual, también el de la pieza que va de la mano.
   */
  private glide(piece: Piece): void {
    const { position, velocity, isSleeping } = piece.body;
    piece.ox *= GLIDE;
    piece.oy *= GLIDE;
    if (piece.settle > 0) {
      // Lo que se corrió de más que su velocidad es lo que Matter la sacó de sus vecinos.
      if (piece !== this.held) {
        piece.ox -= position.x - piece.bx - velocity.x;
        piece.oy -= position.y - piece.by - velocity.y;
      }
      piece.settle--;
    }
    if (isSleeping || (!piece.settle && Math.abs(piece.ox) + Math.abs(piece.oy) < 0.05)) {
      piece.ox = piece.oy = piece.settle = 0;
      this.easing.delete(piece);
    }
  }

  /** Apila sin mostrar la caída, en tandas cortas para no bloquear la página. */
  private settle(steps = 480): void {
    // Lo fijo del piso casi no cuesta: el lote se mide con lo que cae.
    const moving = this.pieces.filter((p) => !p.body.isStatic).length;
    const batch = Math.max(4, Math.round(3200 / moving));
    for (let i = 0; i < batch; i++) this.step();
    if (steps > batch) this.frame = requestAnimationFrame(() => this.settle(steps - batch));
    else {
      this.draw();
      this.options.stage.dataset.apilado = '';
    }
  }

  private wake(): void {
    if (this.frame || !this.visible || this.options.still) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private pause(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    // Durante la salida manda el scroll y la física espera.
    const physics = this.exit === 0;
    if (physics) {
      this.carry = Math.min(this.carry + Math.max(0, now - this.last), STEP * 3);
      while (this.carry >= STEP) {
        this.step();
        this.carry -= STEP;
      }
      if (now - this.born > 2500) this.engine.gravity.y = REST_GRAVITY;
    }
    this.last = now;
    this.gust *= 0.9;
    this.draw();
    const moving = physics
      ? this.drag !== null || this.pieces.some((p) => !p.body.isSleeping && !p.body.isStatic)
      : Math.abs(this.gust) > 0.01;
    if (moving && this.visible) this.frame = requestAnimationFrame(this.tick);
    else if (!moving && physics) this.prefetch();
  };

  private draw(): void {
    const { ctx, exit } = this;
    const { canvas, still } = this.options;
    // Al arrancar, el cereal aparece de a poco mientras asoma lo primero que cae: de una vez,
    // el piso se veía como un salto. Aparece el canvas entero, así que da igual si la página ya
    // va bajando o si algo se suelta mientras tanto. Sin animación sale entero, ya apilado.
    if (!this.shown) {
      this.shown = true;
      if (!still)
        canvas.animate(
          { opacity: [0, 1] },
          { duration: SHOW, easing: 'cubic-bezier(0.5, 1, 0.89, 1)' },
        );
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Lo quieto está en su capa y aquí solo se copia. En la salida todo se mueve con las
    // manos, así que va pieza por pieza, en el mismo orden: lo de la capa debajo y lo que se
    // mueve encima. Así nada cambia de capa cuando empieza. Sin animación se dibuja una sola
    // vez: no hace falta capa.
    if (exit === 0 && !still) {
      const layer = this.updateLayer();
      if (layer) ctx.drawImage(layer.canvas, 0, layer.px);
    } else this.paint(ctx, this.stack, every);
    this.paint(ctx, this.rising, every);
    this.paint(ctx, this.order, fresh);
  }

  /**
   * Lo quieto (fijo o dormido) entra a la capa y lo que se ve moverse sale. La capa se rehace
   * solo donde algo entró o salió. Ninguna pieza cambia de orden con otra que toca: todo se
   * dibuja como si fuera una sola lista, la capa abajo, después `rising` y encima lo demás.
   */
  private updateLayer(): Layer | null {
    const layer = this.layer ?? this.makeLayer();
    if (!layer) return null;
    const { density } = this;
    const top = layer.px / density;
    const dirty: Zone[] = [];
    // Donde estaba dibujada en la capa, que es donde entra o de donde sale.
    const mark = ({ kx, ky, half }: Piece) => {
      const reach = half * BOUND;
      dirty.push({
        x0: Math.floor((kx - reach) * density) / density,
        y0: Math.floor((ky - reach) * density) / density,
        x1: Math.ceil((kx + reach) * density) / density,
        y1: Math.ceil((ky + reach) * density) / density,
      });
    };

    // Sale lo que se ve moverse. Lo que en la capa está encima y lo toca, y lo que está encima
    // de eso, sale con ello y en el mismo orden, aunque esté quieto: lo que se mueve no pasa
    // delante de lo que lo tapaba. Va encima de la capa y debajo de lo que ya se dibujaba
    // aparte, como antes. Lo que despierta y no se mueve se queda.
    let leaving = false;
    for (const piece of this.stack)
      if (this.moved(piece)) {
        leaving = true;
        break;
      }
    if (leaving) {
      this.clearCrowd();
      const out: Piece[] = [];
      for (const piece of this.stack)
        if (this.moved(piece) || this.covered(piece)) {
          out.push(piece);
          this.crowded(piece);
        }
      for (const piece of out) {
        this.stack.delete(piece);
        piece.kept = false;
        piece.risen = true;
        mark(piece);
      }
      this.rising = out.concat(this.rising);
    }

    // Entra lo quieto que no toca nada de lo que se dibuja aparte antes que él: queda encima de
    // la capa y debajo de lo demás, como iba. Si no, espera: un grano que todavía rueda bajo un
    // racimo dormido pasaría de golpe por encima. Primero los granos: lo que entra junto, como
    // el piso al arrancar, queda con los racimos encima, igual que lo que se mueve.
    this.clearCrowd();
    let back = false;
    for (const piece of this.rising) back = this.enter(piece, top, mark) || back;
    if (back) this.rising = this.rising.filter((piece) => piece.risen);
    for (const piece of this.order) if (fresh(piece)) this.enter(piece, top, mark);

    if (dirty.length) {
      this.dirty = dirty;
      this.repaint(layer, dirty.length > MANY);
    }
    return layer;
  }

  /**
   * Si la pieza está quieta y nada de lo que se dibuja aparte antes que ella la toca, entra a
   * la capa, encima de lo que ya había. Si no, queda entre lo que se dibuja aparte.
   */
  private enter(piece: Piece, top: number, mark: (piece: Piece) => void): boolean {
    const { body } = piece;
    if (
      (body.isStatic || body.isSleeping) &&
      !this.easing.has(piece) &&
      body.position.y - piece.half * BOUND >= top &&
      !this.covered(piece)
    ) {
      piece.kept = true;
      piece.risen = false;
      piece.kx = body.position.x;
      piece.ky = body.position.y;
      piece.ka = body.angle;
      this.stack.add(piece);
      mark(piece);
      return true;
    }
    this.crowded(piece);
    return false;
  }

  /** Si una pieza de la capa ya se vería en otro sitio: se corrió o giró más de `NUDGE` px. */
  private moved(piece: Piece): boolean {
    const { body, ka, half, loose } = piece;
    return (
      this.drift(piece) > NUDGE ||
      // Los granos se dibujan sin el giro de la física (ver `paint`).
      (!loose && Math.abs(body.angle - ka) * half > NUDGE)
    );
  }

  /** Cuánto se corrió una pieza de la capa desde donde quedó dibujada en ella, a lo más. */
  private drift({ body, kx, ky, ox, oy }: Piece): number {
    return Math.abs(body.position.x + ox - kx) + Math.abs(body.position.y + oy - ky);
  }

  /** Dónde se ve la pieza: lo de la capa, donde quedó dibujado en ella. */
  private seenX(piece: Piece): number {
    return piece.kept ? piece.kx : piece.body.position.x + piece.ox;
  }

  private seenY(piece: Piece): number {
    return piece.kept ? piece.ky : piece.body.position.y + piece.oy;
  }

  private clearCrowd(): void {
    // Hay franjas sin nada, como el centro en pantallas anchas: `forEach` se las salta.
    this.crowd.forEach((column) => {
      column.length = 0;
    });
    this.slack = 0;
  }

  /** Anota la pieza entre lo que se dibuja antes que las que siguen. */
  private crowded(piece: Piece): void {
    (this.crowd[Math.max(0, Math.floor(this.seenX(piece) / COLUMN))] ??= []).push(piece);
    if (piece.kept) this.slack = Math.max(this.slack, this.drift(piece));
  }

  /**
   * Si algo de lo anotado la toca. Lo dibujado de una pieza no pasa de `half` desde su centro;
   * lo de la capa que se corrió puede tocar también desde donde ya está.
   */
  private covered(piece: Piece): boolean {
    const x = this.seenX(piece);
    const y = this.seenY(piece);
    const own = piece.half + (piece.kept ? this.drift(piece) : 0);
    const far = own + this.biggest * SPRITE_HALF + this.slack;
    const last = Math.floor((x + far) / COLUMN);
    for (let i = Math.max(0, Math.floor((x - far) / COLUMN)); i <= last; i++) {
      const column = this.crowd[i];
      if (!column) continue;
      for (const other of column) {
        const reach = own + other.half + (other.kept ? this.drift(other) : 0);
        const dx = this.seenX(other) - x;
        const dy = this.seenY(other) - y;
        if (dx * dx + dy * dy < reach * reach) return true;
      }
    }
    return false;
  }

  /** La capa, del alto `rest` hacia abajo, desde una fila entera del canvas. */
  private makeLayer(): Layer | null {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const px = Math.max(0, Math.floor(this.rest * this.density));
    canvas.width = this.options.canvas.width;
    canvas.height = Math.max(1, this.options.canvas.height - px);
    // Si la GPU se reinicia, la capa también vuelve en blanco.
    canvas.addEventListener('contextrestored', () => this.restore(), {
      signal: this.events.signal,
    });
    this.layer = { canvas, ctx, px };
    // Al arrancar no hay nada quieto todavía; después de reiniciarse la GPU, sí.
    if (this.stack.size) this.repaint(this.layer, true);
    return this.layer;
  }

  /**
   * Vuelve a dibujar en la capa las zonas que cambiaron, con todo lo quieto que las toca y en
   * el orden de la capa, como si se dibujara entera. Con muchos cambios, la rehace entera.
   */
  private repaint({ canvas, ctx, px }: Layer, whole: boolean): void {
    const { density } = this;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!whole) {
      ctx.beginPath();
      for (const { x0, y0, x1, y1 } of this.dirty)
        ctx.rect(
          Math.round(x0 * density),
          Math.round(y0 * density) - px,
          Math.round((x1 - x0) * density),
          Math.round((y1 - y0) * density),
        );
      ctx.clip();
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.paint(ctx, this.stack, whole ? every : (piece) => this.touches(piece), -px / density);
    ctx.restore();
  }

  /** Si una pieza de la capa toca alguna de las zonas que cambiaron. */
  private touches({ kx, ky, half }: Piece): boolean {
    const reach = half * BOUND;
    return this.dirty.some(
      (zone) =>
        kx + reach > zone.x0 &&
        kx - reach < zone.x1 &&
        ky + reach > zone.y0 &&
        ky - reach < zone.y1,
    );
  }

  /**
   * Dibuja, en el orden de `list`, las piezas que cumplen `which`, corridas `dy` hacia abajo.
   * Los granos van sin el giro de la física: miden unos píxeles, cada dibujo de grano ya viene
   * girado y así cada uno se ahorra una transformación. En la salida, que los agranda, giran
   * con lo que los saca, que empieza en cero: no saltan.
   */
  private paint(
    ctx: CanvasRenderingContext2D,
    list: Iterable<Piece>,
    which: (piece: Piece) => boolean,
    dy = 0,
  ): void {
    const { density, spot } = this;
    const leaving = this.exit > 0;
    // La transformación de los granos, sin giro, sirve para todos los seguidos.
    let flat = false;
    for (const piece of list) {
      if (!which(piece) || !this.place(piece)) continue;
      const { x, y, size } = spot;
      if (piece.loose && !leaving) {
        if (!flat) ctx.setTransform(density, 0, 0, density, 0, dy * density);
        flat = true;
        ctx.drawImage(piece.sprite, x - size, y - size, size * 2, size * 2);
      } else {
        this.aim(ctx, piece.loose ? spot.turn : spot.angle, dy);
        flat = false;
        ctx.drawImage(piece.sprite, -size, -size, size * 2, size * 2);
      }
    }
  }

  /** Lleva el origen al centro de `spot`, girado `angle` y corrido `dy` hacia abajo. */
  private aim(ctx: CanvasRenderingContext2D, angle: number, dy: number): void {
    const { density, spot } = this;
    const cos = Math.cos(angle) * density;
    const sin = Math.sin(angle) * density;
    ctx.setTransform(cos, sin, -sin, cos, spot.x * density, (spot.y + dy) * density);
  }

  /** Deja en `spot` dónde va la pieza, con la salida aplicada. Falso si queda fuera. */
  private place(piece: Piece): boolean {
    const { body, half, lift, spin, near, kept } = piece;
    const { width: w, height: h, exit, gust, spot } = this;
    // Lo de la capa va donde quedó dibujado en ella, aunque ya se haya corrido un poco.
    let x = kept ? piece.kx : body.position.x + piece.ox;
    let y = kept ? piece.ky : body.position.y + piece.oy;
    let turn = 0;
    let scale = 1;
    if (exit > 0) {
      const side = x < w / 2 ? -1 : 1;
      const fromEdge = side < 0 ? x / w : 1 - x / w;
      // Primero lo que está junto a la mano; el centro sale de último.
      const t = clamp((exit - fromEdge * 0.62) / 0.66);
      const pull = t * t * (1.6 - 0.6 * t);
      // El sacudón del scroll crece con la salida de cada pieza: nada salta cuando empieza.
      const shake = gust * lift * Math.min(1, t * 5);
      x += side * pull * (w * 0.66 + half * 3) * (0.92 + lift * 0.3);
      y -= Math.sin(t * Math.PI * 0.62) * h * (0.06 + lift * 0.5);
      y += shake * 46;
      turn = side * t * spin + shake;
      scale = 1 + near * t * 1.7;
    }
    const size = half * scale;
    if (x < -size * 1.5 || x > w + size * 1.5 || y < -size * 1.5) return false;
    spot.x = x;
    spot.y = y;
    spot.size = size;
    spot.angle = (kept ? piece.ka : body.angle) + turn;
    spot.turn = turn;
    return true;
  }

  /**
   * La pieza que se agarra en (x, y): la que se ve ahí, que es la última que se dibuja con su
   * dibujo en ese punto (ver `draw`), aunque quede debajo de lo fijo del piso. Entre las
   * piezas, la más cercana a su alcance.
   */
  private pick(x: number, y: number): Piece | null {
    const drawn = [...this.stack, ...this.rising, ...this.order.filter(fresh)];
    for (let i = drawn.length - 1; i >= 0; i--) {
      const piece = drawn[i] as Piece;
      if (this.shows(piece, x, y)) return piece;
    }
    let hit: Piece | null = null;
    let best = Infinity;
    for (const piece of this.pieces) {
      const distance = Math.hypot(this.seenX(piece) - x, this.seenY(piece) - y);
      if (distance < Math.max(piece.radius * 1.5, 14) && distance < best) {
        best = distance;
        hit = piece;
      }
    }
    return hit;
  }

  /** Si el dibujo de la pieza, donde se ve, tiene color en (x, y). */
  private shows(piece: Piece, x: number, y: number): boolean {
    const { sprite, half } = piece;
    let dx = x - this.seenX(piece);
    let dy = y - this.seenY(piece);
    if (Math.abs(dx) >= half * BOUND || Math.abs(dy) >= half * BOUND) return false;
    // El racimo se dibuja girado: el punto se gira al revés. El grano va sin giro (ver `paint`).
    if (!piece.loose) {
      const angle = piece.kept ? piece.ka : piece.body.angle;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      [dx, dy] = [dx * cos + dy * sin, dy * cos - dx * sin];
    }
    const u = Math.floor(((dx + half) / (2 * half)) * sprite.width);
    const v = Math.floor(((dy + half) / (2 * half)) * sprite.height);
    if (u < 0 || v < 0 || u >= sprite.width || v >= sprite.height) return false;
    const alpha = this.alphaOf(sprite);
    return (alpha?.[(v * sprite.width + u) * 4 + 3] ?? 0) > 128;
  }

  /** Dónde tiene color un dibujo. Se lee una sola vez: cada lectura cuesta unos milisegundos. */
  private alphaOf(sprite: HTMLCanvasElement): Uint8ClampedArray | undefined {
    let alpha = this.alpha.get(sprite);
    if (!alpha) {
      alpha = sprite.getContext('2d')?.getImageData(0, 0, sprite.width, sprite.height).data;
      if (alpha) this.alpha.set(sprite, alpha);
    }
    return alpha;
  }

  /**
   * Con el cereal quieto y la portada en su sitio, lee los dibujos de a uno, cuando el
   * navegador está desocupado, para que el primer toque no tenga que hacerlo. Leer uno puede
   * demorar el cuadro siguiente, así que para si empieza el scroll y sigue la próxima vez que
   * todo quede quieto. Si alguien toca antes, `shows` lee solo los que necesita.
   */
  private prefetch(): void {
    if (this.fetching || this.events.signal.aborted) return;
    const { looks } = this;
    const next = [...looks.clusters, ...looks.grains].find((s) => !this.alpha.has(s));
    if (!next) return;
    this.fetching = true;
    const read = () => {
      this.fetching = false;
      if (this.events.signal.aborted || this.exit > 0 || this.frame) return;
      // Si mientras tanto la GPU se reinició, los dibujos son otros: sigue con los nuevos.
      if (this.looks === looks) this.alphaOf(next);
      this.prefetch();
    };
    // Hay versiones de Safari sin requestIdleCallback.
    if (typeof requestIdleCallback === 'function') requestIdleCallback(read, { timeout: 2000 });
    else setTimeout(read, 30);
  }

  private listen(): void {
    const { stage } = this.options;
    const signal = this.events.signal;
    const at = (event: PointerEvent) => {
      const box = stage.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top, t: event.timeStamp };
    };
    // Suelta lo que se arrastra. Si llega de un puntero, solo cuando es el que lo lleva.
    const letGo = (event?: PointerEvent) => {
      if (!this.drag || (event && event.pointerId !== this.grip)) return;
      Composite.remove(this.engine.world, this.drag);
      // Matter sigue aplicando el último empujón del arrastre aunque ya no esté, y mientras
      // tanto la pieza no se duerme: unos 7 s de animación de más.
      const impulse = (this.held?.body as { constraintImpulse?: Matter.Vector & { angle: number } })
        ?.constraintImpulse;
      if (impulse) impulse.x = impulse.y = impulse.angle = 0;
      // En Windows, el menú de un toque largo llega después de levantar el dedo.
      if (event && event.pointerType !== 'mouse') this.dropped = event.timeStamp;
      this.drag = null;
      this.held = null;
      delete stage.dataset.arrastra;
    };

    stage.addEventListener(
      'pointerdown',
      (event) => {
        // El menú que se evita al soltar un dedo no es el del mouse: ese se abre siempre.
        if (event.pointerType === 'mouse') this.dropped = -Infinity;
        // Solo el botón principal: el derecho abre el menú, que se queda con el soltar.
        if (this.exit > 0 || event.button !== 0 || (event.target as Element).closest('a, button'))
          return;
        const point = at(event);
        const { x, y } = point;
        const hit = this.pick(x, y);
        if (!hit) return;
        // Con dos dedos manda el último que agarra una pieza: el otro la suelta.
        letGo();
        this.pointer = point;
        if (hit.body.isStatic) this.release(hit);
        // Un toque hace saltar lo que está alrededor.
        this.push(x, y, 95, (dx, dy, f) => ({ x: dx * f * 5, y: -f * 9 + dy * f }));
        Sleeping.set(hit.body, false);
        this.drag = Constraint.create({
          pointA: { x, y },
          bodyB: hit.body,
          length: 0,
          stiffness: 0.14,
          damping: 0.12,
        });
        Composite.add(this.engine.world, this.drag);
        this.held = hit;
        this.grip = event.pointerId;
        stage.dataset.arrastra = '';
        this.wake();
      },
      { signal },
    );

    stage.addEventListener(
      'pointermove',
      (event) => {
        // Mientras un dedo arrastra, los demás no mueven nada.
        if (this.exit > 0 || (this.drag && event.pointerId !== this.grip)) return;
        // Ya no hay botón apretado: el soltar se perdió (un menú, otra ventana).
        if (this.drag && event.buttons === 0) {
          letGo();
          return;
        }
        const next = at(event);
        const dt = Math.max(8, next.t - this.pointer.t);
        const vx = ((next.x - this.pointer.x) / dt) * STEP;
        const vy = ((next.y - this.pointer.y) / dt) * STEP;
        this.pointer = next;
        if (this.drag) {
          this.drag.pointA = { x: next.x, y: next.y };
          this.wake();
        } else if (event.pointerType === 'mouse') {
          // El puntero abre camino entre el cereal, como una mano.
          this.push(next.x, next.y, 58, (dx, dy, f) => ({
            x: vx * 0.3 * f + dx * f * 1.6,
            y: vy * 0.3 * f + dy * f * 1.2 - f * 0.8,
          }));
        }
      },
      { signal, passive: true },
    );

    for (const name of ['pointerup', 'pointercancel', 'pointerleave'] as const)
      stage.addEventListener(name, letGo, { signal });
    // Mientras se arrastra cereal, el navegador no selecciona el texto de encima, no arrastra
    // la foto de debajo ni abre su menú al dejar el dedo quieto, tampoco justo al soltarlo.
    for (const name of ['selectstart', 'dragstart', 'contextmenu'] as const)
      stage.addEventListener(
        name,
        (event) => {
          if (this.drag || (name === 'contextmenu' && event.timeStamp - this.dropped < MENU))
            event.preventDefault();
        },
        { signal },
      );
  }

  /**
   * Suelta una pieza que estaba fija en el piso: desde ahora tiene física y se dibuja sola.
   * La primera vez entran a la física los racimos tapados, antes de que algo los destape.
   */
  private release(piece: Piece): void {
    const { body } = piece;
    if (this.buried.length) {
      for (const covered of this.buried) this.outside.delete(covered);
      Composite.add(this.engine.world, this.buried);
      this.buried = [];
    }
    if (this.outside.delete(body)) Composite.add(this.engine.world, body);
    // Estaba más junta de lo que la física deja, para que el montón no pase del botón. Suelta,
    // choca con el tamaño con que se acomodó: con el entero, Matter la sacaría de sus vecinos
    // empujándolos, y el montón crecería donde se toca. Al dejar de estar fija recupera la
    // masa y el giro de la pieza entera, que Matter guardó al fijarla.
    Body.scale(body, piece.seat, piece.seat);
    Body.setStatic(body, false);
    // Lo fijo que ya estaba en la física pudo quedar dormido: despierta al soltarse.
    Sleeping.set(body, false);
    // Lo que se suelta del piso, si sale rápido, suelta a su vez lo que va a tocar.
    this.stirred.add(piece);
    // Estaba encajado entre sus vecinos: se ve salir de a poco (ver `glide`).
    piece.settle = SETTLE;
    this.easing.add(piece);
  }

  /**
   * Antes de cada paso: lo que va de la mano del puntero, y lo agitado que va rápido, suelta lo
   * fijo que alcanzaría a tocar en ese paso. Así el montón se abre a su paso, como si todo
   * tuviera física.
   */
  private loosen(): void {
    const { held, drag } = this;
    if (held && drag) {
      // El arrastre lo lleva hacia el puntero durante el paso: cuenta la mitad de esa distancia.
      const { x, y } = held.body.position;
      this.loosenAround(held, Math.hypot(drag.pointA.x - x, drag.pointA.y - y) * 0.5);
    }
    for (const piece of this.stirred) {
      const { body } = piece;
      if (body.isSleeping) this.stirred.delete(piece);
      else if (piece !== held && body.speed >= FAST) this.loosenAround(piece, 0);
    }
  }

  /**
   * Suelta lo fijo a menos de lo que la pieza alcanza a tocar en un paso, más `lead`. Si suelta
   * algo, la pieza queda entre lo que puede soltar el piso: también la que va de la mano, que
   * sigue abriendo camino después de que el puntero la suelta.
   */
  private loosenAround(piece: Piece, lead: number): void {
    const { body } = piece;
    const { x, y } = body.position;
    // Un poco más que lo que se tocan las formas de choque, más lo que avanza en un paso.
    const far = piece.radius * 1.1 + body.speed + lead;
    const widest = far + this.biggest * 1.1;
    // Todo lo fijo tiene el centro desde `floorTop` hacia abajo.
    if (y + widest < this.floorTop) return;
    const last = Math.floor((x + widest) / COLUMN);
    for (let i = Math.max(0, Math.floor((x - widest) / COLUMN)); i <= last; i++) {
      const column = this.columns[i];
      if (!column) continue;
      for (const other of column) {
        if (!other.body.isStatic) continue;
        const reach = far + other.radius * 1.1;
        const dx = other.body.position.x - x;
        const dy = other.body.position.y - y;
        if (dx * dx + dy * dy >= reach * reach) continue;
        this.release(other);
        this.stirred.add(piece);
      }
    }
  }

  /** Suma velocidad a lo que está a menos de `reach` px, con más fuerza cerca. */
  private push(
    x: number,
    y: number,
    reach: number,
    by: (dx: number, dy: number, force: number) => { x: number; y: number },
  ): void {
    const touched: Piece[] = [];
    let freed = false;
    for (const piece of this.pieces) {
      const { body } = piece;
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const distance = Math.hypot(dx, dy);
      if (distance > reach) continue;
      const add = by(dx / (distance || 1), dy / (distance || 1), 1 - distance / reach);
      // Lo que estaba en el piso desde el comienzo se suelta al tocarlo.
      if (body.isStatic) {
        this.release(piece);
        freed = true;
      }
      Sleeping.set(body, false);
      // Tampoco el empujón pasa de `TOP_SPEED`: el paso que viene empieza con esta velocidad.
      const vx = body.velocity.x + add.x;
      const vy = body.velocity.y + add.y;
      const k = Math.min(1, TOP_SPEED / (Math.hypot(vx, vy) || 1));
      Body.setVelocity(body, { x: vx * k, y: vy * k });
      touched.push(piece);
    }
    // Si el toque llegó al piso, lo que movió también puede soltarlo. Si solo tocó cereal en
    // el aire, eso cae como lo demás.
    if (freed) for (const piece of touched) this.stirred.add(piece);
    if (touched.length) this.wake();
  }
}
