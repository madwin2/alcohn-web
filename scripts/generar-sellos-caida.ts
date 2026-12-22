/**
 * Arma los paquetes de diseños para la caída de sellos de la home (StampRain).
 *
 * Toma de la base los vectores de sellos YA FABRICADOS (estado "Hecho"), descarta los que no
 * sirven (demasiado pesados, vacíos, con datos personales en el nombre, o en la lista de
 * excluidos), simplifica las curvas a lo que se ve en pantalla y guarda paquetes chicos en
 * public/data/sellos-caida/. Los archivos no llevan nombre del cliente ni id: solo el dibujo.
 *
 * Ejecutar: npm run sellos:caida
 * Para sacar un diseño: agregar su id (los primeros 8 caracteres) a
 * scripts/sellos-caida-excluidos.txt y volver a correrlo.
 * Para revisar: deja una hoja con todos los diseños y su id en reports/sellos-caida/ (no se publica).
 */
import fs from 'fs';
import path from 'path';
import { JSDOM } from 'jsdom';
import { createClient } from '@supabase/supabase-js';
import * as THREE from 'three';

for (const file of ['.env', '.env.local']) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
class NoWebSocket {}
const supabase = createClient(url, key, {
  auth: { persistSession: false },
  realtime: { transport: NoWebSocket as never },
});

const dom = new JSDOM('');
Object.assign(globalThis, { DOMParser: dom.window.DOMParser, XMLSerializer: dom.window.XMLSerializer });

const OUT = 'public/data/sellos-caida';
const REVIEW = 'reports/sellos-caida';
const CACHE = path.join(REVIEW, 'svg');
const EXCLUDED = 'scripts/sellos-caida-excluidos.txt';
/** Diseños por paquete, y cuántos diseños como máximo (los más nuevos). */
const PACK = 40;
const MAX_DESIGNS = 350;
/** Tolerancia de simplificación (mm) y tope de puntos por diseño. */
const TOLERANCE = 0.07;
const MAX_POINTS = 700;
/** Las coordenadas se guardan como enteros en centésimas de mm. */
const Q = 100;

type Row = {
  id: string;
  diseno: string | null;
  tipo: string | null;
  ancho_real: number | null;
  largo_real: number | null;
  ancho_fabricacion_mm: number | null;
  largo_fabricacion_mm: number | null;
  archivo_vector_preview: string;
};

/** Diseño listo: `s` = formas; cada forma = [contorno, hueco, hueco…]; cada contorno = [x, y, x, y…]. */
type Packed = { w: number; h: number; r?: 1; s: number[][][] };
type Ready = Packed & { id: string; name: string; points: number };

/** Douglas-Peucker sobre un contorno cerrado. */
function simplify(points: THREE.Vector2[], tol: number): THREE.Vector2[] {
  const pts = points.filter((p, i) => i === 0 || p.distanceTo(points[i - 1]) > 1e-4);
  if (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-4) pts.pop();
  if (pts.length < 4) return pts;
  let far = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(pts[0]) > pts[far].distanceTo(pts[0])) far = i;
  const run = (a: THREE.Vector2[]): THREE.Vector2[] => {
    if (a.length < 3) return a;
    const [p, q] = [a[0], a[a.length - 1]];
    const d = q.clone().sub(p);
    const len = d.length() || 1e-9;
    let best = 0;
    let at = 0;
    for (let i = 1; i < a.length - 1; i++) {
      const e = Math.abs((a[i].x - p.x) * d.y - (a[i].y - p.y) * d.x) / len;
      if (e > best) [best, at] = [e, i];
    }
    if (best <= tol) return [p, q];
    return [...run(a.slice(0, at + 1)).slice(0, -1), ...run(a.slice(at))];
  };
  const first = run(pts.slice(0, far + 1));
  const second = run([...pts.slice(far), pts[0]]);
  return [...first.slice(0, -1), ...second.slice(0, -1)];
}

const area = (p: THREE.Vector2[]) => Math.abs(THREE.ShapeUtils.area(p));

async function main() {
  const { createSvgShapes } = await import('../src/components/three/alcohnLogoShape');
  fs.mkdirSync(CACHE, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  const excluded = new Set(
    (fs.existsSync(EXCLUDED) ? fs.readFileSync(EXCLUDED, 'utf8') : '')
      .split(/\r?\n/)
      .map((l) => l.split('#')[0].trim())
      .filter(Boolean)
  );

  const { data, error } = await supabase
    .from('sellos')
    .select('id, diseno, tipo, ancho_real, largo_real, ancho_fabricacion_mm, largo_fabricacion_mm, archivo_vector_preview')
    .eq('item_type', 'SELLO')
    .eq('estado_fabricacion', 'Hecho')
    .in('tipo', ['Clasico', '3mm', 'Lacre'])
    .ilike('archivo_vector_preview', '%.svg%')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  const rows = (data ?? []) as Row[];

  const why: Record<string, number> = {};
  const skip = (reason: string) => void (why[reason] = (why[reason] ?? 0) + 1);
  const seen = new Set<string>();
  const ready: Ready[] = [];

  const load = async (row: Row) => {
    const file = path.join(CACHE, `${row.id}.svg`);
    if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
    if (!row.archivo_vector_preview.startsWith(`${url}/storage/`)) return null;
    const res = await fetch(row.archivo_vector_preview);
    if (!res.ok) return null;
    const text = await res.text();
    fs.writeFileSync(file, text);
    return text;
  };
  const texts = new Map<string, string | null>();
  for (let i = 0; i < rows.length; i += 12) {
    await Promise.all(
      rows.slice(i, i + 12).map(async (r) => texts.set(r.id, await load(r).catch(() => null)))
    );
  }

  for (const row of rows) {
    const id = row.id.slice(0, 8);
    const name = (row.diseno ?? '').trim();
    if (excluded.has(id)) { skip('excluido a mano'); continue; }
    const svg = texts.get(row.id);
    if (!svg) { skip('sin archivo'); continue; }
    if (svg.length > 600_000) { skip('archivo muy pesado'); continue; }
    const fab = Math.max(Number(row.ancho_fabricacion_mm) || 0, Number(row.largo_fabricacion_mm) || 0);
    const real = Math.max(Number(row.ancho_real) || 0, Number(row.largo_real) || 0) * 10;
    const mm = Math.min(70, Math.max(18, fab || real || 40));
    // Espejado, como en la cara del sello real.
    const logo = createSvgShapes(svg, { longSide: mm, yUp: true, mirror: true });
    if (!logo) { skip('sin formas'); continue; }

    let points = 0;
    let filled = 0;
    const s: number[][][] = [];
    for (const shape of logo.shapes) {
      const outer = simplify(shape.getPoints(), TOLERANCE);
      if (outer.length < 3 || area(outer) < 0.06) continue;
      const rings = [outer, ...shape.holes.map((h) => simplify(h.getPoints(), TOLERANCE)).filter((h) => h.length >= 3 && area(h) >= 0.05)];
      filled += area(outer) - rings.slice(1).reduce((a, h) => a + area(h), 0);
      points += rings.reduce((n, r) => n + r.length, 0);
      s.push(rings.map((r) => r.flatMap((p) => [Math.round(p.x * Q), Math.round(p.y * Q)])));
    }
    if (s.length === 0) { skip('sin formas'); continue; }
    if (points > MAX_POINTS) { skip('demasiado detalle'); continue; }
    const cover = filled / (logo.width * logo.height);
    if (cover > 0.92 || cover < 0.04) { skip('casi liso o casi vacío'); continue; }
    // El mismo dibujo en otra medida o repetido en otro pedido: una sola vez.
    const print = `${s.length}|${points}|${(logo.width / logo.height).toFixed(2)}`;
    if (seen.has(print)) { skip('repetido'); continue; }
    seen.add(print);
    ready.push({ id, name, points, w: Math.round(logo.width * 10) / 10, h: Math.round(logo.height * 10) / 10, ...(row.tipo === 'Lacre' ? { r: 1 as const } : {}), s });
  }

  const used = ready.slice(0, MAX_DESIGNS);
  // Se reparten salteados: cada paquete queda variado en época, medida y forma.
  const packs = Math.ceil(used.length / PACK);
  for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
  let bytes = 0;
  for (let k = 0; k < packs; k++) {
    const pack = used.filter((_, i) => i % packs === k).map(({ w, h, r, s }): Packed => ({ w, h, ...(r ? { r } : {}), s }));
    const json = JSON.stringify(pack);
    bytes += json.length;
    fs.writeFileSync(path.join(OUT, `${k}.json`), json);
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ packs, size: PACK, total: used.length }));

  // Hoja de revisión (al derecho, con nombre e id).
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const cells = used.map((d) => {
    const paths = d.s.map((rings) => rings.map((r) => {
      let p = '';
      for (let i = 0; i < r.length; i += 2) p += `${i ? 'L' : 'M'}${-r[i]} ${-r[i + 1]}`;
      return `${p}Z`;
    }).join('')).join('');
    return `<figure><svg viewBox="${-d.w * 50} ${-d.h * 50} ${d.w * 100} ${d.h * 100}"><path fill-rule="evenodd" d="${paths}"/></svg><figcaption>${d.id}<br>${esc(d.name)}</figcaption></figure>`;
  });
  fs.writeFileSync(
    path.join(REVIEW, 'revision.html'),
    `<!doctype html><meta charset="utf-8"><title>Sellos de la caída</title><style>body{font:11px sans-serif;display:grid;grid-template-columns:repeat(12,1fr);gap:6px;margin:8px}figure{margin:0;border:1px solid #ccc;padding:5px;overflow:hidden}svg{width:100%;height:80px}</style>${cells.join('')}`
  );
  console.log(`${rows.length} fabricados con vector → ${ready.length} sirven, ${used.length} usados en ${packs} paquetes (${Math.round(bytes / 1024)} KB)`);
  console.log('Descartados:', why);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
