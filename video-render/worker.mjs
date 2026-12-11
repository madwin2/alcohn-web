/**
 * Generador de videos del sello (corre en Hetzner con pm2).
 *
 * Cada ~20 s pide a Supabase el próximo pedido de `videos_pedido` (reclamar_video_pedido),
 * graba los dos MP4 con render.mjs, los sube al bucket `videos-pedido` y llama a
 * video_pedido_listo, que manda el WhatsApp diseno_vectorizado con el video. Si falla,
 * video_pedido_error lo devuelve a la cola (al tercer intento el aviso sale sin video).
 *
 * Variables:
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (obligatorias)
 *   VIDEO_WEB_BASE   web de donde se graba (por defecto https://www.alcohnsellos.com)
 *   VIDEO_POLL_MS    espera entre consultas (por defecto 20000)
 *   VIDEO_TMP_DIR    carpeta temporal (por defecto ./out)
 */

import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { renderOrderVideos } from './render.mjs';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WEB_BASE = process.env.VIDEO_WEB_BASE || 'https://www.alcohnsellos.com';
const POLL_MS = Number(process.env.VIDEO_POLL_MS) || 20_000;
const TMP_DIR = process.env.VIDEO_TMP_DIR || path.resolve('out');
const BUCKET = 'videos-pedido';

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Faltan SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

function log(...a) {
  console.log(new Date().toISOString(), '[worker]', ...a);
}

async function upload(ordenId, variant, file) {
  // Nombre con fecha: si se regenera, la URL cambia y nadie ve una copia vieja en caché.
  const key = `${ordenId}/${variant}-${Date.now()}.mp4`;
  const body = await readFile(file);
  const { error } = await supabase.storage.from(BUCKET).upload(key, body, { contentType: 'video/mp4', upsert: true });
  if (error) throw new Error(`Subida ${variant}: ${error.message}`);
  return supabase.storage.from(BUCKET).getPublicUrl(key).data.publicUrl;
}

async function processJob(job) {
  const dir = path.join(TMP_DIR, job.orden_id);
  log(`pedido ${job.orden_id}: grabando (intento ${job.intentos})`);
  try {
    const files = await renderOrderVideos({
      base: WEB_BASE,
      ordenId: job.orden_id,
      selloId: job.sello_id,
      marca: job.marca ?? undefined,
      outDir: dir,
    });
    const urlWhatsapp = await upload(job.orden_id, 'whatsapp', files.whatsapp);
    const urlCompartir = await upload(job.orden_id, 'compartir', files.compartir);
    const { error } = await supabase.rpc('video_pedido_listo', {
      p_orden_id: job.orden_id,
      p_url_whatsapp: urlWhatsapp,
      p_url_compartir: urlCompartir,
    });
    if (error) throw new Error(`video_pedido_listo: ${error.message}`);
    log(`pedido ${job.orden_id}: listo, aviso enviado`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`pedido ${job.orden_id}: falló →`, msg);
    const { error } = await supabase.rpc('video_pedido_error', { p_orden_id: job.orden_id, p_error: msg });
    if (error) log('no se pudo registrar el error:', error.message);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    log('cerrando al terminar el pedido actual…');
    stopping = true;
  });
}

log(`arrancó: web ${WEB_BASE}, cada ${POLL_MS / 1000} s`);
while (!stopping) {
  try {
    const { data, error } = await supabase.rpc('reclamar_video_pedido');
    if (error) throw new Error(error.message);
    const job = Array.isArray(data) ? data[0] : data;
    if (job?.orden_id) {
      await processJob(job);
      continue; // puede haber más en la cola
    }
  } catch (e) {
    log('error consultando la cola:', e instanceof Error ? e.message : e);
  }
  await new Promise((r) => setTimeout(r, POLL_MS));
}
process.exit(0);
