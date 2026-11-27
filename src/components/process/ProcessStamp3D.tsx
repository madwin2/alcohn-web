'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BASE_WIDTH, BLOCK_THICKNESS, RELIEF, Stamp, Studio, setStampTextureScale } from '@/components/three/BronzeStamp3D';
import { STAMP_Q, type StampStage } from './stampStage';
import { whenScrollQuiet } from './scrollQuiet';

/*
 * Etapa 04 de la historia del proceso: el sello terminado (el mismo modelo 3D de
 * BronzeStamp3D) visto desde arriba. La cámara se calcula para que el sello caiga exactamente
 * donde terminó el bloque del mecanizado 2D, sobre negro. Con el scroll: el sello
 * sigue al cursor y se puede girar arrastrando; después se da vuelta (el relieve hacia abajo),
 * se achica hasta que su logo coincide con la marca del cuero (simula la presión) y sale por un
 * costado dejando el cuero marcado (capa 2D de abajo, ver processMat.ts). Fondo transparente.
 * 1 unidad = 10 mm.
 */

const FOV = 30;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ------------------------------------------------------------------ */
/* Sello                                                               */
/* ------------------------------------------------------------------ */

/** Centro de la pieza en coordenadas del modelo (entre la cara trasera y la del relieve). */
const CENTER_LOCAL = (RELIEF - BLOCK_THICKNESS) / 2;
/** Altura del centro cuando el sello está apoyado (la cara trasera sobre el mat). */
const CENTER_RESTING = BLOCK_THICKNESS + CENTER_LOCAL;

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

function Rig({ stage }: { stage: React.MutableRefObject<StampStage> }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const fly = useRef<THREE.Group>(null);
  const flipG = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const turn = useRef<THREE.Group>(null);
  const drag = useRef({ dragging: false, x: 0, y: 0, vx: 0, vy: 0, released: 0 });
  const cursor = useRef({ x: 0, y: 0 });
  const tmp = useMemo(() => ({ q: new THREE.Quaternion(), home: new THREE.Quaternion() }), []);

  // Cursor (en toda la página, relativo al sello) y arrastre con el mouse.
  // En touch no: el dedo tiene que poder seguir scrolleando.
  useEffect(() => {
    const el = gl.domElement;
    const onWindowMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      const s = stage.current;
      const nx = (e.clientX - (r.left + s.x)) / (r.width / 2);
      const ny = (e.clientY - (r.top + s.y)) / (r.height / 2);
      cursor.current = { x: Math.tanh(nx * 1.2), y: Math.tanh(ny * 1.2) };
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !stage.current.draggable) return;
      stage.current.dragged = true;
      el.setPointerCapture(e.pointerId);
      drag.current = { ...drag.current, dragging: true, x: e.clientX, y: e.clientY, vx: 0, vy: 0 };
      el.style.cursor = 'grabbing';
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!stage.current.draggable) {
        el.style.cursor = '';
        return;
      }
      if (!d.dragging) {
        el.style.cursor = 'grab';
        return;
      }
      const k = (Math.PI * 1.4) / Math.max(320, el.clientWidth);
      const ax = (e.clientY - d.y) * k;
      const az = -(e.clientX - d.x) * k;
      if (turn.current) {
        tmp.q.setFromAxisAngle(AXIS_X, ax);
        turn.current.quaternion.premultiply(tmp.q);
        tmp.q.setFromAxisAngle(AXIS_Z, az);
        turn.current.quaternion.premultiply(tmp.q);
      }
      d.vx = ax * 60;
      d.vy = az * 60;
      d.x = e.clientX;
      d.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      const d = drag.current;
      if (!d.dragging) return;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      d.dragging = false;
      d.released = performance.now();
      el.style.cursor = 'grab';
    };
    window.addEventListener('pointermove', onWindowMove, { passive: true });
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', onWindowMove);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [gl, stage, tmp]);

  useFrame(({ clock }, dt) => {
    const s = stage.current;

    // Cámara cenital: el sello apoyado ocupa el mismo lugar y tamaño que el bloque 2D.
    const ppu = Math.max(1, s.width) / BASE_WIDTH; // píxeles por unidad sobre la cara del bloque
    const dist = size.height / (2 * Math.tan(((FOV * Math.PI) / 180) / 2) * ppu);
    const cx = -(s.x - size.width / 2) / ppu;
    const cz = -(s.y - size.height / 2) / ppu;
    camera.fov = FOV;
    camera.position.set(cx, BLOCK_THICKNESS + dist, cz);
    camera.up.set(0, 0, -1);
    camera.lookAt(cx, BLOCK_THICKNESS, cz);
    camera.updateProjectionMatrix();

    const q = s.q;
    // Vivo: sigue al cursor y flota. Arranca con el fondo ya negro y se apaga al irse.
    const alive = smooth(STAMP_Q.alive[0], STAMP_Q.alive[1], q) * (1 - smooth(STAMP_Q.drag[1], STAMP_Q.flip[0] + 0.02, q));
    const t = clock.elapsedTime;
    const float = s.still ? 0 : Math.sin(t * 1.3) * 0.08 * alive;
    const sway = s.still ? 0 : Math.sin(t * 0.45) * 0.12 * alive;

    // Se da vuelta: gira medio giro sobre el eje vertical de la pantalla (la cara del relieve
    // queda hacia abajo, de espaldas a la cámara). Sube un poco mientras gira.
    const flip = smooth(STAMP_Q.flip[0], STAMP_Q.flip[1], q);
    // Presiona: se achica (como si bajara hasta el cuero) hasta que el logo mide lo mismo que la
    // marca, centrado sobre ella.
    const press = smooth(STAMP_Q.press[0], STAMP_Q.press[1], q);
    // Sale por un costado (a la derecha), despegándose un poco.
    const leave = smooth(STAMP_Q.leave[0], STAMP_Q.leave[1], q);
    const halfW = size.width / 2 / ppu;
    const scale = 1 + (s.pressScale - 1) * press;
    if (flipG.current) {
      flipG.current.rotation.set(0, 0, Math.PI * flip);
    }
    if (fly.current) {
      const lift = Math.sin(Math.PI * flip) * BASE_WIDTH * 0.25;
      fly.current.position.set(
        (s.pressX / ppu) * press + leave * (halfW + BASE_WIDTH),
        // Dado vuelta, la cara trasera (ahora arriba) queda en el plano de calibración de la cámara
        // (BLOCK_THICKNESS): así la escala en pantalla es exactamente pressScale.
        CENTER_RESTING + (BLOCK_THICKNESS - scale * (RELIEF + BLOCK_THICKNESS) / 2 - CENTER_RESTING) * flip +
          float * (1 - press) +
          lift +
          leave * BASE_WIDTH * 0.3,
        (s.pressY / ppu) * press
      );
      fly.current.scale.setScalar(scale * (1 + 0.08 * Math.sin(Math.PI * Math.min(1, leave * 2))));
      fly.current.rotation.set(0, 0, -leave * 0.35);
    }

    // Inclina el frente hacia el cursor (como en la demo del sello).
    if (tilt.current) {
      const k = 1 - Math.exp(-dt * 4);
      const tz = (-cursor.current.x * 0.42 - sway) * alive;
      const tx = cursor.current.y * 0.3 * alive;
      tilt.current.rotation.z += (tz - tilt.current.rotation.z) * k;
      tilt.current.rotation.x += (tx - tilt.current.rotation.x) * k;
    }

    // Después de arrastrarlo: inercia y vuelve solo a su posición.
    const d = drag.current;
    const g = turn.current;
    if (g && !d.dragging) {
      if (Math.abs(d.vx) + Math.abs(d.vy) > 0.01) {
        tmp.q.setFromAxisAngle(AXIS_X, d.vx * dt);
        g.quaternion.premultiply(tmp.q);
        tmp.q.setFromAxisAngle(AXIS_Z, d.vy * dt);
        g.quaternion.premultiply(tmp.q);
        const decay = Math.exp(-dt * 4);
        d.vx *= decay;
        d.vy *= decay;
      }
      if (performance.now() - d.released > 1400 || !s.draggable) {
        g.quaternion.slerp(tmp.home, 1 - Math.exp(-dt * (s.draggable ? 1.2 : 6)));
      }
    }
  });

  return (
    <group ref={fly}>
      <group ref={flipG}>
        <group ref={tilt}>
          <group ref={turn}>
            <group position={[0, -CENTER_LOCAL, 0]}>
              <Stamp />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

/**
 * Apenas la escena está lista (todavía invisible): en celular saca el brillo anisotrópico del
 * latón (el shader más caro), compila los shaders y dibuja un cuadro, que también arma el entorno.
 * Así el primer cuadro visible del sello no traba (antes costaba más de medio segundo).
 */
function Warmup({ lite }: { lite: boolean }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const advance = useThree((s) => s.advance);
  useEffect(() => {
    if (lite) {
      scene.traverse((o) => {
        const mats = (o as THREE.Mesh).material;
        for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
          if (m instanceof THREE.MeshPhysicalMaterial && m.anisotropy > 0) m.anisotropy = 0;
        }
      });
    }
    // Con el scroll quieto, para que el tirón de compilar no caiga en medio de un arrastre.
    return whenScrollQuiet(() => {
      gl.compile(scene, camera);
      advance(performance.now());
      if (!lite) return;
      // Celular: con las texturas ya en la GPU, los lienzos donde se dibujaron no hacen falta.
      // Se achican a 1 px para devolver esa memoria (Safari limita la de todos los lienzos).
      const seen = new Set<THREE.Texture>();
      scene.traverse((o) => {
        const mats = (o as THREE.Mesh).material;
        for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) seen.add(v);
        }
      });
      seen.forEach((tex) => {
        const img = tex.image as unknown;
        if (!(img instanceof HTMLCanvasElement)) return;
        gl.initTexture(tex);
        img.width = 1;
        img.height = 1;
      });
    });
  }, [gl, scene, camera, advance, lite]);
  return null;
}

export default function ProcessStamp3D({
  stage,
  className,
}: {
  stage: React.MutableRefObject<StampStage>;
  className?: string;
}) {
  // Celular o tablet (pantalla chica o dedo): versión liviana del render. Este componente solo se
  // carga en el cliente, así que window existe.
  const [lite] = useState(() => {
    const isLite = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches;
    // Texturas a la mitad en celular (se fija antes de que el sello las genere).
    setStampTextureScale(isLite ? 0.5 : 1);
    return isLite;
  });
  // Solo dibuja mientras la etapa está a la vista.
  const [active, setActive] = useState(false);
  // La historia avisa cuando cambia (en vez de preguntar en cada cuadro, que dejaba un bucle
  // corriendo siempre, aun con la página quieta).
  useEffect(() => {
    const s = stage.current;
    s.onActiveChange = setActive;
    setActive(s.active);
    return () => {
      if (s.onActiveChange === setActive) s.onActiveChange = undefined;
    };
  }, [stage]);

  return (
    <div className={className} style={{ touchAction: 'pan-y' }}>
      <Canvas
        // Celular: sin sombras (se ahorra dibujar la escena dos veces por cuadro), sin antialias y
        // menos resolución. En una pantalla de 3x el sello se sigue viendo nítido.
        shadows={lite ? false : 'soft'}
        dpr={lite ? [1, 1.25] : [1, 1.75]}
        // El contenedor decide si el 3D recibe el mouse (solo mientras se puede arrastrar).
        style={{ pointerEvents: 'inherit' }}
        frameloop={active ? 'always' : 'never'}
        camera={{ fov: FOV, near: 0.5, far: 80, position: [0, 15, 0] }}
        // Fondo transparente: debajo están el negro de la sección, el mat y el cuero.
        gl={{ antialias: !lite, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, powerPreference: 'high-performance' }}
      >
        <Suspense fallback={null}>
          <Studio
            lighting="hdri-08"
            background="dark"
            fog={false}
            transparent
            shadowMapSize={lite ? 1024 : 2048}
            envResolution={lite ? 256 : 512}
          />
          <Rig stage={stage} />
          <Warmup lite={lite} />
        </Suspense>
      </Canvas>
    </div>
  );
}
