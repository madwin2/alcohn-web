'use client';

import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { syncWizardMedidasCotizacion, type WizardMedidasCotizacionJson } from '@/lib/wizardSupabaseSync';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useCart } from '@/contexts/CartContext';
import { trackEvent } from '@/lib/analytics/client';
import { pushGtmEvent } from '@/lib/analytics/gtm';
import { useMarket } from '@/contexts/MarketContext';
import { config } from '@/lib/config';
import { formatMarketMoney } from '@/lib/markets/money';
import { isValidStampSizeMm } from '@/lib/cotizador/stampSizeLimits';
import {
  STAMP_SIZE_CATEGORIES,
  formatMeasureCm,
  stampCategoryVariantLabel,
  type StampSizeCategoryKey,
} from '@/lib/stampSizeCategories';
import { wizardStampProcess, type WizardMaterial } from '@/data/stampUseCases';
import { nearestStepIndex, useScaleSteps } from '@/components/sellos/LogoSizeSlider';
import type { LogoScaleStep } from '@/lib/cotizador/logoScale';
import MuestraContactSheet from '@/components/sellos/MuestraContactSheet';
import PanelSheet from '@/components/sellos/PanelSheet';
import SizeScale from '@/components/sellos/SizeScale';
import {
  useCategoryQuotes,
  useFichaLogoUpload,
  useFichaMuestra,
  categoryByContainment,
  orientMeasure,
  type LogoState,
  type Measure,
  type MuestraContact,
  type MuestraState,
} from '@/components/sellos/productBuyHooks';

export type Selection = { category: StampSizeCategoryKey; measure: Measure; custom: boolean };

type CustomState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'manual'; measure: Measure };

type ProductPurchaseState = {
  image: string;
  selection: Selection | null;
  unitPrice: number;
  qty: number;
  setQty: (update: (q: number) => number) => void;
  logo: LogoState;
  uploadLogo: (file: File) => void;
  clearLogo: () => void;
  /** Muestra gratis del logo en el material (va primera en la galería). */
  muestra: MuestraState;
  openMuestraContact: () => void;
  needsMeasure: boolean;
  pickerId: string;
  pickerOpen: boolean;
  openPicker: () => void;
  /** `checkout`: agrega y va directo a pagar. */
  add: (mode: 'cart' | 'checkout') => void;
  /** Lugar dentro del panel donde se abren las hojas (medida, muestra); ver `PurchaseSheetHost`. */
  setSheetHost: (el: HTMLElement | null) => void;
  /** Con logo (y su proporción), la medida se elige con una barra en la misma celda. */
  sizeSteps: LogoScaleStep[];
  sliderActive: boolean;
  setSizeStep: (step: LogoScaleStep) => void;
  commitSizeStep: (step: LogoScaleStep) => void;
  /** Mide un clic a WhatsApp desde la ficha (mismos eventos que `WhatsappButton`). */
  trackWhatsappClick: (ubicacion: string) => void;
};

const ProductPurchaseContext = createContext<ProductPurchaseState | null>(null);

export function useProductPurchase(): ProductPurchaseState {
  const ctx = useContext(ProductPurchaseContext);
  if (!ctx) throw new Error('useProductPurchase debe usarse dentro de ProductPurchaseProvider');
  return ctx;
}

/** "3 × 2" (sin unidad, para los chips). */
function chipLabel(m: Measure): string {
  return formatMeasureCm(m.ancho, m.largo).replace(' cm', '');
}

function sameMeasure(a: Measure, b: Measure): boolean {
  return Math.abs(a.ancho - b.ancho) < 0.001 && Math.abs(a.largo - b.largo) < 0.001;
}

function parseCm(value: string): number | null {
  const n = Number(value.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

const orient = orientMeasure;

/** Orden de lectura: por lado largo y después por lado corto. */
function sortedMeasures(measures: Measure[]): Measure[] {
  return measures.map((m) => orient(m.ancho, m.largo)).sort((a, b) => a.ancho - b.ancho || a.largo - b.largo);
}

export function categoryName(key: StampSizeCategoryKey): string {
  const label = STAMP_SIZE_CATEGORIES.find((c) => c.key === key)?.label ?? key;
  return label.replace('Sello ', '').replace(/^./, (c) => c.toUpperCase());
}

function whatsappHref(text: string): string {
  return `https://wa.me/${config.whatsapp.number}?text=${encodeURIComponent(text)}`;
}

/**
 * Estado de la compra directa de la ficha (medida, cantidad, logo), compartido entre el panel
 * principal y el resumen que queda visible al abrir la información extra.
 */
export function ProductPurchaseProvider({
  usoSlug,
  buyMaterial,
  materialLabel,
  image,
  children,
}: {
  usoSlug: string;
  buyMaterial: WizardMaterial;
  /** "madera", "cuero y PU"… (para el título de la línea del carrito). */
  materialLabel: string;
  image: string;
  children: ReactNode;
}) {
  const { addItem } = useCart();
  const { market } = useMarket();
  const router = useRouter();
  const quotes = useCategoryQuotes();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [needsMeasure, setNeedsMeasure] = useState(false);
  const [customAncho, setCustomAncho] = useState('');
  const [customAlto, setCustomAlto] = useState('');
  const [custom, setCustom] = useState<CustomState>({ status: 'idle' });
  const [qty, setQtyState] = useState(1);
  const { logo, upload, clear: clearUpload } = useFichaLogoUpload({ usoSlug, buyMaterial });
  const { muestra, reset: resetMuestra, requestContact, generate, saveContactOnly } = useFichaMuestra({
    usoSlug,
    buyMaterial,
  });
  const [contactOpen, setContactOpen] = useState(false);
  const [sheetHost, setSheetHost] = useState<HTMLElement | null>(null);
  // Con logo, la celda de medida pasa a ser una barra con la proporción del logo.
  const logoAspect = logo.status === 'ready' ? logo.aspect : null;
  const sizeSteps = useScaleSteps(logoAspect, quotes);
  const sliderActive = logo.status === 'ready' && sizeSteps.length > 1;
  const setSizeStep = (step: LogoScaleStep) => {
    setSelection({ category: step.category, measure: orientMeasure(step.w, step.h), custom: true });
    setNeedsMeasure(false);
  };

  // Al aparecer la barra (o al llegar la cotización del servidor), la medida queda en un paso de la
  // barra: la que ya había elegido, o 4 cm de lado largo.
  useEffect(() => {
    if (!sliderActive) return;
    const step = sizeSteps[nearestStepIndex(sizeSteps, selection ? selection.measure.ancho : 4)];
    const m = orientMeasure(step.w, step.h);
    if (!selection || selection.category !== step.category || !sameMeasure(selection.measure, m)) setSizeStep(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sliderActive, sizeSteps]);
  const readySolicitudId = logo.status === 'ready' ? logo.solicitudId : null;

  // Logo recién subido: se pide nombre, teléfono y mail para armar la muestra.
  useEffect(() => {
    if (!readySolicitudId) return;
    requestContact();
    setContactOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readySolicitudId]);

  // El logo no se pudo guardar (servidor caído): igual se piden los datos para no perder el lead.
  const uploadFailed = logo.status === 'error' && logo.uploadFailed === true;
  useEffect(() => {
    if (!uploadFailed) return;
    requestContact();
    setContactOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadFailed]);

  const clearLogo = () => {
    clearUpload();
    resetMuestra();
    setContactOpen(false);
  };

  const quote = selection ? quotes[selection.category] : null;

  /** Medida y precio elegidos, con el mismo formato que guarda el wizard en la solicitud. */
  const medidas: WizardMedidasCotizacionJson | null =
    selection && quote
      ? {
          size: `${categoryName(selection.category)} · ${formatMeasureCm(selection.measure.ancho, selection.measure.largo)}`,
          medidaExacta: `${Math.round(selection.measure.ancho * 10)}×${Math.round(selection.measure.largo * 10)}mm`,
          approximateSizeKey:
            selection.category === 'chico' ? 'pequeño' : selection.category === 'mediano' ? 'medio' : 'grande',
          precio: quote.price,
          precio_transferencia: quote.transferPrice,
          customSize: {
            width: Math.round(selection.measure.ancho * 10),
            height: Math.round(selection.measure.largo * 10),
          },
          tipo: 'catalogo',
        }
      : null;
  const medidasRef = useRef(medidas);
  medidasRef.current = medidas;

  // Con el logo ya guardado, la medida que elige queda en la solicitud (la barra se mueve seguido:
  // se guarda cuando se queda quieta).
  const medidasKey = medidas ? `${medidas.medidaExacta}-${medidas.precio_transferencia}` : '';
  useEffect(() => {
    if (!readySolicitudId || !medidasRef.current) return;
    const t = window.setTimeout(() => {
      if (medidasRef.current) void syncWizardMedidasCotizacion(readySolicitudId, medidasRef.current);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [readySolicitudId, medidasKey]);

  const submitMuestraContact = (contact: MuestraContact) => {
    setContactOpen(false);
    if (logo.status === 'error' && logo.uploadFailed) {
      void saveContactOnly(contact);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (logo.status !== 'ready') return;
    const measureMm = selection
      ? { widthMm: Math.round(selection.measure.ancho * 10), heightMm: Math.round(selection.measure.largo * 10) }
      : null;
    void generate(logo, contact, measureMm, () => medidasRef.current);
    // La muestra aparece como primera foto: se sube para que la vea enseguida.
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const pickerId = useId();

  const priceFrom = Math.min(...STAMP_SIZE_CATEGORIES.map((c) => quotes[c.key].transferPrice));
  const unitPrice = quote?.transferPrice ?? priceFrom;

  const pickMeasure = (category: StampSizeCategoryKey, measure: Measure, isCustom = false) => {
    setSelection({ category, measure, custom: isCustom });
    setPickerOpen(false);
    setNeedsMeasure(false);
    setCustom({ status: 'idle' });
  };

  /** Tamaño (chico/mediano/grande) de una medida según el cotizador; null si sale del catálogo. */
  const resolveCategory = async (measure: Measure): Promise<StampSizeCategoryKey | null> => {
    try {
      const res = await fetch('/api/cotizador', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ancho_cm: measure.ancho, alto_cm: measure.largo }),
      });
      if (res.ok) {
        const data = (await res.json()) as { precio_transferencia_ars?: number };
        // Solo se compra directo si cotiza como chico, mediano o grande.
        return (
          STAMP_SIZE_CATEGORIES.find((c) => quotes[c.key].transferPrice === data.precio_transferencia_ars)?.key ?? null
        );
      }
      if (res.status === 422) return null;
    } catch {
      // sin red: se estima con las medidas del catálogo
    }
    return categoryByContainment(quotes, measure);
  };

  const submitCustom = async (e: FormEvent) => {
    e.preventDefault();
    const a = parseCm(customAncho);
    const b = parseCm(customAlto);
    if (a == null || b == null) {
      setCustom({ status: 'error', message: 'Escribí ancho y alto en centímetros, por ejemplo 4 y 2,5.' });
      return;
    }
    const measure = orient(a, b);
    if (!isValidStampSizeMm(measure.ancho * 10, measure.largo * 10)) {
      setCustom({ status: 'manual', measure });
      return;
    }
    setCustom({ status: 'loading' });
    const category = await resolveCategory(measure);
    if (!category) {
      setCustom({ status: 'manual', measure });
      return;
    }
    pickMeasure(category, measure, true);
    void trackEvent('ficha_medida_propia', {
      metadata: { uso: usoSlug, medida: `${measure.ancho}x${measure.largo}`, categoria: category },
    });
  };

  const trackWhatsappClick = (ubicacion: string) => {
    pushGtmEvent('click_whatsapp', { ubicacion, market });
    void trackEvent('whatsapp_click', { metadata: { ubicacion, uso: usoSlug } });
  };

  const add = (mode: 'cart' | 'checkout') => {
    if (logo.status === 'uploading') return;
    if (!selection || !quote) {
      setNeedsMeasure(true);
      setPickerOpen(true);
      return;
    }
    const hasLogo = logo.status === 'ready';
    const measureKey = `${selection.measure.ancho}x${selection.measure.largo}`.replace(/\./g, '_');
    const baseSlug = `personalizado-${usoSlug}-${measureKey}`;
    addItem(
      {
        title: `Sello para ${materialLabel} · ${formatMeasureCm(selection.measure.ancho, selection.measure.largo)}`,
        collection: 'Personalizado',
        material: 'Bronce',
        process: wizardStampProcess(usoSlug, buyMaterial),
        variantSize: stampCategoryVariantLabel(selection.category),
        price: quote.price,
        image: muestra.status === 'ready' && muestra.thumbnailUrl.length <= 180_000 ? muestra.thumbnailUrl : image,
        designSlug: hasLogo ? `${baseSlug}-${logo.solicitudId.slice(0, 8)}` : baseSlug,
        sizeCategory: selection.category,
        usoSlug,
        logoStatus: hasLogo ? 'subido' : 'pendiente',
        ...(hasLogo ? { mockupSolicitudId: logo.solicitudId } : {}),
      },
      { qty, openDrawer: mode === 'cart' }
    );
    void trackEvent('add_to_cart', {
      metadata: {
        origen: 'ficha',
        uso: usoSlug,
        categoria: selection.category,
        medida: measureKey,
        medida_propia: selection.custom,
        qty,
        con_logo: hasLogo,
        directo_a_pagar: mode === 'checkout',
      },
    });
    // El próximo sello arranca de cero (puede ser otro logo).
    clearLogo();
    setQtyState(1);
    if (mode === 'checkout') router.push('/checkout');
  };

  const value: ProductPurchaseState = {
    image,
    selection,
    unitPrice,
    qty,
    setQty: (update) => setQtyState((q) => Math.min(99, Math.max(1, update(q)))),
    logo,
    uploadLogo: (file) => void upload(file),
    clearLogo,
    muestra,
    openMuestraContact: () => {
      if (logo.status === 'ready' || uploadFailed) setContactOpen(true);
    },
    needsMeasure,
    pickerId,
    pickerOpen,
    openPicker: () => setPickerOpen(true),
    add,
    setSheetHost,
    sizeSteps,
    sliderActive,
    setSizeStep,
    commitSizeStep: (step) =>
      void trackEvent('ficha_medida_barra', {
        metadata: { uso: usoSlug, medida: `${step.w}x${step.h}`, categoria: step.category },
      }),
    trackWhatsappClick,
  };

  return (
    <ProductPurchaseContext.Provider value={value}>
      {children}

      {sheetHost && createPortal(<>
      <MuestraContactSheet
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        onSubmit={submitMuestraContact}
        logoPreview={logo.status === 'ready' ? logo.preview : ''}
        materialLabel={materialLabel}
        uploadFailed={uploadFailed}
      />

      <PanelSheet
        id={pickerId}
        open={pickerOpen}
        title="Elegí la medida"
        onClose={() => setPickerOpen(false)}
        layer="top"
      >
        <p className="mb-6 hidden max-w-md text-[13px] leading-relaxed text-neutral-600 md:block">
          Es la medida máxima del sello: ajustamos tu logo adentro, sin deformarlo. El precio depende del tamaño.
        </p>
        <div className="space-y-3 md:space-y-6">
          {STAMP_SIZE_CATEGORIES.map((cat) => {
            const q = quotes[cat.key];
            return (
              <section key={cat.key}>
                <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-neutral-200 pb-1.5 md:mb-2.5 md:pb-2">
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-neutral-900">
                    {categoryName(cat.key)}
                  </h3>
                  <p className="text-[14px] font-semibold tabular-nums text-neutral-950">
                    {formatMarketMoney(q.transferPrice, 'ar')}
                  </p>
                </div>
                <div className="grid grid-cols-5 gap-1 sm:grid-cols-6 sm:gap-1.5">
                  {sortedMeasures(q.measures).map((m) => {
                    const active =
                      !!selection && !selection.custom && selection.category === cat.key && sameMeasure(selection.measure, m);
                    return (
                      <button
                        key={`${m.ancho}x${m.largo}`}
                        type="button"
                        aria-pressed={active}
                        onClick={() => pickMeasure(cat.key, m)}
                        className={`h-9 border text-[13px] tabular-nums transition-colors duration-150 focus:outline-none sm:h-10 focus-visible:ring-2 focus-visible:ring-neutral-900 ${
                          active
                            ? 'border-neutral-900 bg-neutral-900 text-white'
                            : 'border-neutral-200 bg-white text-neutral-800 hover:border-neutral-900'
                        }`}
                      >
                        {chipLabel(m)}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <form onSubmit={submitCustom}>
            <div className="mb-2 border-b border-neutral-200 pb-1.5 md:mb-2.5 md:pb-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-neutral-900">Otra medida</h3>
            </div>
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor={`${pickerId}-ancho`}>Ancho en cm</label>
              <input
                id={`${pickerId}-ancho`}
                inputMode="decimal"
                placeholder="Ancho"
                value={customAncho}
                onChange={(e) => setCustomAncho(e.target.value)}
                className="h-10 w-full min-w-0 max-w-[8rem] border border-neutral-300 bg-white px-3 text-[14px] tabular-nums focus:border-neutral-900 focus:outline-none"
              />
              <span aria-hidden className="text-neutral-500">×</span>
              <label className="sr-only" htmlFor={`${pickerId}-alto`}>Alto en cm</label>
              <input
                id={`${pickerId}-alto`}
                inputMode="decimal"
                placeholder="Alto"
                value={customAlto}
                onChange={(e) => setCustomAlto(e.target.value)}
                className="h-10 w-full min-w-0 max-w-[8rem] border border-neutral-300 bg-white px-3 text-[14px] tabular-nums focus:border-neutral-900 focus:outline-none"
              />
              <span className="text-[13px] text-neutral-500">cm</span>
              <button
                type="submit"
                disabled={custom.status === 'loading'}
                className="h-10 shrink-0 bg-neutral-900 px-4 text-[12px] font-semibold uppercase tracking-wider text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {custom.status === 'loading' ? '…' : 'Usar'}
              </button>
            </div>
            {custom.status === 'error' && (
              <p role="alert" className="mt-2 text-[12.5px] text-red-700">{custom.message}</p>
            )}
            {custom.status === 'manual' && (
              <p role="alert" className="mt-2 text-[12.5px] leading-snug text-neutral-700">
                {formatMeasureCm(custom.measure.ancho, custom.measure.largo)} sale de los tamaños estándar.{' '}
                <a
                  href={whatsappHref(
                    `Hola Alcohn, quiero un sello para ${materialLabel} de ${formatMeasureCm(custom.measure.ancho, custom.measure.largo)}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackWhatsappClick('ficha_medida_especial')}
                  className="font-semibold text-neutral-950 underline underline-offset-2"
                >
                  Te lo cotizamos por WhatsApp
                </a>
                .
              </p>
            )}
            {(custom.status === 'idle' || custom.status === 'loading') && (
              <p className="mt-2 hidden text-[12px] leading-snug text-neutral-500 md:block">
                Hasta 15 × 6 cm. Te decimos en qué tamaño entra y su precio.
              </p>
            )}
          </form>

          {selection && (
            <div className="hidden items-center gap-5 border-t border-neutral-200 pt-5 md:flex">
              <SizeScale measure={selection.measure} className="h-auto w-[200px] shrink-0" />
              <p className="text-[12.5px] leading-snug text-neutral-600">
                Tu medida al lado de una tarjeta de crédito, en escala.
              </p>
            </div>
          )}
        </div>
      </PanelSheet>
      </>, sheetHost)}
    </ProductPurchaseContext.Provider>
  );
}

/**
 * Marca dónde se abren las hojas de la compra: en desktop se posicionan contra el panel fijo
 * (el ancestro con posición), así tapan solo el panel y no la página.
 */
export function PurchaseSheetHost() {
  const { setSheetHost } = useProductPurchase();
  return <div ref={setSheetHost} className="contents" />;
}
