'use client';

import { useEffect, useState } from 'react';
import ProductSizeStudio, { type ProductSizeChoice } from '@/components/buy/ProductSizeStudio';

function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.readAsDataURL(blob);
  });
}

type View = 'web' | 'mobile';

const cmText = (mm: number) => (mm / 10).toFixed(1).replace('.', ',');

/** Prueba local de "Elegí el tamaño en un producto", en versión web y celular. */
export default function DemoMedida() {
  const [logo, setLogo] = useState<string | null>(null);
  const [view, setView] = useState<View>('web');
  const [choice, setChoice] = useState<ProductSizeChoice | null>(null);

  useEffect(() => {
    void fetch('/images/brands/brand-dash.webp')
      .then((r) => r.blob())
      .then(fileToDataUrl)
      .then(setLogo);
  }, []);

  // Pestañas de texto con una línea debajo, como los filtros del catálogo.
  const tab = (on: boolean) =>
    `relative h-9 shrink-0 whitespace-nowrap text-[11.5px] font-semibold uppercase tracking-[0.12em] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 after:absolute after:inset-x-0 after:-bottom-px after:h-px after:transition-colors ${
      on ? 'text-neutral-950 after:bg-neutral-950' : 'text-neutral-400 after:bg-transparent hover:text-neutral-800'
    }`;
  const groupLabel = 'shrink-0 pb-[11px] text-[10px] font-medium uppercase tracking-[0.14em] text-neutral-400';

  return (
    <main className="min-h-screen w-full bg-[#f7f7f5]">
      {/* Controles de la prueba: una línea discreta, aparte de lo que ve el cliente. */}
      <div className="border-b border-neutral-200 px-5 md:px-8 2xl:px-12">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-2 pt-4">
          <p className="w-full text-[10px] font-medium uppercase tracking-[0.14em] text-neutral-400">
            Prueba interna · no se publica
          </p>
          <div className="flex items-end gap-5" role="group" aria-label="Versión">
            <span className={groupLabel}>Versión</span>
            <button type="button" className={tab(view === 'web')} onClick={() => setView('web')}>
              Web
            </button>
            <button type="button" className={tab(view === 'mobile')} onClick={() => setView('mobile')}>
              Celular
            </button>
          </div>
          <label className="flex h-9 cursor-pointer items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-neutral-950 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-950 lg:ml-auto">
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-neutral-500" fill="none" stroke="currentColor" strokeWidth={1.7}>
              <path d="M10 14V4M6 8l4-4 4 4M4 16h12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Probar con otro logo
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void fileToDataUrl(f).then(setLogo);
              }}
            />
          </label>
        </div>
      </div>

      {choice && (
        <p className="mx-5 mt-5 border-l-2 border-emerald-700 pl-3 text-[13px] text-neutral-700 md:mx-8 2xl:mx-12">
          Elegiste un sello de{' '}
          <strong className="font-semibold tabular-nums text-neutral-950">
            {cmText(choice.widthMm)} × {cmText(choice.heightMm)} cm
          </strong>
          {choice.priceTransfer ? ` · $${choice.priceTransfer.toLocaleString('es-AR')} por transferencia` : ''}. En el
          generador seguiría al pago.
        </p>
      )}

      {view === 'web' ? (
        <div className="px-5 pb-6 pt-6 md:px-8 xl:pt-8 2xl:px-12">
          <ProductSizeStudio logoUrl={logo} material="cuero" layout="web" showMaterials onChoose={setChoice} />
        </div>
      ) : (
        <div className="px-5 pb-20 pt-10">
          <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-[34px] border-[9px] border-neutral-950 bg-[#f7f7f5] shadow-[0_30px_60px_-30px_rgba(17,16,14,0.45)]">
            <div className="h-[780px] overflow-y-auto px-3 pt-5 [scrollbar-width:none]">
              <ProductSizeStudio logoUrl={logo} material="cuero" layout="mobile" showMaterials onChoose={setChoice} />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
