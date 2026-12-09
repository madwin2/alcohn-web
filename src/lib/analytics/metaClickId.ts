'use client';

import { isMarketingAllowed } from './cookies';

/**
 * Guarda el clic del anuncio de Meta (`fbclid`) en la cookie `_fbc`, con el formato de Meta
 * (`fb.1.<ms>.<fbclid>`). El píxel hace lo mismo, pero si tarda o lo bloquean el clic se
 * pierde; con la cookie propia el servidor puede mandarlo con la compra (API de Conversiones).
 *
 * Criterio opt-out del sitio: se guarda salvo que la persona haya rechazado marketing.
 */
const FBC_COOKIE = '_fbc';
const NINETY_DAYS_SECONDS = 60 * 60 * 24 * 90;

function readCookie(name: string): string | null {
  const chunk = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return chunk ? decodeURIComponent(chunk.slice(name.length + 1)) : null;
}

function cookieDomain(): string {
  const host = window.location.hostname;
  return host.endsWith('alcohnsellos.com') ? '; domain=.alcohnsellos.com' : '';
}

/**
 * Guarda las UTM de la visita que llegó desde una campaña (cookie `alcohn_utm`, 7 días), para no
 * perderlas cuando la persona navega dentro del sitio (p. ej. entra por la home y después arma la
 * muestra en /buy, donde la URL ya no tiene UTM). La lee el servidor al crear la muestra
 * (`readAdTouchFromRequest`). Mismo criterio que `_fbc`: salvo que haya rechazado marketing.
 */
export const UTM_COOKIE = 'alcohn_utm';
const SEVEN_DAYS_SECONDS = 60 * 60 * 24 * 7;
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

export function captureCampaignUtms(): void {
  if (typeof window === 'undefined') return;
  try {
    const params = new URL(window.location.href).searchParams;
    if (!params.get('utm_source') && !params.get('utm_campaign')) return;
    if (!isMarketingAllowed()) return;
    const data: Record<string, string | number> = { ts: Date.now() };
    for (const key of UTM_KEYS) {
      const v = params.get(key)?.trim();
      if (v) data[key] = v.slice(0, 200);
    }
    document.cookie = `${UTM_COOKIE}=${encodeURIComponent(JSON.stringify(data))}; path=/; max-age=${SEVEN_DAYS_SECONDS}; samesite=lax${cookieDomain()}`;
  } catch {
    // Cookies bloqueadas: se pierde solo la atribución de esta visita.
  }
}

export function captureMetaClickId(): void {
  if (typeof window === 'undefined') return;
  try {
    const fbclid = new URL(window.location.href).searchParams.get('fbclid')?.trim();
    if (!fbclid || !isMarketingAllowed()) return;

    // Mismo clic ya guardado (por el píxel o por nosotros): no se toca, para no cambiar la fecha.
    const existing = readCookie(FBC_COOKIE);
    if (existing && existing.split('.').slice(3).join('.') === fbclid) return;

    const value = `fb.1.${Date.now()}.${fbclid}`;
    document.cookie = `${FBC_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${NINETY_DAYS_SECONDS}; samesite=lax${cookieDomain()}`;
  } catch {
    // Cookies bloqueadas o URL rara: no se mide el clic, el resto sigue igual.
  }
}
