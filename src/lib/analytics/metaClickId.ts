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
