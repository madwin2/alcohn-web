/**
 * Modo prueba: recorrer el generador, la ficha y el checkout sin crear nada de verdad.
 *
 * Se prende con `?prueba=1` en cualquier página y dura mientras la pestaña siga abierta
 * (sessionStorage); se apaga con `?prueba=0` o con «Salir» en el aviso de abajo.
 *
 * Con el modo prueba:
 * - No se crea cliente, muestra, logo subido, pedido ni comprobante (`mockupApiClient`
 *   devuelve ids de prueba y el pedido se frena con un aviso).
 * - No sale ningún evento: ni a la base (`trackEvent`), ni a GTM/GA4, ni al pixel de Meta.
 *   Cada evento se anota en el aviso de abajo para ver qué se habría mandado.
 * - Lo que solo calcula (precio, muestra, análisis del logo) funciona igual.
 */

export const TEST_MODE_KEY = 'alcohn_modo_prueba';
export const TEST_MODE_EVENT = 'alcohn-prueba';

/**
 * Corre en el <head> antes que el pixel y GTM: lee `?prueba=` y deja `window.__alcohnPrueba`,
 * así en modo prueba el pixel ni se inicializa.
 */
export const TEST_MODE_INIT_SCRIPT = `(function(){var k='${TEST_MODE_KEY}';try{var m=location.search.match(/[?&]prueba=([01])/);if(m){if(m[1]==='1')sessionStorage.setItem(k,'1');else sessionStorage.removeItem(k);}window.__alcohnPrueba=sessionStorage.getItem(k)==='1';}catch(e){window.__alcohnPrueba=false;}})();`;

type TestModeWindow = Window & { __alcohnPrueba?: boolean; __alcohnPruebaLog?: TestModeLogEntry[] };

export type TestModeLogEntry = {
  at: number;
  /** evento (base), gtm, meta, base (escritura frenada) o pedido. */
  kind: 'evento' | 'gtm' | 'meta' | 'base' | 'pedido';
  name: string;
  data?: unknown;
};

export function isTestMode(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as TestModeWindow;
  try {
    // La URL manda (también al navegar dentro del sitio sin recargar).
    const m = /[?&]prueba=([01])/.exec(window.location.search);
    if (m) {
      if (m[1] === '1') sessionStorage.setItem(TEST_MODE_KEY, '1');
      else sessionStorage.removeItem(TEST_MODE_KEY);
    }
    w.__alcohnPrueba = sessionStorage.getItem(TEST_MODE_KEY) === '1';
  } catch {
    // sessionStorage bloqueado: vale lo que dejó el script del <head>.
  }
  return w.__alcohnPrueba === true;
}

export function exitTestMode(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(TEST_MODE_KEY);
  } catch {
    // ignore
  }
  (window as TestModeWindow).__alcohnPrueba = false;
}

/** Anota lo que se habría mandado (consola + aviso del modo prueba). */
export function logTestMode(kind: TestModeLogEntry['kind'], name: string, data?: unknown): void {
  if (typeof window === 'undefined') return;
  const w = window as TestModeWindow;
  const entry: TestModeLogEntry = { at: Date.now(), kind, name, data };
  w.__alcohnPruebaLog = [...(w.__alcohnPruebaLog ?? []), entry].slice(-200);
  // eslint-disable-next-line no-console
  console.info(`[modo prueba] ${kind}: ${name}`, data ?? '');
  window.dispatchEvent(new CustomEvent(TEST_MODE_EVENT, { detail: entry }));
}

export function getTestModeLog(): TestModeLogEntry[] {
  if (typeof window === 'undefined') return [];
  return (window as TestModeWindow).__alcohnPruebaLog ?? [];
}

/** Id con forma de uuid para lo que en modo prueba no se crea (cliente, muestra). */
export function testModeId(): string {
  const hex = () => Math.floor(Math.random() * 16).toString(16);
  const part = (n: number) => Array.from({ length: n }, hex).join('');
  return `00000000-${part(4)}-4000-8000-${part(12)}`;
}
