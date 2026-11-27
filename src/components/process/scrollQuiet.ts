/**
 * Corre `cb` cuando el scroll lleva `ms` quieto (y, si existe, en un momento libre del navegador).
 * Para trabajo pesado que se hace una sola vez (armar el 3D, compilar shaders, pre-calcular
 * imágenes): si cae mientras el dedo arrastra la página, en el celular se siente como un tirón.
 * Safari no tiene requestIdleCallback: ahí alcanza con esperar a que el scroll se calme.
 * Devuelve una función para cancelarlo.
 */
export function whenScrollQuiet(cb: () => void, ms = 350): () => void {
  let timer = 0;
  let idleId = 0;
  let done = false;
  const hasIdle = typeof window.requestIdleCallback === 'function';
  const fire = () => {
    window.removeEventListener('scroll', arm);
    if (hasIdle) idleId = window.requestIdleCallback(run, { timeout: 500 });
    else run();
  };
  const run = () => {
    if (done) return;
    done = true;
    cb();
  };
  function arm() {
    window.clearTimeout(timer);
    timer = window.setTimeout(fire, ms);
  }
  window.addEventListener('scroll', arm, { passive: true });
  arm();
  return () => {
    done = true;
    window.clearTimeout(timer);
    window.removeEventListener('scroll', arm);
    if (hasIdle && idleId) window.cancelIdleCallback(idleId);
  };
}
