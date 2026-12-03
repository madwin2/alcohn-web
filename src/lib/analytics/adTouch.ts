/**
 * De qué anuncio vino la persona, para guardarlo en la muestra (`mockup_solicitudes.metadata_web`).
 *
 * Muchas ventas empiezan con una muestra en la web y se cierran por WhatsApp días después.
 * Sin esto, la muestra no sabe qué anuncio la trajo y la venta queda sin atribuir
 * (ver `reportes/Atribucion_ventas_escenarios_2026-12.md`).
 *
 * - UTM de la página desde la que se armó la muestra (`Referer`, mismo sitio). Son datos de
 *   campaña, igual que los que ya guarda la analítica.
 * - Clic del anuncio (`_fbc`), `_fbp`, IP y navegador: los mismos que guarda el checkout
 *   (`readMetaIdsFromRequest`), con el mismo criterio de cookies. Si no hay cookie `_fbc` pero la
 *   página tiene `fbclid` (píxel bloqueado o lento), se arma con el formato de Meta.
 */

import { readMetaIdsFromRequest } from './metaRequestIds';

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

export type AdTouch = {
  atribucion_capturada_at?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  meta_fbc?: string;
  meta_fbp?: string;
  meta_ip?: string;
  meta_ua?: string;
};

function sameSiteReferer(req: Request): URL | null {
  const raw = req.headers.get('referer');
  if (!raw) return null;
  try {
    const ref = new URL(raw);
    const own = new URL(req.url);
    const strip = (h: string) => h.replace(/^www\./, '');
    return strip(ref.hostname) === strip(own.hostname) ? ref : null;
  } catch {
    return null;
  }
}

export function readAdTouchFromRequest(req: Request, now: Date = new Date()): AdTouch {
  const touch: AdTouch = {};
  const ref = sameSiteReferer(req);

  if (ref) {
    for (const key of UTM_KEYS) {
      const v = ref.searchParams.get(key)?.trim();
      if (v) touch[key] = v.slice(0, 200);
    }
  }

  const ids = readMetaIdsFromRequest(req);
  Object.assign(touch, ids);

  // Sin cookie `_fbc` pero con fbclid en la página: solo si no rechazó marketing
  // (readMetaIdsFromRequest devuelve {} en ese caso, sin meta_ua ni meta_ip).
  const consented = Object.keys(ids).length > 0;
  const fbclid = ref?.searchParams.get('fbclid')?.trim();
  if (!touch.meta_fbc && consented && fbclid && fbclid.length <= 400) {
    touch.meta_fbc = `fb.1.${now.getTime()}.${fbclid}`;
  }

  if (Object.keys(touch).length > 0) touch.atribucion_capturada_at = now.toISOString();
  return touch;
}
