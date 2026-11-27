import { describe, expect, it } from 'vitest';
import { readMetaIdsFromRequest } from '../analytics/metaRequestIds';

function req(headers: Record<string, string>) {
  return new Request('https://www.alcohnsellos.com/api/checkout/intent', { headers });
}

const consent = (marketing: boolean) =>
  `alcohn_cookie_consent_v2=${encodeURIComponent(
    JSON.stringify({ analytics: true, marketing, updatedAt: '2026-11-27T00:00:00.000Z' })
  )}`;

describe('readMetaIdsFromRequest', () => {
  const base = {
    cookie: '_fbc=fb.1.1764200000000.IwAR123abc; _fbp=fb.1.1764100000000.987654321',
    'x-forwarded-for': '190.10.20.30, 10.0.0.1',
    'user-agent': 'Mozilla/5.0 (iPhone)',
  };

  it('sin elección de cookies (opt-out): guarda todo', () => {
    expect(readMetaIdsFromRequest(req(base))).toEqual({
      meta_fbc: 'fb.1.1764200000000.IwAR123abc',
      meta_fbp: 'fb.1.1764100000000.987654321',
      meta_ip: '190.10.20.30',
      meta_ua: 'Mozilla/5.0 (iPhone)',
    });
  });

  it('aceptó marketing: guarda todo', () => {
    const r = readMetaIdsFromRequest(req({ ...base, cookie: `${base.cookie}; ${consent(true)}` }));
    expect(r.meta_fbc).toBe('fb.1.1764200000000.IwAR123abc');
  });

  it('rechazó marketing: no guarda nada', () => {
    expect(
      readMetaIdsFromRequest(req({ ...base, cookie: `${base.cookie}; ${consent(false)}` }))
    ).toEqual({});
  });

  it('ignora cookies con formato inválido', () => {
    const r = readMetaIdsFromRequest(req({ ...base, cookie: '_fbc=basura; _fbp=fb.1.x' }));
    expect(r.meta_fbc).toBeUndefined();
    expect(r.meta_fbp).toBeUndefined();
    expect(r.meta_ip).toBe('190.10.20.30');
  });
});
