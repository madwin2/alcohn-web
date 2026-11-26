'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import type { StampBackground, StampLighting } from '@/components/three/BronzeStamp3D';

const BronzeStamp3D = dynamic(() => import('@/components/three/BronzeStamp3D'), { ssr: false });

const OPTIONS: { id: StampLighting; label: string }[] = [
  { id: 'hdri-08', label: 'HDRI estudio 08' },
  { id: 'hdri-09', label: 'HDRI estudio 09' },
  { id: 'paneles', label: 'Paneles (anterior)' },
];

export default function DemoSello3D() {
  const [lighting, setLighting] = useState<StampLighting>('hdri-08');
  const [background, setBackground] = useState<StampBackground>('dark');
  return (
    <main className="min-h-screen bg-[#f4f1ec] px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-1 text-xl font-semibold">Sello de bronce 3D</h1>
        <p className="mb-4 text-sm text-neutral-600">Arrastrá para girarlo.</p>
        <div className="mb-4 flex flex-wrap gap-2">
          {OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setLighting(o.id)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                lighting === o.id ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white'
              }`}
            >
              {o.label}
            </button>
          ))}
          <span className="mx-1 w-px self-stretch bg-neutral-300" aria-hidden />
          {(['dark', 'light'] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBackground(b)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                background === b ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white'
              }`}
            >
              {b === 'dark' ? 'Fondo negro' : 'Fondo blanco'}
            </button>
          ))}
        </div>
        <div className="aspect-square w-full overflow-hidden rounded-2xl shadow-sm">
          <BronzeStamp3D lighting={lighting} background={background} />
        </div>
      </div>
    </main>
  );
}
