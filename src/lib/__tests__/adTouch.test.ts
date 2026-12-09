import { describe, expect, it } from 'vitest';
import { readAdTouchFromRequest } from '../analytics/adTouch';

const NOW = new Date('2026-12-03T13:37:00.000Z');
const API = 'https://www.alcohnsellos.com/api/mockups/solicitudes';
const PAGE =
  'https://www.alcohnsellos.com/buy?mode=custom&utm_source=ig&utm_medium=paid&utm_campaign=video-usos&utm_content=buy-20s&fbclid=PAZabc123';

function req(headers: Record<string, string>) {
  return new Request(API, { method: 'POST', headers });
}

const consent = (marketing: boolean) =>
  `alcohn_cookie_consent_v2=${encodeURIComponent(JSON.stringify({ analytics: true, marketing }))}`;

describe('readAdTouchFromRequest', () => {
  it('guarda UTM de la página y el clic de la cookie', () => {
    const r = readAdTouchFromRequest(
      req({ referer: PAGE, cookie: '_fbc=fb.1.1764200000000.PAZabc123', 'user-agent': 'UA' }),
      NOW
    );
    expect(r).toMatchObject({
      utm_source: 'ig',
      utm_medium: 'paid',
      utm_campaign: 'video-usos',
      utm_content: 'buy-20s',
      meta_fbc: 'fb.1.1764200000000.PAZabc123',
      meta_ua: 'UA',
      atribucion_capturada_at: NOW.toISOString(),
    });
  });

  it('sin cookie _fbc arma el clic desde el fbclid de la página', () => {
    const r = readAdTouchFromRequest(req({ referer: PAGE, 'user-agent': 'UA' }), NOW);
    expect(r.meta_fbc).toBe(`fb.1.${NOW.getTime()}.PAZabc123`);
  });

  it('rechazó marketing: guarda UTM pero no clic, IP ni navegador', () => {
    const r = readAdTouchFromRequest(
      req({ referer: PAGE, cookie: consent(false), 'user-agent': 'UA', 'x-forwarded-for': '1.2.3.4' }),
      NOW
    );
    expect(r.utm_content).toBe('buy-20s');
    expect(r.meta_fbc).toBeUndefined();
    expect(r.meta_ip).toBeUndefined();
    expect(r.meta_ua).toBeUndefined();
  });

  it('ignora referers de otros sitios', () => {
    const r = readAdTouchFromRequest(req({ referer: 'https://evil.example/?utm_source=x&fbclid=y' }), NOW);
    expect(r.utm_source).toBeUndefined();
    expect(r.meta_fbc).toBeUndefined();
  });

  it('página sin UTM (vino por la home): usa las UTM guardadas en la cookie', () => {
    const saved = encodeURIComponent(
      JSON.stringify({ ts: Date.parse('2026-12-02T10:00:00.000Z'), utm_source: 'ig', utm_medium: 'paid', utm_campaign: 'video-usos', utm_content: 'home-20s' })
    );
    const r = readAdTouchFromRequest(
      req({ referer: 'https://www.alcohnsellos.com/buy?mode=custom', cookie: `alcohn_utm=${saved}`, 'user-agent': 'UA' }),
      NOW
    );
    expect(r).toMatchObject({
      utm_medium: 'paid',
      utm_content: 'home-20s',
      utm_desde: 'cookie',
      utm_visita_at: '2026-12-02T10:00:00.000Z',
    });
  });

  it('la página con UTM gana sobre la cookie', () => {
    const saved = encodeURIComponent(JSON.stringify({ ts: 1, utm_source: 'fb', utm_content: 'viejo' }));
    const r = readAdTouchFromRequest(req({ referer: PAGE, cookie: `alcohn_utm=${saved}`, 'user-agent': 'UA' }), NOW);
    expect(r.utm_content).toBe('buy-20s');
    expect(r.utm_desde).toBe('pagina');
  });

  it('rechazó marketing: no usa la cookie de UTM', () => {
    const saved = encodeURIComponent(JSON.stringify({ ts: 1, utm_source: 'ig', utm_content: 'home-20s' }));
    const r = readAdTouchFromRequest(
      req({ referer: 'https://www.alcohnsellos.com/buy', cookie: `alcohn_utm=${saved}; ${consent(false)}` }),
      NOW
    );
    expect(r.utm_content).toBeUndefined();
  });

  it('sin nada que guardar devuelve objeto vacío', () => {
    expect(readAdTouchFromRequest(req({}), NOW)).toEqual({});
  });
});
