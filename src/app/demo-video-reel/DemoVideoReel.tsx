'use client';

import { useEffect, useState } from 'react';
import ReelVideo, { useLiveReelClock, type ReelVariant } from '@/components/reel/ReelVideo';

const VECTOR = '/images/pedido-ejemplo/sello-ejemplo.svg';

const VARIANTS: { id: ReelVariant; label: string; note: string }[] = [
  {
    id: 'whatsapp',
    label: 'A · El que mandamos por WhatsApp',
    note: 'Lo dice Alcohn, en tercera persona: no suena raro que se lo mandemos y, si lo quieren subir, también sirve.',
  },
  {
    id: 'compartir',
    label: 'B · El que se descarga desde el link',
    note: 'Lo dice el cliente, en primera persona: pensado para subirlo tal cual a sus redes.',
  },
];

/** Las dos versiones del video en vivo, con el vector de ejemplo de la web. */
export default function DemoVideoReel() {
  const [svg, setSvg] = useState<string | null>(null);
  const [brand, setBrand] = useState('Ossira');
  const [showSafe, setShowSafe] = useState(false);
  const t = useLiveReelClock(Boolean(svg));

  useEffect(() => {
    fetch(VECTOR)
      .then((r) => r.text())
      .then(setSvg)
      .catch(() => setSvg(null));
  }, []);

  return (
    <main className="min-h-screen bg-[#f4f1ec] px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <h1 className="mb-1 text-xl font-semibold">Video 9:16 del sello: dos versiones</h1>
        <p className="mb-4 text-sm text-neutral-600">
          Prueba con el vector de ejemplo de la web (50 mm). Es la misma escena que graba el generador, en loop de 8 s.
        </p>
        <div className="mb-8 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            Marca del cliente:
            <input value={brand} onChange={(e) => setBrand(e.target.value)} className="rounded border border-neutral-300 px-2 py-1" />
          </label>
          <button type="button" onClick={() => setShowSafe((s) => !s)} className="rounded-full border border-neutral-300 bg-white px-3 py-1.5">
            {showSafe ? 'Ocultar' : 'Ver'} zonas que tapa Instagram
          </button>
        </div>
        {svg ? (
          <div className="flex flex-wrap justify-center gap-10">
            {VARIANTS.map((v) => (
              <figure key={v.id} className="flex flex-col items-center gap-3">
                <figcaption className="text-center">
                  <div className="text-sm font-semibold text-neutral-900">{v.label}</div>
                  <div className="max-w-[360px] text-xs text-neutral-600">{v.note}</div>
                </figcaption>
                <div className="overflow-hidden rounded-[22px] shadow-xl">
                  <ReelVideo
                    variant={v.id}
                    svg={svg}
                    svgUrl={VECTOR}
                    longSideMm={50}
                    brand={brand}
                    time={t}
                    mode="live"
                    showSafeZones={showSafe}
                  />
                </div>
              </figure>
            ))}
          </div>
        ) : (
          <p className="text-sm text-neutral-500">Cargando el vector…</p>
        )}
      </div>
    </main>
  );
}
