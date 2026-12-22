/**
 * Los vectores salen de Illustrator, que exporta también las capas apagadas (`display: none`):
 * cuando un pedido tiene varios sellos, el archivo de uno suele traer ocultos los diseños de
 * los otros. `SVGLoader` no mira `display`, así que hay que sacarlos antes de armar el 3D.
 */

type DisplayRule = { selector: string; hidden: boolean };

/** Reglas de una hoja de estilos que tocan `display`, en orden. */
export function displayRules(css: string): DisplayRule[] {
  const rules: DisplayRule[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!\[CDATA\[|\]\]>/g, '');
  for (const [, selectors, body] of Array.from(clean.matchAll(/([^{}]+)\{([^{}]*)\}/g))) {
    const display = displayOf(body);
    if (display === null) continue;
    for (const selector of selectors.split(',')) {
      if (selector.trim()) rules.push({ selector: selector.trim(), hidden: display === 'none' });
    }
  }
  return rules;
}

/** Valor de `display` en una lista de declaraciones (`a: b; c: d`), o null si no está. */
export function displayOf(declarations: string): string | null {
  const all = Array.from(declarations.matchAll(/(?:^|;)\s*display\s*:\s*([a-z-]+)/gi));
  return all.length > 0 ? all[all.length - 1][1].toLowerCase() : null;
}

/** El SVG sin los elementos con `display: none` (por clase, estilo en línea o atributo). */
export function stripHiddenSvg(svgText: string): string {
  if (!/display\s*[:=]\s*["']?\s*none/i.test(svgText)) return svgText;
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return svgText;

  const css = Array.from(doc.getElementsByTagName('style'), (s) => s.textContent ?? '').join('\n');
  const rules = displayRules(css);
  const matches = (el: Element, selector: string) => {
    try {
      return el.matches(selector);
    } catch {
      return false; // selector que el navegador no entiende
    }
  };
  // Prioridad: estilo en línea, después las clases (gana la última), después el atributo.
  const isHidden = (el: Element) => {
    const inline = displayOf(el.getAttribute('style') ?? '');
    if (inline !== null) return inline === 'none';
    const rule = rules.filter((r) => matches(el, r.selector)).pop();
    return rule ? rule.hidden : el.getAttribute('display') === 'none';
  };
  for (const el of Array.from(doc.documentElement.querySelectorAll('*'))) if (isHidden(el)) el.remove();
  return new XMLSerializer().serializeToString(doc);
}
