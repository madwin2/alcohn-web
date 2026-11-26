/**
 * Compara nuestras muestras con referencias hechas con IA: arriba la foto entera,
 * abajo el detalle de la marca (IA a la izquierda, nuestra a la derecha).
 *
 * Uso: npx tsx scripts/mockup-compare-ia.ts <carpetaSalida> [escena,escena] [logo.png]
 * Las referencias se leen de `muestras-prueba/referencias-ia/<escena>.webp`.
 */
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { prepareLogoForStamp } from '../src/lib/logoStampPrepare';
import { renderSceneMockup } from '../src/lib/mockupScenes/render';
import { MOCKUP_SCENES } from '../src/lib/mockupScenes/scenes';

/** Ancho del logo en las referencias (mm sobre nuestra foto) y centro del logo en la referencia. */
const REFS: Record<string, { wMm: number; cx: number; cy: number }> = {
  'jabon-artesanal': { wMm: 62, cx: 750, cy: 505 },
  'carton-gris-presion': { wMm: 124, cx: 770, cy: 483 },
  'carton-kraft-presion': { wMm: 127, cx: 772, cy: 488 },
  'cuerina-agenda': { wMm: 94, cx: 765, cy: 473 },
  'carton-gris-calor': { wMm: 125, cx: 772, cy: 485 },
  'carton-kraft-calor': { wMm: 128, cx: 770, cy: 488 },
};

async function main() {
  const outDir = process.argv[2] || 'muestras-prueba/comparacion-ia';
  const ids = process.argv[3] ? process.argv[3].split(',') : Object.keys(REFS);
  const logoPath = process.argv[4] || 'muestras-prueba/logos/tucci-bold.png';
  fs.mkdirSync(outDir, { recursive: true });
  const prepared = await prepareLogoForStamp(fs.readFileSync(logoPath));
  const meta = await sharp(prepared).metadata();
  const aspect = (meta.width ?? 1) / (meta.height ?? 1);

  for (const id of ids) {
    const ref = REFS[id];
    const scene = MOCKUP_SCENES[id];
    const refFile = path.join('muestras-prueba/referencias-ia', `${id}.webp`);
    const res = await renderSceneMockup(prepared, id, {
      exactLogoMm: { wMm: ref.wMm, hMm: ref.wMm / aspect },
      quality: 95,
    });
    // Nuestra muestra puede venir recortada (crop): se lleva a coordenadas de la foto original.
    const crop = scene.crop ?? { x: 0, y: 0 };
    const ourCx = scene.cx - crop.x;
    const ourCy = scene.cy - crop.y;
    const logoPx = ref.wMm * scene.pxPerMm;
    const cw = Math.round(logoPx * 0.62);
    const ch = Math.round(cw * 0.5);
    const detail = async (input: Buffer | string, cx: number, cy: number) => {
      const m = await sharp(input).metadata();
      const left = Math.max(0, Math.min((m.width ?? 0) - cw, Math.round(cx - logoPx / 2 - cw * 0.06)));
      const top = Math.max(0, Math.min((m.height ?? 0) - ch, Math.round(cy - ch / 2)));
      return sharp(input).extract({ left, top, width: cw, height: ch }).resize(900, 450).toBuffer();
    };
    const full = (input: Buffer | string) => sharp(input).resize(900, 600, { fit: 'cover' }).toBuffer();
    const [aFull, bFull, aDet, bDet] = await Promise.all([
      full(refFile),
      full(res.buffer),
      detail(refFile, ref.cx, ref.cy),
      detail(res.buffer, ourCx, ourCy),
    ]);
    const file = path.join(outDir, `${id}.jpg`);
    await sharp({ create: { width: 1800, height: 1050, channels: 3, background: '#222' } })
      .composite([
        { input: aFull, left: 0, top: 0 },
        { input: bFull, left: 900, top: 0 },
        { input: aDet, left: 0, top: 600 },
        { input: bDet, left: 900, top: 600 },
      ])
      .jpeg({ quality: 88 })
      .toFile(file);
    console.log(file);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
