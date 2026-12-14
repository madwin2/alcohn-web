/**
 * Graba los dos videos 9:16 del sello de un pedido (A: WhatsApp, B: para compartir).
 *
 * Abre `/render/video-pedido/{orden}` de la web en Chrome sin pantalla, recorre los cuadros con
 * `window.__reel.setFrame(n)`, captura cada uno a 1080 × 1920 y se los pasa a ffmpeg (H.264,
 * apto Instagram y WhatsApp). `?prueba=1` apaga el pixel y GTM de la web.
 *
 * Uso suelto:
 *   node render.mjs --orden <uuid> [--base https://www.alcohnsellos.com] [--sello <uuid>] [--marca "Ossira"] [--out ./out]
 */

import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import puppeteer from 'puppeteer';

export const VARIANTS = ['whatsapp', 'compartir'];

const CHROME_ARGS = [
  '--no-sandbox',
  '--disable-dev-shm-usage',
  // WebGL sin placa de video (servidor): ANGLE sobre SwiftShader.
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--hide-scrollbars',
  '--mute-audio',
];

function log(...a) {
  console.log(new Date().toISOString(), '[video]', ...a);
}

/** Pasa los cuadros JPEG a ffmpeg y devuelve una función para escribir y otra para cerrar. */
function startEncoder(outFile, fps) {
  const ff = spawn(
    ffmpegPath,
    [
      '-y',
      '-loglevel', 'error',
      '-f', 'image2pipe',
      '-framerate', String(fps),
      '-c:v', 'mjpeg',
      '-i', '-',
      // Pista de audio muda: algunas apps tratan raro los videos sin audio.
      '-f', 'lavfi',
      '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
      '-shortest',
      '-c:v', 'libx264',
      '-preset', 'slow',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-profile:v', 'high',
      '-c:a', 'aac',
      '-b:a', '96k',
      '-movflags', '+faststart',
      outFile,
    ],
    { stdio: ['pipe', 'inherit', 'pipe'] },
  );
  let stderr = '';
  ff.stderr.on('data', (d) => (stderr += d));
  const done = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg salió con ${code}: ${stderr.trim()}`))));
  });
  let pipeError = null;
  ff.stdin.on('error', (e) => (pipeError = e));
  return {
    write: (buf) =>
      new Promise((resolve, reject) => {
        if (pipeError) return reject(pipeError);
        if (ff.stdin.write(buf)) resolve();
        else ff.stdin.once('drain', resolve);
      }),
    end: async () => {
      ff.stdin.end();
      await done;
    },
  };
}

/**
 * Graba A y B en una sola pasada: por cada cuadro el 3D se dibuja una vez y se captura con el
 * texto de cada versión (cambiar de versión no vuelve a dibujar el 3D).
 */
async function renderBoth(browser, { base, ordenId, selloId, marca, outDir }) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 360, height: 640, deviceScaleFactor: 3 });
    const url = new URL(`/render/video-pedido/${ordenId}`, base);
    url.searchParams.set('v', VARIANTS[0]);
    url.searchParams.set('prueba', '1');
    if (selloId) url.searchParams.set('sello', selloId);
    if (marca !== undefined && marca !== null) url.searchParams.set('marca', marca);

    page.on('pageerror', (e) => log('error en la página:', e.message));
    // Solo el HTML: después se espera a que la escena avise que está lista. Esperar a que la red
    // quede quieta (networkidle) cortaba a los 120 s en producción por pedidos que no terminan.
    const res = await page.goto(url.toString(), { waitUntil: 'domcontentloaded', timeout: 120_000 });
    if (!res || !res.ok()) throw new Error(`La página de render respondió ${res ? res.status() : 'sin respuesta'} (${url})`);

    await page.waitForFunction(() => window.__reel && (window.__reel.ready || window.__reel.error), { timeout: 180_000, polling: 250 });
    const info = await page.evaluate(() => ({ error: window.__reel.error, fps: window.__reel.fps, frames: window.__reel.frames }));
    if (info.error) throw new Error(`La escena no cargó: ${info.error}`);

    const stage = await page.$('#reel-stage');
    const clip = await stage.boundingBox();
    const out = {};
    const encoders = {};
    for (const v of VARIANTS) {
      out[v] = path.join(outDir, `${v}.mp4`);
      encoders[v] = startEncoder(out[v], info.fps);
    }
    const t0 = Date.now();
    for (let n = 0; n < info.frames; n += 1) {
      for (const v of VARIANTS) {
        await page.evaluate((f, variant) => window.__reel.setFrame(f, variant), n, v);
        const jpg = await page.screenshot({ type: 'jpeg', quality: 95, clip, captureBeyondViewport: false });
        await encoders[v].write(jpg);
      }
      if (n % 30 === 0) log(`cuadro ${n}/${info.frames} (${Math.round((Date.now() - t0) / 1000)} s)`);
    }
    for (const v of VARIANTS) await encoders[v].end();
    log(`listo en ${Math.round((Date.now() - t0) / 1000)} s → ${outDir}`);
    return out;
  } finally {
    await page.close().catch(() => {});
  }
}

/** Graba A y B para un pedido. Devuelve { whatsapp, compartir } con las rutas de los MP4. */
export async function renderOrderVideos({ base, ordenId, selloId = null, marca = undefined, outDir }) {
  await mkdir(outDir, { recursive: true });
  const browser = await puppeteer.launch({ headless: true, args: CHROME_ARGS });
  try {
    return await renderBoth(browser, { base, ordenId, selloId, marca, outDir });
  } finally {
    await browser.close().catch(() => {});
  }
}

const isMain = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { values } = parseArgs({
    options: {
      orden: { type: 'string' },
      base: { type: 'string', default: 'https://www.alcohnsellos.com' },
      sello: { type: 'string' },
      marca: { type: 'string' },
      out: { type: 'string', default: './out' },
    },
  });
  if (!values.orden) {
    console.error('Falta --orden <uuid>');
    process.exit(1);
  }
  renderOrderVideos({
    base: values.base,
    ordenId: values.orden,
    selloId: values.sello ?? null,
    marca: values.marca,
    outDir: path.join(values.out, values.orden),
  })
    .then((r) => log('videos:', r))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
