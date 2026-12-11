/**
 * Nombre de la marca para el título del video ("Así va a quedar el sello de …"), sacado del
 * nombre del diseño que se carga en la app. Ese nombre a veces trae notas de taller
 * ("CABJ + Corona · otra medida 2,7 × 2 cm", "Moon (sin circulo)", "Logo Ciervo Lacre"):
 * se limpian y, si queda algo largo o dudoso, se devuelve null (el video dice "tu sello").
 */
const NOISE_WORDS = /\b(logo|lacre|sello|iniciales|alimento|version|versión|nuevo|final|otra medida)\b/gi;
const MAX_LEN = 16;

export function brandFromDesignName(name: string | null | undefined): string | null {
  let s = (name || '').trim();
  if (!s) return null;
  s = s.split(/\s[·|]\s|\s-\s/)[0]; // lo que viene después de " · " o " - " son notas
  s = s.replace(/\([^)]*\)/g, ' '); // (sin circulo)
  s = s.replace(NOISE_WORDS, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  if (!s || s.length > MAX_LEN) return null;
  if (/\d/.test(s)) return null; // medidas o códigos
  if (/[+×x]\s/.test(s) || /\bcon\b/i.test(s)) return null; // "CABJ + Corona", "CA con trazo…"
  return s;
}
