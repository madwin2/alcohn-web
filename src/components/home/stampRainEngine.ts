import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { brushedTexture, buildRainStamp, type PackedDesign, type RainStamp } from './stampRainGeometry';

/*
 * Caída de sellos: cuerpos rígidos reales (Rapier) dentro de una caja poco profunda pegada a la
 * pantalla, como una vidriera. El scroll NO mueve los sellos: decide hasta qué altura tiene que
 * llegar la pila, y de ahí en más la gravedad hace lo suyo. Siempre cae el próximo donde la pila
 * está más baja, así se llena pareja hasta tapar la pantalla. Al final se abre el piso y caen todos.
 * 1 unidad = 10 mm.
 */

/** Alto visible de la escena: más chico = sellos más grandes. */
const VIEW_H = { desktop: 23, mobile: 25 };
const DEPTH = 3.3;
const FOV = 18;
const GRAVITY = -62;
const STEP = 1 / 60;
const COL = 2;
/** Segundos sin sellos nuevos para dar la pila por asentada. */
const SETTLE = 3.5;
/** El piso son tramos que se abren del centro hacia los costados en este tiempo (s). */
const FLOOR_PARTS = 12;
const OPEN_TIME = 0.3;
/** Parte del volumen de la caja que llenan de verdad los sellos apilados. */
const PACKING = 0.52;
const MAX_BODIES = { desktop: 300, mobile: 110 };
const PACKS = { desktop: 6, mobile: 3 };
const DATA = '/data/sellos-caida';

type Body = {
  rb: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  s: RainStamp;
  from: THREE.Vector3;
  fromQ: THREE.Quaternion;
  to: THREE.Vector3;
  toQ: THREE.Quaternion;
  moving: boolean;
};

export type StampRain = {
  /** Cuánto de la pantalla tiene que estar lleno (0 a 1). */
  setFill: (v: number) => void;
  setVisible: (v: boolean) => void;
  /** Abre el piso: la pila entera cae fuera de la pantalla y no entran más sellos. */
  drop: () => void;
  /** Vacía la caja; la próxima vez caen otros diseños. */
  reset: () => void;
  /** Llena la caja sin mostrar la caída (movimiento reducido). */
  fillNow: () => void;
  dispose: () => void;
};

function shuffle<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Turno de paquetes guardado en el navegador: cada visita sigue con los que no vio. */
function nextPacks(total: number, count: number) {
  let start = Math.floor(Math.random() * total);
  try {
    const saved = Number(localStorage.getItem('alcohn-sellos-turno') ?? NaN);
    if (Number.isFinite(saved)) start = saved % total;
    localStorage.setItem('alcohn-sellos-turno', String((start + count) % total));
  } catch {
    // Sin almacenamiento: arranca en uno al azar.
  }
  return Array.from({ length: Math.min(total, count) }, (_, i) => (start + i) % total);
}

async function loadDesigns(count: number): Promise<PackedDesign[]> {
  const index = (await (await fetch(`${DATA}/index.json`)).json()) as { packs: number };
  const packs = await Promise.all(
    nextPacks(index.packs, count).map(async (k) => (await (await fetch(`${DATA}/${k}.json`)).json()) as PackedDesign[])
  );
  return shuffle(packs.flat());
}

export async function createStampRain(host: HTMLElement, mobile: boolean): Promise<StampRain> {
  const mode = mobile ? 'mobile' : 'desktop';
  const [designs, hdr] = await Promise.all([
    loadDesigns(PACKS[mode]),
    new RGBELoader().loadAsync('/hdri/studio_small_08_1k.hdr'),
    RAPIER.init(),
  ]);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(hdr);
  hdr.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.82;
  scene.environmentRotation.set(0.35, 0.5, 0);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 400);
  const sun = new THREE.DirectionalLight('#ffe8c2', 0.95);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 6;
  scene.add(sun, sun.target);
  // La "hoja" blanca de atrás: solo se ve la sombra que le hacen los sellos.
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), new THREE.ShadowMaterial({ color: '#2a1c0c', opacity: 0.17 }));
  paper.position.z = -DEPTH / 2 - 0.05;
  paper.receiveShadow = true;
  scene.add(paper);

  const brushed = brushedTexture();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 1,
    roughness: 1,
    roughnessMap: brushed,
    bumpMap: brushed,
    bumpScale: 0.08,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRough;\nvarying float vRough;\nvarying float vDepth;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRough = aRough;\nvDepth = (modelMatrix * vec4(transformed, 1.0)).z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRough;\nvarying float vDepth;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vRough;')
      // Los del fondo de la caja quedan más apagados: separa las capas de la pila.
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight *= mix(0.42, 1.0, smoothstep(${(-DEPTH / 2).toFixed(2)}, ${(DEPTH / 2 - 0.5).toFixed(2)}, vDepth));
        // Brillos suaves: comprime las luces altas sin cambiarles el tono (que no lleguen a blanco).
        float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        outgoingLight *= 1.0 / (1.0 + 0.95 * peak);\n#include <opaque_fragment>`
      );
  };

  // El mundo se arma al medir (y de nuevo si cambia el tamaño de la pantalla).
  let world: RAPIER.World | null = null;
  let viewW = 0;
  const viewH = VIEW_H[mode];
  let wallX = 0;
  const bodies: Body[] = [];
  const cache = new Map<PackedDesign, RainStamp>();
  let cursor = 0;
  let fill = 0;
  let visible = false;
  let dirty = true;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let sinceSpawn = 0;
  let checks = 0;
  let floor: { x: number; c: RAPIER.Collider }[] = [];
  let openFor = -1; // segundos desde que se abrió el piso (−1: cerrado)
  let columns = new Float32Array(1);
  let pending = new Float32Array(1);
  let blocked = new Uint8Array(1);
  let disposed = false;

  const clearBodies = () => {
    for (const b of bodies) scene.remove(b.mesh);
    bodies.length = 0;
  };
  const buildWorld = () => {
    clearBodies();
    world?.free();
    world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    world.timestep = STEP;
    // Tamaño típico de una pieza: ajusta las tolerancias, así la pila se aquieta y "duerme".
    world.integrationParameters.lengthUnit = 4;
    const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number) =>
      world!.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.25));
    const tall = viewH * 3;
    const part = (wallX * 2 + 2) / FLOOR_PARTS;
    floor = Array.from({ length: FLOOR_PARTS }, (_, i) => {
      const x = (i + 0.5 - FLOOR_PARTS / 2) * part;
      return { x, c: box(x, -5, 0, part / 2, 5, 12) };
    });
    openFor = -1;
    box(-wallX - 5, tall / 2, 0, 5, tall, 12);
    box(wallX + 5, tall / 2, 0, 5, tall, 12);
    box(0, tall / 2, -DEPTH / 2 - 5, wallX + 12, tall, 5);
    box(0, tall / 2, DEPTH / 2 + 5, wallX + 12, tall, 5);
    columns = new Float32Array(Math.max(1, Math.round((wallX * 2) / COL)));
    pending = new Float32Array(columns.length);
    blocked = new Uint8Array(columns.length);
    dirty = true;
  };

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const dist = viewH / 2 / Math.tan((FOV * Math.PI) / 360) + DEPTH / 2;
    camera.position.set(0, viewH / 2, dist);
    camera.updateProjectionMatrix();
    const nextW = viewH * camera.aspect;
    // En celular la barra del navegador cambia el alto: solo se rearma si cambia de verdad.
    if (!world || Math.abs(nextW - viewW) / Math.max(1, viewW) > 0.12) {
      viewW = nextW;
      wallX = viewW / 2 + 0.6;
      sun.position.set(-viewW * 0.3 - 8, viewH * 1.25, 26);
      sun.target.position.set(0, viewH / 2, 0);
      const c = sun.shadow.camera;
      const r = Math.hypot(viewW, viewH) / 2 + 3;
      Object.assign(c, { left: -r, right: r, top: viewH * 0.75, bottom: -viewH * 0.75, near: 1, far: 90 });
      c.updateProjectionMatrix();
      buildWorld();
    }
    dirty = true;
  };

  const q = new THREE.Quaternion();
  const e = new THREE.Matrix4();
  /** Altura de la pila por columna, con lo ya apoyado y lo que viene cayendo. */
  const measure = () => {
    columns.fill(0);
    pending.fill(0);
    const n = columns.length;
    const colOf = (x: number) => Math.min(n - 1, Math.max(0, Math.floor(((x + wallX) / (wallX * 2)) * n)));
    for (const b of bodies) {
      const v = b.rb.linvel();
      const m = e.makeRotationFromQuaternion(b.toQ).elements;
      const ex = Math.abs(m[0]) * b.s.hx + Math.abs(m[4]) * b.s.hy + Math.abs(m[8]) * b.s.hz;
      const ey = Math.abs(m[1]) * b.s.hx + Math.abs(m[5]) * b.s.hy + Math.abs(m[9]) * b.s.hz;
      if (Math.hypot(v.x, v.y) < 4 && b.to.y < viewH + 2.5) {
        for (let k = colOf(b.to.x - ex * 0.7); k <= colOf(b.to.x + ex * 0.7); k++) columns[k] = Math.max(columns[k], b.to.y + ey * 0.6);
      } else {
        const c0 = colOf(b.to.x - b.s.hx);
        const c1 = colOf(b.to.x + b.s.hx);
        const add = (8 * b.s.hx * b.s.hy * b.s.hz) / (PACKING * DEPTH * COL * (c1 - c0 + 1));
        for (let k = c0; k <= c1; k++) pending[k] += add;
      }
    }
  };

  const spawn = (target: number) => {
    if (!world || openFor >= 0 || bodies.length >= MAX_BODIES[mode] || designs.length === 0) return false;
    let col = -1;
    let low = target;
    for (let k = 0; k < columns.length; k++) {
      if (blocked[k]) continue;
      const level = columns[k] + pending[k] + Math.random() * 1.2;
      if (level < low) [low, col] = [level, k];
    }
    if (col < 0) return false;
    const design = designs[cursor % designs.length];
    let s = cache.get(design);
    if (!s) cache.set(design, (s = buildRainStamp(design)));
    const reach = Math.hypot(s.hx, s.hy);
    const x = THREE.MathUtils.clamp(-wallX + (col + Math.random()) * COL, -wallX + reach, wallX - reach);
    const y = viewH + 1 + reach + Math.random() * 3;
    for (const b of bodies) {
      if (b.to.y > viewH - 1 && Math.hypot(b.to.x - x, b.to.y - y) < reach + Math.hypot(b.s.hx, b.s.hy)) {
        blocked[col] = 1; // todavía no salió el anterior: probar en otra columna
        return false;
      }
    }
    cursor += 1;

    // Caen de frente, con algo de giro: en el aire dan vueltas y al chocar se acomodan solos.
    const tilt = Math.min(0.5, 0.75 / reach);
    q.setFromEuler(new THREE.Euler((Math.random() - 0.5) * tilt, (Math.random() - 0.5) * tilt, (Math.random() - 0.5) * 2.2));
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, y, (Math.random() - 0.5) * (DEPTH - 1.6))
        .setRotation(q)
        .setLinvel((Math.random() - 0.5) * 5, -9, 0)
        .setAngvel({ x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3, z: (Math.random() - 0.5) * 7 })
        .setAngularDamping(0.6)
        .setLinearDamping(0.05)
    );
    const shape = s.round
      ? RAPIER.ColliderDesc.cylinder(s.hz, s.hx).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })
      : RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz);
    world.createCollider(shape.setFriction(0.26).setRestitution(0.16).setDensity(1), rb);
    const mesh = new THREE.Mesh(s.geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, y, 0);
    mesh.quaternion.copy(q);
    scene.add(mesh);
    const p = rb.translation();
    const at = new THREE.Vector3(p.x, p.y, p.z);
    bodies.push({ rb, mesh, s, from: at.clone(), fromQ: q.clone(), to: at, toQ: q.clone(), moving: true });
    return true;
  };

  const tick = () => {
    if (!world) return;
    if (openFor >= 0) {
      if (bodies.length === 0) return;
      openFor += STEP;
      const edge = (openFor / OPEN_TIME) * (wallX + 1);
      floor = floor.filter((f) => {
        if (Math.abs(f.x) > edge) return true;
        world!.removeCollider(f.c, true);
        return false;
      });
      for (let i = bodies.length - 1; i >= 0; i--) {
        if (bodies[i].to.y > -8) continue;
        world.removeRigidBody(bodies[i].rb);
        scene.remove(bodies[i].mesh);
        bodies.splice(i, 1);
        dirty = true;
      }
    }
    sinceSpawn += STEP;
    // Si hace un rato que no cae ninguno, la pila está asentada: no se simula ni se redibuja más
    // (Rapier la seguiría moviendo décimas de milímetro) y solo mira cada tanto si faltan sellos.
    const settled = openFor < 0 && sinceSpawn > SETTLE;
    if (settled && (checks += 1) % 15 !== 0) return;
    if (openFor < 0 && fill > 0 && sinceSpawn > (mobile ? 0.035 : 0.022)) {
      measure();
      blocked.fill(0);
      for (let i = 0; i < 6; i++) {
        if (!spawn(fill * (viewH + 0.8))) continue;
        sinceSpawn = 0;
        break;
      }
    }
    if (settled && sinceSpawn > SETTLE) return;
    world.step();
    for (const b of bodies) {
      if (b.rb.isSleeping() && !b.moving) continue;
      b.from.copy(b.to);
      b.fromQ.copy(b.toQ);
      const p = b.rb.translation();
      const r = b.rb.rotation();
      b.to.set(p.x, p.y, p.z);
      b.toQ.set(r.x, r.y, r.z, r.w);
      b.moving = !b.rb.isSleeping();
      dirty = true;
    }
  };

  const draw = (alpha: number) => {
    for (const b of bodies) {
      b.mesh.position.lerpVectors(b.from, b.to, alpha);
      b.mesh.quaternion.slerpQuaternions(b.fromQ, b.toQ, alpha);
    }
    renderer.render(scene, camera);
    dirty = false;
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    acc += Math.min(0.05, (now - last) / 1000);
    last = now;
    while (acc >= STEP) {
      tick();
      acc -= STEP;
    }
    if (dirty) draw(acc / STEP);
  };
  const run = () => {
    cancelAnimationFrame(raf);
    if (!visible || disposed) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  // Con la caja vacía: compila el material antes de que haga falta, así el primero no traba.
  if (designs[0]) {
    const s = buildRainStamp(designs[0]);
    cache.set(designs[0], s);
    const probe = new THREE.Mesh(s.geometry, material);
    probe.castShadow = probe.receiveShadow = true;
    probe.position.set(0, -50, 0);
    probe.frustumCulled = false;
    scene.add(probe);
    renderer.render(scene, camera);
    scene.remove(probe);
  }

  return {
    setFill: (v) => {
      fill = Math.max(fill, v);
    },
    setVisible: (v) => {
      if (v === visible) return;
      visible = v;
      run();
    },
    drop: () => {
      if (openFor >= 0) return;
      openFor = 0;
      for (const b of bodies) {
        b.rb.wakeUp();
        // Un empujoncito distinto a cada uno: se despegan y giran al caer.
        b.rb.applyTorqueImpulse({ x: 0, y: 0, z: (Math.random() - 0.5) * 14 * b.rb.mass() }, true);
      }
    },
    reset: () => {
      fill = 0;
      if (bodies.length === 0 && openFor < 0) return;
      buildWorld();
      // La lista de diseños sigue desde donde quedó: no repite los que ya cayeron.
      draw(1);
    },
    fillNow: () => {
      fill = 1;
      const chunk = () => {
        if (disposed) return;
        const end = performance.now() + 12;
        while (performance.now() < end) tick();
        measure();
        const full = Math.min(...Array.from(columns)) >= viewH || bodies.length >= MAX_BODIES[mode];
        if (!full) requestAnimationFrame(chunk);
        else draw(1);
      };
      chunk();
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      clearBodies();
      world?.free();
      world = null;
      cache.forEach((s) => s.geometry.dispose());
      brushed.dispose();
      paper.geometry.dispose();
      paper.material.dispose();
      material.dispose();
      env.dispose();
      sun.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
