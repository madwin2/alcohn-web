import { BLOCK, FLANK, LOGO_TO_ART, type Camera } from './processGeometry';
import { buildToolpath, type Toolpath } from './toolpaths';

/**
 * Escena de mecanizado en canvas 2D: bloque de bronce visto desde arriba que se desbasta
 * siguiendo recorridos reales de fresa (contornos paralelos al logo, ver toolpaths.ts).
 *
 * Lo cortado se calcula trazando el recorrido hecho hasta ahora con el diámetro de la fresa
 * (punta redonda): lo que queda sin cortar se pinta encima del fondo fresado con sombra y
 * filo de luz, así se ven las paredes. Al terminar, lo que queda en pie es el logo en relieve
 * con su flanco cónico: mismas medidas y colores que el sello 3D (BronzeStamp3D).
 */

const MAX_CHIPS = 220;

type Chip = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  sweep: number;
  life: number;
  age: number;
  tone: number;
};

export type MachiningFrame = {
  cam: Camera;
  /** 0–1: el bloque aparece con un fundido (y una escala muy leve, como un hover). */
  grow: number;
  /** 0–1: avance del mecanizado. */
  cut: number;
  /** 0–1: reflejo final sobre el sello. */
  glint: number;
  dt: number;
  /** Sin viruta (movimiento reducido). */
  still: boolean;
};

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export class MachiningRenderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private res = 1;
  private logo: Path2D;
  private toolpath: Toolpath | null = null;
  private layersDirty = true;
  private uncut: HTMLCanvasElement | null = null;
  private floor: HTMLCanvasElement | null = null;
  private mask: HTMLCanvasElement | null = null;
  private rest: HTMLCanvasElement | null = null;
  private rim: HTMLCanvasElement | null = null;
  private flank: HTMLCanvasElement | null = null;
  private reveal: HTMLCanvasElement | null = null;
  private flankTemp: HTMLCanvasElement | null = null;
  private chips: Chip[] = [];
  private lastDist = -1;
  private spawnCarry = 0;
  private random = rng(7);

  constructor(private canvas: HTMLCanvasElement, logoPath: string) {
    this.ctx = canvas.getContext('2d')!;
    this.logo = new Path2D(logoPath);
  }

  /** El recorrido se calcula una sola vez y recién cuando hace falta (~50 ms). */
  private get path(): Toolpath {
    if (!this.toolpath) this.toolpath = buildToolpath(this.logo);
    return this.toolpath;
  }

  /** Deja todo calculado antes de que se vea (llamar en un momento libre). */
  prepare() {
    if (this.layersDirty) this.buildLayers();
  }

  /**
   * Avance (0–1) → recorrido hecho. El desbaste se lleva el 60 % del scroll y la terminación
   * el resto, aunque las pasadas finas sumen más recorrido.
   */
  private distFor(cut: number) {
    const path = this.path;
    const rough = path.segments
      .filter((sg) => path.passes[sg.pass].tool === 'roughing')
      .reduce((acc, sg) => acc + sg.length, 0);
    const split = 0.6;
    if (cut <= split) return (cut / split) * rough;
    return rough + ((cut - split) / (1 - split)) * (path.total - rough);
  }

  /** Hay viruta en el aire: hay que seguir dibujando aunque el scroll esté quieto. */
  get animating() {
    return this.chips.length > 0;
  }

  /** Pasada en curso, para el panel de datos. */
  passInfo(cut: number) {
    const dist = this.distFor(cut);
    const seg = this.segmentAt(dist);
    const passIndex = seg ? seg.pass : this.path.passes.length - 1;
    const pass = this.path.passes[passIndex];
    const roughing = this.path.passes.filter((p) => p.tool === 'roughing').length;
    return {
      pass: passIndex + 1,
      passes: this.path.passes.length,
      roughing,
      tool: pass?.tool ?? 'roughing',
    };
  }

  resize(width: number, height: number, dpr: number, blockScale: number) {
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    // Las capas del bloque son 8 lienzos: en celular, como mucho al doble (al triple, en un iPhone
    // sumaban ~45 MB y Safari tiene un tope para todos los lienzos de la página).
    const res = Math.min(width < 768 ? 2 : 3, Math.max(0.6, blockScale * dpr));
    if (this.uncut && Math.abs(res - this.res) < 0.05) return;
    this.res = res;
    this.layersDirty = true;
  }

  private segmentAt(dist: number) {
    const { segments } = this.path;
    let lo = 0;
    let hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid].start <= dist) lo = mid;
      else hi = mid - 1;
    }
    return segments[lo];
  }

  /** Puntos de un tramo hasta `len` (más el punto exacto donde queda la fresa). */
  private partial(pts: [number, number][], len: number) {
    const out: [number, number][] = [pts[0]];
    let acc = 0;
    for (let i = 1; i < pts.length; i += 1) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (acc + l >= len) {
        const t = l > 0 ? (len - acc) / l : 0;
        out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]);
        return out;
      }
      acc += l;
      out.push(pts[i]);
    }
    return out;
  }

  private buildLayers() {
    const { res } = this;
    const bw = Math.ceil(BLOCK.w * res);
    const bh = Math.ceil(BLOCK.h * res);
    const rand = rng(11);

    /* Superficie sin mecanizar: bronce cepillado. */
    const uncut = makeCanvas(bw, bh);
    const u = uncut.getContext('2d')!;
    u.scale(res, res);
    const g = u.createLinearGradient(0, 0, BLOCK.w, BLOCK.h);
    g.addColorStop(0, '#e6c272');
    g.addColorStop(0.42, '#cfa653');
    g.addColorStop(0.7, '#b98f3f');
    g.addColorStop(1, '#dcb764');
    u.fillStyle = g;
    u.fillRect(0, 0, BLOCK.w, BLOCK.h);
    for (let y = 0; y < BLOCK.h; y += 0.7) {
      const light = rand() > 0.5;
      u.strokeStyle = light
        ? `rgba(255,236,200,${(rand() * 0.08).toFixed(3)})`
        : `rgba(70,36,10,${(rand() * 0.09).toFixed(3)})`;
      u.lineWidth = 0.4 + rand() * 0.6;
      u.beginPath();
      u.moveTo(0, y + rand() * 0.4);
      u.lineTo(BLOCK.w, y + rand() * 0.4);
      u.stroke();
    }
    // Rayones finos de la cara pulida (como en la textura del 3D).
    for (let i = 0; i < 260; i += 1) {
      const x = rand() * BLOCK.w;
      const y = rand() * BLOCK.h;
      const a = rand() * Math.PI;
      const len = 3 + rand() * 25;
      u.strokeStyle = `rgba(255,248,225,${(0.12 + rand() * 0.18).toFixed(3)})`;
      u.lineWidth = 0.3;
      u.beginPath();
      u.moveTo(x, y);
      u.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      u.stroke();
    }
    u.strokeStyle = 'rgba(255,240,215,0.45)';
    u.lineWidth = 2;
    u.beginPath();
    u.moveTo(1, BLOCK.h - 1);
    u.lineTo(1, 1);
    u.lineTo(BLOCK.w - 1, 1);
    u.stroke();
    u.strokeStyle = 'rgba(60,30,8,0.45)';
    u.beginPath();
    u.moveTo(BLOCK.w - 1, 1);
    u.lineTo(BLOCK.w - 1, BLOCK.h - 1);
    u.lineTo(1, BLOCK.h - 1);
    u.stroke();

    /* Fondo fresado: cada pasada deja su franja y las marcas de avance de una fresa recta. */
    const floor = makeCanvas(bw, bh);
    const f = floor.getContext('2d')!;
    f.scale(res, res);
    const fg = f.createLinearGradient(0, 0, BLOCK.w, BLOCK.h);
    fg.addColorStop(0, '#987530');
    fg.addColorStop(0.55, '#7e6026');
    fg.addColorStop(1, '#8f6d2c');
    f.fillStyle = fg;
    f.fillRect(0, 0, BLOCK.w, BLOCK.h);
    f.lineCap = 'round';
    f.lineJoin = 'round';
    this.path.passes.forEach((pass, i) => {
      const r = pass.radius;
      // Franja de la pasada: tono apenas distinto, así se lee el paso lateral.
      f.strokeStyle = i % 2 ? 'rgba(255,215,160,0.06)' : 'rgba(45,20,4,0.07)';
      f.lineWidth = r * 2;
      for (const pts of pass.lines) {
        f.beginPath();
        f.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k += 1) f.lineTo(pts[k][0], pts[k][1]);
        f.stroke();
      }
      // Marcas de avance: arcos del filo, uno cada vuelta, mirando hacia donde avanza.
      const spacing = pass.tool === 'roughing' ? 2.4 : 1.6;
      f.lineWidth = pass.tool === 'roughing' ? 0.45 : 0.35;
      for (const pts of pass.lines) {
        let carry = 0;
        for (let k = 1; k < pts.length; k += 1) {
          const dx = pts[k][0] - pts[k - 1][0];
          const dy = pts[k][1] - pts[k - 1][1];
          const l = Math.hypot(dx, dy);
          if (!l) continue;
          const dir = Math.atan2(dy, dx);
          let s = spacing - carry;
          while (s <= l) {
            const x = pts[k - 1][0] + (dx * s) / l;
            const y = pts[k - 1][1] + (dy * s) / l;
            f.strokeStyle = rand() > 0.5 ? 'rgba(255,226,180,0.11)' : 'rgba(40,18,4,0.12)';
            f.beginPath();
            f.arc(x, y, r * 0.97, dir - 1.25, dir + 1.25);
            f.stroke();
            s += spacing;
          }
          carry = l - (s - spacing);
        }
      }
    });

    /* Flanco cónico: banda entre el contorno y su pie, 0,75 mm afuera. Luz de arriba a la izquierda. */
    const flank = makeCanvas(bw, bh);
    const fl = flank.getContext('2d')!;
    this.fillDilated(fl, FLANK, '#a8853a');
    const lift = FLANK * 0.9;
    fl.globalCompositeOperation = 'source-atop';
    this.fillDilated(fl, 0, '#6f5524', lift, lift);
    this.fillDilated(fl, 0, '#f0d590', -lift, -lift);
    // Pasadas de profundidad: escalones finos que agarran la luz.
    for (let k = 1; k < 7; k += 1) {
      fl.save();
      fl.setTransform(res, 0, 0, res, 0, 0);
      this.logoToBlock(fl);
      fl.lineJoin = 'round';
      fl.lineWidth = ((FLANK * k) / 7) * 2 / LOGO_TO_ART.scale;
      fl.strokeStyle = k % 2 ? 'rgba(255,240,200,0.07)' : 'rgba(50,35,10,0.08)';
      fl.stroke(this.logo);
      fl.restore();
    }
    fl.globalCompositeOperation = 'destination-out';
    this.fillDilated(fl, 0, '#000');
    // Filo con la cara: una línea clara.
    fl.globalCompositeOperation = 'destination-over';
    fl.save();
    fl.setTransform(res, 0, 0, res, 0, 0);
    this.logoToBlock(fl);
    fl.lineWidth = 1.2 / LOGO_TO_ART.scale;
    fl.strokeStyle = 'rgba(255,246,220,0.85)';
    fl.globalCompositeOperation = 'source-over';
    fl.stroke(this.logo);
    fl.restore();

    this.uncut = uncut;
    this.floor = floor;
    this.flank = flank;
    this.reveal = makeCanvas(bw, bh);
    this.flankTemp = makeCanvas(bw, bh);
    this.mask = makeCanvas(bw, bh);
    this.rest = makeCanvas(bw, bh);
    this.rim = makeCanvas(bw, bh);
    this.layersDirty = false;
  }

  /** Transformación del vector de marca a coordenadas locales del bloque. */
  private logoToBlock(ctx: CanvasRenderingContext2D) {
    ctx.translate(LOGO_TO_ART.tx - BLOCK.x, LOGO_TO_ART.ty - BLOCK.y);
    ctx.scale(LOGO_TO_ART.scale, LOGO_TO_ART.scale);
  }

  /** Logo engordado un radio r (unidades del tablero), relleno en `color`, opcionalmente corrido. */
  private fillDilated(ctx: CanvasRenderingContext2D, r: number, color: string, dx = 0, dy = 0) {
    ctx.save();
    ctx.setTransform(this.res, 0, 0, this.res, dx * this.res, dy * this.res);
    this.logoToBlock(ctx);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.fill(this.logo, 'evenodd');
    if (r > 0) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = (r * 2) / LOGO_TO_ART.scale;
      ctx.stroke(this.logo);
    }
    ctx.restore();
  }

  /**
   * Por dónde ya pasó la última pasada (la que deja el pie del flanco): ahí se ve el flanco.
   * Se traza hasta el contorno del logo, para cubrir toda la banda.
   */
  private buildReveal(dist: number) {
    const m = this.reveal!.getContext('2d')!;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, this.reveal!.width, this.reveal!.height);
    const last = this.path.passes.length - 1;
    const pass = this.path.passes[last];
    if (!pass) return;
    m.setTransform(this.res, 0, 0, this.res, 0, 0);
    m.lineCap = 'round';
    m.lineJoin = 'round';
    m.strokeStyle = '#000';
    m.lineWidth = (pass.level + pass.radius) * 2;
    m.beginPath();
    for (const seg of this.path.segments) {
      if (seg.pass !== last || seg.start >= dist) continue;
      const pts = seg.start + seg.length <= dist ? seg.pts : this.partial(seg.pts, dist - seg.start);
      m.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k += 1) m.lineTo(pts[k][0], pts[k][1]);
    }
    m.stroke();
  }

  /** Zona cortada hasta `dist`, trazada con el diámetro de cada fresa (punta redonda). */
  private buildMask(dist: number) {
    const m = this.mask!.getContext('2d')!;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, this.mask!.width, this.mask!.height);
    m.setTransform(this.res, 0, 0, this.res, 0, 0);
    m.lineCap = 'round';
    m.lineJoin = 'round';
    m.strokeStyle = '#000';
    if (dist >= this.path.total) {
      // Terminado: exactamente el bloque menos el relieve con su flanco, como el 3D.
      m.fillStyle = '#000';
      m.fillRect(0, 0, BLOCK.w, BLOCK.h);
      m.globalCompositeOperation = 'destination-out';
      this.fillDilated(m, FLANK, '#000');
      m.globalCompositeOperation = 'source-over';
      return;
    }
    let current = -1;
    for (const seg of this.path.segments) {
      if (seg.start >= dist) break;
      const pass = this.path.passes[seg.pass];
      if (seg.pass !== current) {
        if (current >= 0) m.stroke();
        current = seg.pass;
        m.lineWidth = pass.radius * 2;
        m.beginPath();
      }
      const pts = seg.start + seg.length <= dist ? seg.pts : this.partial(seg.pts, dist - seg.start);
      m.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k += 1) m.lineTo(pts[k][0], pts[k][1]);
      if (pts.length === 1) m.lineTo(pts[0][0] + 0.01, pts[0][1]);
    }
    if (current >= 0) m.stroke();
  }

  /** Dónde está la fresa (coordenadas locales del bloque). */
  private toolAt(dist: number) {
    const seg = this.segmentAt(dist);
    if (!seg) return null;
    const pts = this.partial(seg.pts, Math.max(0, dist - seg.start));
    const p = pts[pts.length - 1];
    const q = pts[Math.max(0, pts.length - 2)];
    return { x: p[0], y: p[1], dir: Math.atan2(p[1] - q[1], p[0] - q[0]), radius: this.path.passes[seg.pass].radius };
  }

  private spawnChips(x: number, y: number, count: number, dir: number, radius: number) {
    const rand = this.random;
    for (let i = 0; i < count; i += 1) {
      if (this.chips.length >= MAX_CHIPS) this.chips.shift();
      // La viruta sale despedida hacia los costados del avance.
      const side = rand() > 0.5 ? 1 : -1;
      const a = dir + side * (Math.PI / 2) + (rand() - 0.5) * 1.1;
      const speed = 140 + rand() * 380;
      this.chips.push({
        x: x + Math.cos(a) * radius,
        y: y + Math.sin(a) * radius,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        rot: rand() * Math.PI * 2,
        vr: (rand() - 0.5) * 24,
        size: radius > 20 ? 1.8 + rand() * 2.8 : 1 + rand() * 1.4,
        sweep: 1.4 + rand() * 2.2,
        life: 0.45 + rand() * 0.8,
        age: 0,
        tone: rand(),
      });
    }
  }

  render(frame: MachiningFrame) {
    const { ctx, dpr, res } = this;
    const { cam } = frame;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (frame.grow <= 0) return;
    if (this.layersDirty) this.buildLayers();
    if (!this.uncut || !this.floor || !this.mask || !this.rest || !this.rim || !this.flank || !this.reveal || !this.flankTemp) return;

    // El bloque aparece fundiéndose y asentándose: del 104 % a su tamaño.
    const grow = 1 + 0.04 * (1 - frame.grow);
    const cx = cam.a * (BLOCK.x + BLOCK.w / 2) + cam.e;
    const cy = cam.a * (BLOCK.y + BLOCK.h / 2) + cam.f;
    const k = (cam.a * grow) / res;
    const bx = cx - (cam.a * grow * BLOCK.w) / 2;
    const by = cy - (cam.a * grow * BLOCK.h) / 2;

    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * bx, dpr * by);
    ctx.globalAlpha = frame.grow;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 34 * dpr * grow;
    ctx.shadowOffsetY = 16 * dpr * grow;
    ctx.fillStyle = '#2a1a0c';
    ctx.fillRect(0, 0, this.uncut.width, this.uncut.height);
    ctx.restore();

    const dist = this.distFor(frame.cut);
    if (frame.cut <= 0) {
      ctx.drawImage(this.uncut, 0, 0);
    } else {
      this.buildMask(dist);

      // Material que queda en pie.
      const r = this.rest.getContext('2d')!;
      r.globalCompositeOperation = 'source-over';
      r.clearRect(0, 0, this.rest.width, this.rest.height);
      r.drawImage(this.uncut, 0, 0);
      r.globalCompositeOperation = 'destination-out';
      r.drawImage(this.mask, 0, 0);
      r.globalCompositeOperation = 'source-over';

      // Filo de luz: el borde de arriba a la izquierda de las paredes.
      const rim = this.rim.getContext('2d')!;
      const off = 1.4 * res;
      rim.globalCompositeOperation = 'source-over';
      rim.clearRect(0, 0, this.rim.width, this.rim.height);
      rim.drawImage(this.rest, 0, 0);
      rim.globalCompositeOperation = 'source-in';
      rim.fillStyle = '#fff1d8';
      rim.fillRect(0, 0, this.rim.width, this.rim.height);
      rim.globalCompositeOperation = 'destination-out';
      rim.drawImage(this.rest, off, off);
      rim.globalCompositeOperation = 'source-over';

      ctx.drawImage(this.floor, 0, 0);
      ctx.save();
      // Pared: la sombra del material en pie cae sobre el fondo.
      ctx.shadowColor = 'rgba(28,12,0,0.8)';
      ctx.shadowBlur = 5 * dpr * cam.a * grow;
      ctx.shadowOffsetX = 2.6 * dpr * cam.a * grow;
      ctx.shadowOffsetY = 3.6 * dpr * cam.a * grow;
      ctx.drawImage(this.rest, 0, 0);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha *= 0.55;
      ctx.drawImage(this.rim, 0, 0);
      ctx.restore();

      // Flanco cónico, donde ya pasó la última pasada.
      this.buildReveal(dist);
      const ft = this.flankTemp.getContext('2d')!;
      ft.globalCompositeOperation = 'source-over';
      ft.clearRect(0, 0, this.flankTemp.width, this.flankTemp.height);
      ft.drawImage(this.flank, 0, 0);
      if (dist < this.path.total) {
        ft.globalCompositeOperation = 'destination-in';
        ft.drawImage(this.reveal, 0, 0);
        ft.globalCompositeOperation = 'source-over';
      }
      ctx.drawImage(this.flankTemp, 0, 0);
    }
    ctx.globalAlpha = 1;

    // Reflejo final que recorre el sello terminado.
    if (frame.glint > 0 && frame.glint < 1) {
      ctx.save();
      ctx.setTransform(dpr * cam.a, 0, 0, dpr * cam.a, dpr * (cam.a * BLOCK.x + cam.e), dpr * (cam.a * BLOCK.y + cam.f));
      ctx.beginPath();
      ctx.rect(0, 0, BLOCK.w, BLOCK.h);
      ctx.clip();
      const gx = -200 + frame.glint * (BLOCK.w + 400);
      const lg = ctx.createLinearGradient(gx - 90, 0, gx + 90, BLOCK.h * 0.4);
      lg.addColorStop(0, 'rgba(255,240,210,0)');
      lg.addColorStop(0.5, 'rgba(255,240,210,0.3)');
      lg.addColorStop(1, 'rgba(255,240,210,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, BLOCK.w, BLOCK.h);
      ctx.restore();
    }

    // Viruta: solo mientras la fresa corta hacia adelante (con el bloque entero, antes del primer
    // corte, no hay viruta; scrolleando hacia atrás tampoco).
    if (frame.cut <= 0.005) this.chips = [];
    if (!frame.still && this.lastDist >= 0 && frame.cut > 0.005 && frame.cut < 1 && dist > this.lastDist) {
      const moved = dist - this.lastDist;
      const tool = this.toolAt(dist);
      if (moved > 0.05 && tool) {
        this.spawnCarry += Math.min(8, moved * 0.08);
        const n = Math.floor(this.spawnCarry);
        this.spawnCarry -= n;
        this.spawnChips(BLOCK.x + tool.x, BLOCK.y + tool.y, n, tool.dir, tool.radius);
      }
    }
    this.lastDist = dist;

    this.updateChips(frame.dt);
    if (this.chips.length) {
      ctx.save();
      ctx.setTransform(dpr * cam.a, 0, 0, dpr * cam.a, dpr * cam.e, dpr * cam.f);
      ctx.lineCap = 'round';
      for (const chip of this.chips) {
        const fade = chip.age > chip.life ? 1 - (chip.age - chip.life) / 0.4 : 1;
        if (fade <= 0) continue;
        ctx.save();
        ctx.translate(chip.x, chip.y);
        ctx.rotate(chip.rot);
        ctx.globalAlpha = fade;
        ctx.strokeStyle = chip.tone > 0.66 ? '#f3c98f' : chip.tone > 0.33 ? '#d39b5a' : '#a8723b';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, chip.size, 0, chip.sweep);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  private updateChips(dt: number) {
    if (!this.chips.length) return;
    const drag = Math.exp(-dt * 2.6);
    for (const chip of this.chips) {
      chip.age += dt;
      chip.x += chip.vx * dt;
      chip.y += chip.vy * dt;
      chip.vx *= drag;
      chip.vy *= drag;
      chip.rot += chip.vr * dt;
      chip.vr *= drag;
    }
    this.chips = this.chips.filter((c) => c.age < c.life + 0.4);
  }
}
