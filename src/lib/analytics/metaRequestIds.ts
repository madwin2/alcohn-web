/**
 * Lee del request lo que Meta usa para reconocer al comprador y al anuncio, para guardarlo en
 * la orden (`notas_web`). Alcohn AI (edge `meta-conversion`) lo manda con el Purchase por la
 * API de Conversiones al confirmar el pago:
 * - `_fbc`: clic del anuncio (lo crea el píxel o `captureMetaClickId`).
 * - `_fbp`: navegador (lo crea el píxel).
 * - IP y user agent de quien hace el pedido.
 *
 * Criterio opt-out del sitio: se guarda salvo que la persona haya rechazado marketing
 * en el aviso de cookies.
 */

const CONSENT_COOKIE_KEY = 'alcohn_cookie_consent_v2';

function readCookie(cookieHeader: string, name: string): string | null {
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.split('=');
    if (rawKey?.trim() === name) {
      const value = rest.join('=').trim();
      if (!value) return null;
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

function marketingRejected(cookieHeader: string): boolean {
  const raw = readCookie(cookieHeader, CONSENT_COOKIE_KEY);
  if (!raw) return false;
  try {
    return (JSON.parse(raw) as { marketing?: unknown }).marketing === false;
  } catch {
    return false;
  }
}

/** `fb.<n>.<timestamp>.<valor>`: formato de `_fbc` y `_fbp`. */
function validMetaCookie(value: string | null): string | null {
  if (!value) return null;
  const v = value.trim();
  return /^fb\.\d+\.\d+\..+/.test(v) && v.length <= 500 ? v : null;
}

function clientIp(req: Request): string | null {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || req.headers.get('x-real-ip')?.trim() || '';
  return ip && ip.length <= 64 ? ip : null;
}

export function readMetaIdsFromRequest(req: Request): {
  meta_fbc?: string;
  meta_fbp?: string;
  meta_ip?: string;
  meta_ua?: string;
} {
  const cookieHeader = req.headers.get('cookie') ?? '';
  if (marketingRejected(cookieHeader)) return {};

  const fbc = validMetaCookie(readCookie(cookieHeader, '_fbc'));
  const fbp = validMetaCookie(readCookie(cookieHeader, '_fbp'));
  const ip = clientIp(req);
  const ua = req.headers.get('user-agent')?.trim().slice(0, 500) || null;

  return {
    ...(fbc ? { meta_fbc: fbc } : {}),
    ...(fbp ? { meta_fbp: fbp } : {}),
    ...(ip ? { meta_ip: ip } : {}),
    ...(ua ? { meta_ua: ua } : {}),
  };
}
