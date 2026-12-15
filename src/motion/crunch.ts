/**
 * El cereal del hero, con física real. Cae, rebota en el borde de las bolsas,
 * se apila abajo y responde al puntero. Al hacer scroll se va con las manos:
 * cada mitad sigue a la suya, y si devuelves el scroll, vuelve a su sitio.
 */
import Matter from 'matter-js';
import { cluster, seeded, SPRITE_HALF } from './pieces';

const { Engine, Bodies, Body, Composite, Constraint, Sleeping } = Matter;

const STEP = 1000 / 60;
const FALL_GRAVITY = 2.3;
const REST_GRAVITY = 1.2;

interface Piece {
  body: Matter.Body;
  sprite: HTMLCanvasElement;
  half: number;
  radius: number;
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
  /** Alto libre entre el fondo y el botón: hasta ahí llega el montón. */
  room: number;
  /** Sin animación: el cereal aparece ya apilado. */
  still: boolean;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export class Crunch {
  private readonly engine = Engine.create({ enableSleeping: true });
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pieces: Piece[] = [];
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
  private pointer = { x: 0, y: 0, t: 0 };

  constructor(private readonly options: Options) {
    const ctx = options.canvas.getContext('2d');
    if (!ctx) throw new Error('Sin canvas 2D');
    this.ctx = ctx;
    this.build();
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
      ...ledges.map((l) =>
        Bodies.rectangle(
          (l.x1 + l.x2) / 2,
          (l.y1 + l.y2) / 2,
          Math.hypot(l.x2 - l.x1, l.y2 - l.y1),
          8,
          { ...wall, angle: Math.atan2(l.y2 - l.y1, l.x2 - l.x1) },
        ),
      ),
    ]);

    // Tanto cereal como quepa debajo del botón, sin tapar la frase. Cada pieza, ya
    // apilada, ocupa en promedio ese tanto de área. En el teléfono, máximo 40 piezas.
    const area = small ? 800 : 2250;
    const most = small ? (w < 600 ? 40 : 92) : 120;
    const count = Math.round(Math.max(12, Math.min(most, (w * room) / area)));
    // Pocas piezas dibujadas, del tamaño mayor, que se reparten giradas y a escala:
    // dibujar una por pieza congelaba el arranque en equipos lentos.
    const look = seeded(11);
    const pool = Array.from({ length: 16 }, () => cluster(small ? 21 : 32, look, this.density));
    for (let i = 0; i < count; i++) {
      const r = (small ? 11 : 15) + random() * (small ? 10 : 17);
      let lane = 0.06 + random() * 0.88;
      // En pantallas anchas cae a los lados del titular.
      if (!small) lane = random() < 0.5 ? 0.08 + random() * 0.28 : 0.6 + random() * 0.3;
      const body = Bodies.circle(w * lane, -40 - random() * h * 0.62, r * 0.92, {
        restitution: 0.28,
        friction: 0.55,
        density: 0.002,
        angle: random() * 6,
        sleepThreshold: 45,
      });
      this.pieces.push({
        body,
        sprite: pool[i % pool.length] as HTMLCanvasElement,
        half: r * SPRITE_HALF,
        radius: r,
        lift: random(),
        spin: 1.5 + random() * 5,
        near: Math.max(0, random() - 0.66) * 3,
      });
    }
    Composite.add(
      this.engine.world,
      this.pieces.map((p) => p.body),
    );
  }

  /** Apila sin mostrar la caída, en tandas para no bloquear la página. */
  private settle(steps = 480): void {
    for (let i = 0; i < 40; i++) Engine.update(this.engine, STEP);
    if (steps > 40) this.frame = requestAnimationFrame(() => this.settle(steps - 40));
    else this.draw();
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
        Engine.update(this.engine, STEP);
        this.carry -= STEP;
      }
      if (now - this.born > 2500) this.engine.gravity.y = REST_GRAVITY;
    }
    this.last = now;
    this.gust *= 0.9;
    this.draw();
    const moving = physics
      ? this.drag !== null || this.pieces.some((p) => !p.body.isSleeping)
      : Math.abs(this.gust) > 0.01;
    if (moving && this.visible) this.frame = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    const { ctx, width: w, height: h, density, exit, gust } = this;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (const { body, sprite, half, lift, spin, near } of this.pieces) {
      let { x, y } = body.position;
      let angle = body.angle;
      let scale = 1;
      if (exit > 0) {
        const side = x < w / 2 ? -1 : 1;
        const fromEdge = side < 0 ? x / w : 1 - x / w;
        // Primero lo que está junto a la mano; el centro sale de último.
        const t = clamp((exit - fromEdge * 0.62) / 0.66);
        const pull = t * t * (1.6 - 0.6 * t);
        x += side * pull * (w * 0.66 + half * 3) * (0.92 + lift * 0.3);
        y -= Math.sin(t * Math.PI * 0.62) * h * (0.06 + lift * 0.5);
        y += gust * 46 * lift * Math.min(1, t * 5);
        angle += side * t * spin + gust * lift;
        scale = 1 + near * t * 1.7;
      }
      const s = half * scale;
      if (x < -s * 1.5 || x > w + s * 1.5 || y < -s * 1.5) continue;
      const cos = Math.cos(angle) * density;
      const sin = Math.sin(angle) * density;
      ctx.setTransform(cos, sin, -sin, cos, x * density, y * density);
      ctx.drawImage(sprite, -s, -s, s * 2, s * 2);
    }
  }

  private listen(): void {
    const { stage } = this.options;
    const signal = this.events.signal;
    const at = (event: PointerEvent) => {
      const box = stage.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top, t: event.timeStamp };
    };

    stage.addEventListener(
      'pointerdown',
      (event) => {
        if (this.exit > 0 || (event.target as Element).closest('a, button')) return;
        this.pointer = at(event);
        const { x, y } = this.pointer;
        const hit = this.pieces.find(
          (p) => Math.hypot(p.body.position.x - x, p.body.position.y - y) < p.radius * 1.5,
        );
        if (!hit) return;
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
        stage.dataset.arrastra = '';
        this.wake();
      },
      { signal },
    );

    stage.addEventListener(
      'pointermove',
      (event) => {
        if (this.exit > 0) return;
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

    const release = () => {
      if (!this.drag) return;
      Composite.remove(this.engine.world, this.drag);
      this.drag = null;
      delete stage.dataset.arrastra;
    };
    for (const name of ['pointerup', 'pointercancel', 'pointerleave'] as const)
      stage.addEventListener(name, release, { signal });
  }

  /** Suma velocidad a lo que está a menos de `reach` px, con más fuerza cerca. */
  private push(
    x: number,
    y: number,
    reach: number,
    by: (dx: number, dy: number, force: number) => { x: number; y: number },
  ): void {
    const limit = (v: number) => Math.max(-16, Math.min(16, v));
    let touched = false;
    for (const { body } of this.pieces) {
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const distance = Math.hypot(dx, dy);
      if (distance > reach) continue;
      const add = by(dx / (distance || 1), dy / (distance || 1), 1 - distance / reach);
      Sleeping.set(body, false);
      Body.setVelocity(body, {
        x: limit(body.velocity.x + add.x),
        y: limit(body.velocity.y + add.y),
      });
      touched = true;
    }
    if (touched) this.wake();
  }
}
