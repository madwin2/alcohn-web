import * as THREE from 'three';

/*
 * Sello de bronce liviano para la caída de la home: un solo mesh por sello, con el color y la
 * rugosidad de cada zona en los vértices (cara pulida, flanco, fondo fresado, bloque). Así hay
 * cientos de sellos distintos con un único material. 1 unidad = 10 mm. La cara mira a +Z.
 * El modelo detallado (rosca, grabado, texturas por pieza) sigue siendo BronzeStamp3D.
 */

/** Diseño de public/data/sellos-caida (lo arma scripts/generar-sellos-caida.ts). Medidas en mm. */
export type PackedDesign = {
  w: number;
  h: number;
  /** Lacre: cabezal redondo con el diseño en bajorrelieve. */
  r?: 1;
  /** Formas → contornos (el primero es el exterior) → x, y, x, y… en centésimas de mm. */
  s: number[][][];
};

export type RainStamp = {
  geometry: THREE.BufferGeometry;
  /** Medias medidas de la pieza. */
  hx: number;
  hy: number;
  hz: number;
  round: boolean;
};

const HALF_Z = 0.45; // bloque de 6 mm + relieve de 3 mm
const RELIEF = 0.3;
const LACRE_DEPTH = 0.08;
const MARGIN = 0.17;
const FLANK = 0.07; // cuánto se abre el pie del relieve (fresa cónica)
const CHAMFER = 0.035;

const c = (hex: string) => new THREE.Color(hex);
const FACE = c('#eabf6c');
const FLANK_TOP = c('#d8ae60');
const FLANK_FOOT = c('#4b3617');
const FLOOR = c('#9a7738');
const SIDE = c('#cda456');
const EDGE = c('#ecc67c');
const BACK = c('#be964b');

type Zone = { color: THREE.Color; rough: number };
const Z = {
  face: { color: FACE, rough: 0.48 },
  flankTop: { color: FLANK_TOP, rough: 0.42 },
  flankFoot: { color: FLANK_FOOT, rough: 0.7 },
  floor: { color: FLOOR, rough: 0.66 },
  side: { color: SIDE, rough: 0.55 },
  edge: { color: EDGE, rough: 0.42 },
  back: { color: BACK, rough: 0.5 },
} satisfies Record<string, Zone>;

class Builder {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  rough: number[] = [];
  uv: number[] = [];
  index: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, zone: Zone, u: number, w: number) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(zone.color.r, zone.color.g, zone.color.b);
    this.rough.push(zone.rough);
    this.uv.push(u / 5, w / 5);
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, d: number, e: number) {
    this.index.push(a, b, d, a, d, e);
  }
  /** Relleno plano de un contorno con huecos, mirando a ±Z. */
  fill(outer: THREE.Vector2[], holes: THREE.Vector2[][], z: number, dir: 1 | -1, zone: Zone) {
    const base = this.pos.length / 3;
    const all = [outer, ...holes].flat();
    for (const p of all) this.v(p.x, p.y, z, 0, 0, dir, zone, p.x, p.y);
    for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(outer, holes)) {
      const cross = (all[b].x - all[a].x) * (all[d].y - all[a].y) - (all[b].y - all[a].y) * (all[d].x - all[a].x);
      if (cross * dir > 0) this.index.push(base + a, base + b, base + d);
      else this.index.push(base + a, base + d, base + b);
    }
  }
  /**
   * Pared de un contorno entre dos alturas; `spread` abre el pie hacia afuera. El contorno exterior
   * va en sentido antihorario y los huecos al revés: así "afuera" es siempre a la derecha.
   */
  wall(ring: THREE.Vector2[], zTop: number, zBottom: number, spread: number, top: Zone, bottom: Zone) {
    const n = ring.length;
    const normals = ring.map((p, i) => {
      const q = ring[(i + 1) % n];
      return new THREE.Vector2(q.y - p.y, p.x - q.x).normalize();
    });
    const foot = ring.map((p, i) => {
      const m = normals[i].clone().add(normals[(i + n - 1) % n]);
      const len = m.length();
      if (len < 0.3) return p;
      return p.clone().addScaledVector(m.divideScalar(len), spread * Math.min(1.5, 2 / len));
    });
    const nz = spread / Math.max(1e-6, zTop - zBottom);
    const k = 1 / Math.hypot(1, nz);
    let run = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const e = normals[i];
      const len = ring[i].distanceTo(ring[j]);
      const a = this.v(ring[i].x, ring[i].y, zTop, e.x * k, e.y * k, nz * k, top, run, zTop);
      const b = this.v(foot[i].x, foot[i].y, zBottom, e.x * k, e.y * k, nz * k, bottom, run, zBottom);
      const d = this.v(foot[j].x, foot[j].y, zBottom, e.x * k, e.y * k, nz * k, bottom, run + len, zBottom);
      const f = this.v(ring[j].x, ring[j].y, zTop, e.x * k, e.y * k, nz * k, top, run + len, zTop);
      this.quad(a, b, d, f);
      run += len;
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aRough', new THREE.Float32BufferAttribute(this.rough, 1));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

function ringOf(flat: number[], ccw: boolean) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i] / 1000, flat[i + 1] / 1000));
  if (THREE.ShapeUtils.area(pts) > 0 !== ccw) pts.reverse();
  return pts;
}

const rect = (hx: number, hy: number) => [
  new THREE.Vector2(-hx, -hy),
  new THREE.Vector2(hx, -hy),
  new THREE.Vector2(hx, hy),
  new THREE.Vector2(-hx, hy),
];
const circle = (r: number, n = 48) =>
  Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r));

export function buildRainStamp(design: PackedDesign): RainStamp {
  const b = new Builder();
  const round = design.r === 1;
  let hx = design.w / 20 + MARGIN;
  let hy = design.h / 20 + MARGIN;
  if (round) {
    let r = 0;
    for (const [outer] of design.s) for (let i = 0; i < outer.length; i += 2) r = Math.max(r, Math.hypot(outer[i], outer[i + 1]) / 1000);
    hx = hy = Math.max(1.25, r + 0.14);
  }
  const relief = round ? LACRE_DEPTH : RELIEF;
  const floorZ = HALF_Z - relief;
  const outline = (inset: number) => (round ? circle(hx - inset) : rect(hx - inset, hy - inset));

  // Bloque: dorso, chaflanes, laterales y fondo fresado.
  const inner = outline(CHAMFER);
  b.fill(inner, [], -HALF_Z, -1, Z.back);
  b.fill(inner, [], floorZ, 1, Z.floor);
  b.wall(inner, floorZ, floorZ - CHAMFER, CHAMFER, Z.edge, Z.edge);
  b.wall(outline(0), floorZ - CHAMFER, -HALF_Z + CHAMFER, 0, Z.side, Z.side);
  b.wall(outline(0), -HALF_Z + CHAMFER, -HALF_Z, -CHAMFER, Z.edge, Z.edge);

  if (round) {
    // Bajorrelieve: lo que sobresale es el disco menos el diseño.
    const disc = circle(hx - 0.05);
    const pockets = design.s.map(([outer]) => ringOf(outer, false));
    b.fill(disc, pockets, HALF_Z, 1, Z.face);
    for (const ring of [disc, ...pockets]) b.wall(ring, HALF_Z, floorZ - 0.005, 0.015, Z.flankTop, Z.flankFoot);
    for (const [, ...islands] of design.s) {
      for (const island of islands) {
        const ring = ringOf(island, true);
        b.fill(ring, [], HALF_Z, 1, Z.face);
        b.wall(ring, HALF_Z, floorZ - 0.005, 0.015, Z.flankTop, Z.flankFoot);
      }
    }
  } else {
    for (const [outer, ...holes] of design.s) {
      const ring = ringOf(outer, true);
      const cuts = holes.map((h) => ringOf(h, false));
      b.fill(ring, cuts, HALF_Z, 1, Z.face);
      for (const r of [ring, ...cuts]) b.wall(r, HALF_Z, floorZ - 0.005, FLANK, Z.flankTop, Z.flankFoot);
    }
  }
  return { geometry: b.build(), hx, hy, hz: HALF_Z, round };
}

/** Rayones finos, compartido por todos los sellos (rugosidad y relieve). */
export function brushedTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(205,205,205)';
  ctx.fillRect(0, 0, size, size);
  // Rayitas cortas en todas las direcciones: con una sola dirección el bronce parece madera.
  for (let i = 0; i < size * 7; i++) {
    const v = Math.random() > 0.5 ? 255 : 130;
    ctx.strokeStyle = `rgba(${v},${v},${v},${0.06 + Math.random() * 0.16})`;
    ctx.lineWidth = 0.4 + Math.random() * 0.5;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = Math.random() * Math.PI;
    const len = 6 + Math.random() * 40;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
