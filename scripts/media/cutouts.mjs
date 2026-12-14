/**
 * Recortes con transparencia. Cada función sabe cómo separar una foto concreta.
 * Cuando lleguen fotos nuevas ya recortadas, se reemplaza el archivo en
 * `src/assets/img/recortes/` y se borra la función que lo generaba.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const clamp = (v) => Math.max(0, Math.min(255, v));

async function load(file, width) {
  const { data, info } = await sharp(file)
    .rotate()
    .resize({ width })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { d: data, W: info.width, H: info.height };
}

/** Relleno por inundación desde los bordes: marca como fondo lo que cumple `isBg`. */
function background({ W, H }, isBg) {
  const out = new Uint8Array(W * H);
  const stack = [];
  const push = (i) => {
    if (!out[i] && isBg(i)) {
      out[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < W; x++) {
    push(x);
    push((H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    push(y * W);
    push(y * W + W - 1);
  }
  while (stack.length) {
    const p = stack.pop();
    const x = p % W;
    const y = (p / W) | 0;
    if (x) push(p - 1);
    if (x < W - 1) push(p + 1);
    if (y) push(p - W);
    if (y < H - 1) push(p + W);
  }
  return out;
}

/** Componente conexa que contiene la semilla, y su caja. */
function component({ W, H }, inside, [sx, sy]) {
  const lab = new Uint8Array(W * H);
  const stack = [sy * W + sx];
  lab[stack[0]] = 1;
  const box = { x0: W, y0: H, x1: 0, y1: 0 };
  while (stack.length) {
    const p = stack.pop();
    const x = p % W;
    const y = (p / W) | 0;
    box.x0 = Math.min(box.x0, x);
    box.x1 = Math.max(box.x1, x);
    box.y0 = Math.min(box.y0, y);
    box.y1 = Math.max(box.y1, y);
    for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
      if (q >= 0 && q < W * H && !lab[q] && inside(q)) {
        lab[q] = 1;
        stack.push(q);
      }
    }
  }
  return { lab, box };
}

/** Suaviza el borde y lo mete un poco para no arrastrar el color del fondo. */
async function softMask(lab, W, H, { sigma = 1.8, cut = 140, gain = 2.6 } = {}) {
  const raw = Buffer.from(lab.map((v) => (v ? 255 : 0)));
  const out = await sharp(raw, { raw: { width: W, height: H, channels: 1 } })
    .blur(sigma)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  for (let i = 0; i < out.length; i++) out[i] = clamp((out[i] - cut) * gain);
  return out;
}

async function save({ d, W, H }, alpha, box, file, { width, margin = 4 } = {}) {
  const left = Math.max(0, box.x0 - margin);
  const top = Math.max(0, box.y0 - margin);
  const region = {
    left,
    top,
    width: Math.min(W, box.x1 + margin) - left,
    height: Math.min(H, box.y1 + margin) - top,
  };
  const png = await sharp(d, { raw: { width: W, height: H, channels: 3 } })
    .joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } })
    .png()
    .toBuffer();
  const info = await sharp(await sharp(png).extract(region).png().toBuffer())
    .resize({ width: width ?? region.width, withoutEnlargement: true })
    .webp({ quality: 90, alphaQuality: 95, effort: 5 })
    .toFile(file);
  console.log(`${file}  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
}

const isOrange =
  ({ d }, limit) =>
  (i) =>
    d[i * 3] - d[i * 3 + 2] > limit;

/** Hero: las dos manos, sobre un plano exacto #E9A739. */
async function hands(raw, out) {
  const img = await load(join(raw, 'FOTOGRAFIAS/AMBOS-TAMAÑOS.jpg'), 2000);
  const { d, W, H } = img;
  const bg = background(
    img,
    (i) =>
      Math.abs(d[i * 3] - 0xe9) + Math.abs(d[i * 3 + 1] - 0xa7) + Math.abs(d[i * 3 + 2] - 0x39) <
      16,
  );
  for (const [name, fx, fy, width] of [
    ['mano-familiar', 0.33, 0.28, 1300],
    ['mano-mini', 0.66, 0.6, 900],
  ]) {
    const { lab, box } = component(img, (i) => !bg[i], [Math.round(W * fx), Math.round(H * fy)]);
    await save(
      img,
      await softMask(lab, W, H, { sigma: 1, cut: 120, gain: 2.4 }),
      box,
      join(out, `${name}.webp`),
      { width, margin: 0 },
    );
  }
}

/** Las dos bolsas juntas, de pie. */
async function combo(raw, out) {
  const img = await load(join(raw, 'FOTOGRAFIAS/FOTOPRODUCTOVERTICAL.JPG'), 3333);
  const bg = background(img, isOrange(img, 78));
  const { lab, box } = component(img, (i) => !bg[i], [1407, 2962]);
  await save(img, await softMask(lab, img.W, img.H), box, join(out, 'combo.webp'), { width: 1400 });
}

/** La mini de pie. Su borde derecho tapa a la grande, así que ahí va trazado a mano. */
async function mini(raw, out) {
  const img = await load(join(raw, 'FOTOGRAFIAS/FOTOPRODUCTOVERTICAL_5.JPG'), 2400);
  const k = 2400 / 900;
  const edge = [
    [640, 317],
    [643, 322],
    [648, 327],
    [655, 330.5],
    [664, 332.5],
    [676, 333],
    [684, 330],
    [690, 336],
    [760, 334],
    [860, 331],
    [960, 327.5],
    [1030, 325],
    [1045, 322],
    [1062, 300],
  ];
  const rightAt = (y) => {
    if (y <= edge[0][0]) return edge[0][1];
    for (let i = 1; i < edge.length; i++) {
      if (y <= edge[i][0]) {
        const [a, b] = edge[i - 1];
        const [c, e] = edge[i];
        return b + ((e - b) * (y - a)) / (c - a);
      }
    }
    return 0;
  };
  const bg = background(img, isOrange(img, 78));
  const inside = (i) => {
    const x = (i % img.W) / k;
    const y = ((i / img.W) | 0) / k;
    return !bg[i] && y > 638 && y < 1062 && x < rightAt(y);
  };
  const { lab, box } = component(img, inside, [480, 2400]);
  await save(img, await softMask(lab, img.W, img.H), box, join(out, 'mini.webp'));
}

/** Siete minis en fila: la misma bolsa repetida, con una sombra suave entre una y otra. */
async function pack7(_raw, out) {
  const w = 480;
  const step = 178;
  const one = await sharp(join(out, 'mini.webp')).resize({ width: w }).png().toBuffer();
  const { height: h = 0 } = await sharp(one).metadata();
  // El lienzo de la sombra es más grande para que el desenfoque no se corte en seco.
  const pad = 40;
  const silhouette = await sharp(one).extractChannel(3).toColourspace('srgb').png().toBuffer();
  const padded = await sharp({
    create: { width: w + pad * 2, height: h + pad * 2, channels: 3, background: '#000' },
  })
    .composite([{ input: silhouette, left: pad, top: pad }])
    .png()
    .toBuffer();
  const alpha = await sharp(padded).extractChannel(0).blur(12).linear(0.38).toBuffer();
  const shade = await sharp({
    create: { width: w + pad * 2, height: h + pad * 2, channels: 3, background: '#3d251c' },
  })
    .joinChannel(alpha)
    .png()
    .toBuffer();
  // De atrás hacia adelante, con una ligera diferencia de altura para que no parezca un patrón.
  const lift = [10, 0, 14, 4, 12, 2, 8];
  const layers = lift.flatMap((dy, i) => {
    const left = pad + i * step;
    const top = pad + 14 - dy;
    const bag = { input: one, left, top };
    return i === 0
      ? [bag]
      : [{ input: shade, left: left - 12 - pad, top: top - pad, blend: 'atop' }, bag];
  });
  const W = w + step * 6;
  const H = h + 14;
  const sheet = await sharp({
    create: {
      width: W + pad * 2,
      height: H + pad * 2,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(layers)
    .png()
    .toBuffer();
  const info = await sharp(sheet)
    .extract({ left: pad, top: pad, width: W, height: H })
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(join(out, 'pack-7.webp'));
  console.log(`pack-7.webp  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
}

async function scoop(raw, out) {
  const img = await load(join(raw, 'PR_BOX_SCOOP/9O4A8222.jpg'), 2400);
  const bg = background(img, isOrange(img, 122));
  const { lab, box } = component(img, (i) => !bg[i], [700, 1800]);
  const alpha = await softMask(lab, img.W, img.H, { sigma: 4.5, cut: 118, gain: 5 });
  await save(img, alpha, box, join(out, 'scoop.webp'), { width: 1200, margin: 6 });
}

/**
 * Bowl en tres capas: fondo (dibujado), cereal y frente. Así el cereal puede
 * subir por dentro sin verse a través de la loza.
 */
async function bowl(raw, out) {
  const W = 1000;
  const H = 850;
  const crop = { left: 70, top: 120, width: 824, height: 650 };
  const box = {
    x0: crop.left,
    y0: crop.top,
    x1: crop.left + crop.width,
    y1: crop.top + crop.height,
  };
  const d = await sharp(join(raw, 'FOTOGRAFIAS/FOTOPRODUCTOHORIZONTAL.JPG'))
    .rotate()
    .extract({ left: 2800, top: 2150, width: W, height: H })
    .removeAlpha()
    .raw()
    .toBuffer();
  const img = { d, W, H };
  const bg = background(img, isOrange(img, 78));
  const rim = { cx: 480, cy: 306, rx: 377, ry: 99, tilt: 0.022 };
  const midline = (x) => rim.cy + (x - rim.cx) * rim.tilt;
  const ellipse = (x, y) => ((x - rim.cx) / rim.rx) ** 2 + ((y - midline(x)) / rim.ry) ** 2;
  // Borde izquierdo de la loza, donde se junta con la bolsa de atrás.
  const side = [
    [235, 200],
    [262, 98],
    [285, 83],
    [305, 81],
    [335, 87],
    [368, 95],
    [384, 98],
    [480, 105],
    [560, 112],
    [620, 119],
    [650, 127],
    [676, 145],
    [700, 185],
    [730, 262],
    [752, 345],
    [765, 480],
  ];
  const leftAt = (y) => {
    for (let i = 1; i < side.length; i++) {
      if (y <= side[i][0]) {
        const [a, b] = side[i - 1];
        const [c, e] = side[i];
        return b + ((e - b) * (y - a)) / (c - a);
      }
    }
    return W;
  };
  const front = new Uint8Array(W * H);
  const heap = new Uint8Array(W * H);
  for (let y = 121; y < 770; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (bg[i]) continue;
      const light = 0.3 * d[i * 3] + 0.59 * d[i * 3 + 1] + 0.11 * d[i * 3 + 2];
      const low = y > midline(x);
      if (low && ellipse(x, y) >= 1 && x >= leftAt(y)) front[i] = 1;
      const inBowl = !low || ellipse(x, y) < 1.02;
      if (inBowl && x > 96 && light < 178 && !(x < 240 && y < 250 && light > 120)) heap[i] = 1;
    }
  }
  const heapSoft = await softMask(heap, W, H, { sigma: 3.2, cut: 96, gain: 4 });
  const { lab } = component(img, (i) => heapSoft[i] > 40, [480, 300]);
  for (let i = 0; i < heapSoft.length; i++) if (!lab[i]) heapSoft[i] = 0;

  await save(
    img,
    await softMask(front, W, H, { sigma: 1.1, cut: 120, gain: 2.4 }),
    box,
    join(out, 'bowl-frente.webp'),
    { margin: 0 },
  );
  await save(img, heapSoft, box, join(out, 'bowl-cereal.webp'), { margin: 0 });

  const back = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9c6c4"/><stop offset=".55" stop-color="#e4e2e2"/><stop offset="1" stop-color="#f4f4f6"/></linearGradient>
    </defs><g transform="rotate(1.26 480 306)"><ellipse cx="481" cy="306" rx="397" ry="116" fill="#eef0f5"/><ellipse cx="480" cy="306" rx="378" ry="100" fill="url(#a)"/></g></svg>`;
  const info = await sharp(Buffer.from(back))
    .extract(crop)
    .webp({ quality: 92 })
    .toFile(join(out, 'bowl-fondo.webp'));
  console.log(`bowl-fondo.webp  ${info.width}×${info.height}`);
}

/**
 * «En casa»: la foto tiene dos pares de manos sobre un plano exacto #966859.
 * Se parte en el hueco que queda entre ellas para moverlas por separado.
 */
async function home(raw, out) {
  const file = join(raw, 'FOTOGRAFIAS/BOWL-Y-EMPAQUE-EN-FONDO-CAFÉ.jpg');
  const full = await sharp(file)
    .rotate()
    .resize({ width: 1800 })
    .toBuffer({ resolveWithObject: true });
  const { width, height } = full.info;
  const cut = Math.round(height * 0.46);
  for (const [name, top, h] of [
    ['casa-bowl', 0, cut],
    ['casa-bolsa', cut, height - cut],
  ]) {
    const info = await sharp(full.data)
      .extract({ left: 0, top, width, height: h })
      .webp({ quality: 90, effort: 5 })
      .toFile(join(out, `${name}.webp`));
    console.log(`${name}.webp  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
  }
}

export async function buildCutouts(raw, out) {
  if (!existsSync(raw)) {
    console.warn(`Falta ${raw}: se conservan los recortes anteriores.`);
    return;
  }
  mkdirSync(out, { recursive: true });
  for (const step of [hands, home, combo, mini, pack7, scoop, bowl]) await step(raw, out);
  // `familiar.webp` es una composición de dos tomas del mismo paquete, hecha una sola vez.
  // Se reemplaza en cuanto haya una foto frontal de la bolsa de 300 g.
}
