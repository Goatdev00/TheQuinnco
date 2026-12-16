/**
 * npm run media             fotos, recortes y videos
 * npm run media -- fotos    solo fotos
 * npm run media -- videos   solo videos (pide ffmpeg: FFMPEG_PATH o en el PATH)
 * npm run media -- videos besties-loop   solo ese video
 * npm run media -- recortes solo recortes con transparencia
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { buildCutouts } from './cutouts.mjs';
import { photos, videos } from './manifest.mjs';

const RAW = '_raw';
const IMG = 'src/assets/img';
const VID = 'public/media';
const FFMPEG = process.env.FFMPEG_PATH ?? 'ffmpeg';
const MB = 1024 * 1024;
const only = process.argv[2];
const runs = (step) => !only || only === step;
/** Con un nombre después del paso, solo ese archivo. */
const pick = process.argv[3];

mkdirSync(IMG, { recursive: true });
mkdirSync(VID, { recursive: true });

if (runs('fotos')) {
  for (const { name, src, width } of photos) {
    const input = join(RAW, src);
    if (!existsSync(input)) {
      console.warn(`Falta ${input}: se conserva la versión anterior de ${name}.`);
      continue;
    }
    const out = join(IMG, `${name}.webp`);
    const info = await sharp(input)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 88, effort: 5 })
      .toFile(out);
    console.log(`${name}.webp  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
  }
}

if (runs('recortes')) await buildCutouts(RAW, join(IMG, 'recortes'));

if (runs('videos')) {
  const ff = (...args) =>
    execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
  for (const { name, src, cuts, audio, maxMB, posterAt } of videos) {
    if (pick && name !== pick) continue;
    const input = join(RAW, src);
    if (!existsSync(input)) {
      console.warn(`Falta ${input}: se conserva ${name}.mp4.`);
      continue;
    }
    const out = join(VID, `${name}.mp4`);
    const v = cuts.map(([a, b], i) => `[0:v]trim=${a}:${b},setpts=PTS-STARTPTS[v${i}]`);
    const join_ = `${cuts.map((_, i) => `[v${i}]`).join('')}concat=n=${cuts.length}:v=1:a=0,scale=720:-2,fps=30,format=yuv420p[v]`;
    const graph = [...v, join_];
    if (audio) {
      const [a, b] = cuts[0];
      graph.push(`[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5:LRA=11[a]`);
    }
    // Sube el CRF hasta entrar en el peso máximo.
    for (let crf = 24; crf <= 36; crf += 2) {
      ff(
        '-i',
        input,
        '-filter_complex',
        graph.join(';'),
        '-map',
        '[v]',
        ...(audio ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '96k', '-ar', '48000'] : ['-an']),
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        String(crf),
        '-profile:v',
        'high',
        '-movflags',
        '+faststart',
        '-map_metadata',
        '-1',
        out,
      );
      const size = statSync(out).size / MB;
      console.log(`${name}.mp4  crf ${crf}  ${size.toFixed(2)} MB`);
      if (size <= maxMB) break;
    }
    const frame = join(VID, `${name}.png`);
    ff('-ss', String(posterAt), '-i', out, '-frames:v', '1', frame);
    await sharp(frame)
      .webp({ quality: 84 })
      .toFile(join(IMG, `poster-${name}.webp`));
    rmSync(frame);
  }
}
