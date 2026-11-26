'use client';

import { useEffect, useState } from 'react';
import ProductSizeStudio, { type ProductSizeChoice } from '@/components/buy/ProductSizeStudio';
import { MOCKUP_PRODUCTS } from '@/lib/mockupScenes/products';

/** Materiales que ya tienen productos, en el orden de la web. */
const MATERIALS = (['cuero', 'madera', 'ceramica', 'chocolate', 'lacre', 'pan', 'fruta', 'packaging'] as const).filter((m) =>
  Object.values(MOCKUP_PRODUCTS).some((p) => p.material === m),
);
const MATERIAL_LABEL: Record<string, string> = {
  cuero: 'Cuero',
  madera: 'Madera',
  ceramica: 'Cerámica',
  chocolate: 'Chocolate',
  lacre: 'Lacre',
  pan: 'Pan',
  fruta: 'Fruta',
  packaging: 'Packaging',
};

function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.readAsDataURL(blob);
  });
}

type View = 'web' | 'mobile';

/** Prueba local de "Elegí el tamaño en un producto", en versión web y celular. */
export default function DemoMedida() {
  const [logo, setLogo] = useState<string | null>(null);
  const [material, setMaterial] = useState<string>('cuero');
  const [view, setView] = useState<View>('web');
  const [choice, setChoice] = useState<ProductSizeChoice | null>(null);

  useEffect(() => {
    void fetch('/images/brands/brand-dash.webp')
      .then((r) => r.blob())
      .then(fileToDataUrl)
      .then(setLogo);
  }, []);

  const seg = (on: boolean) =>
    `min-h-[40px] px-4 text-[14px] font-medium ${
      on ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-900'
    }`;

  return (
    <main className="w-full px-3 py-5 md:px-8 2xl:px-12">
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-[var(--alcohn-line)] pb-4">
        <p className="w-full text-[13px] text-neutral-600">
          Prueba interna (no se publica). Abajo está el paso de medida tal como lo ve el cliente.
        </p>
        <div className="flex border border-neutral-300" role="group" aria-label="Versión">
          <button type="button" className={seg(view === 'web')} onClick={() => setView('web')}>
            Web
          </button>
          <button type="button" className={seg(view === 'mobile')} onClick={() => setView('mobile')}>
            Celular
          </button>
        </div>
        <div className="flex border border-neutral-300" role="group" aria-label="Material">
          {MATERIALS.map((m) => (
            <button key={m} type="button" data-mat={m} className={seg(material === m)} onClick={() => setMaterial(m)}>
              {MATERIAL_LABEL[m]}
            </button>
          ))}
        </div>
        <label className="text-[13px] text-neutral-700">
          Probar con otro logo{' '}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="text-[13px]"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void fileToDataUrl(f).then(setLogo);
            }}
          />
        </label>
      </div>

      {choice && (
        <p className="mb-4 border border-emerald-300 bg-emerald-50 px-3 py-2 text-[14px] text-emerald-900">
          Elegiste un sello de {(choice.widthMm / 10).toFixed(1).replace('.', ',')} ×{' '}
          {(choice.heightMm / 10).toFixed(1).replace('.', ',')} cm
          {choice.priceCard ? ` · $${choice.priceCard.toLocaleString('es-AR')}` : ''} (en el generador seguiría al
          pago).
        </p>
      )}

      {view === 'web' ? (
        <ProductSizeStudio
          key={`web-${material}`}
          logoUrl={logo}
          material={material}
          layout="web"
          onChoose={setChoice}
        />
      ) : (
        <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-[28px] border-[10px] border-neutral-900 bg-[var(--alcohn-paper)]">
          <div className="h-[780px] overflow-y-auto px-3 pt-3">
            <h2 className="mb-1 text-[21px] font-semibold tracking-tight text-neutral-950">Elegí el tamaño</h2>
            <p className="mb-3 text-[13.5px] text-neutral-600">Mové la barra y mirá cómo queda en un producto real.</p>
            <ProductSizeStudio
              key={`mobile-${material}`}
              logoUrl={logo}
              material={material}
              layout="mobile"
              onChoose={setChoice}
            />
          </div>
        </div>
      )}
    </main>
  );
}
