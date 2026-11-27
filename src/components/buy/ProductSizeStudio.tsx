'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cotizarMm } from '@/lib/cotizador/fetchCotizacion';
import { INSTALLMENTS_WITHOUT_INTEREST, installmentAmountArs, TRANSFER_DISCOUNT_PERCENT } from '@/lib/installments';
import { trimLogoImageForPreview } from '@/lib/logoTrimClient';
import { formatMarketMoney } from '@/lib/markets/money';
import { displayWizardProductPrice } from '@/lib/markets/pricing';
import type { MarketCode } from '@/lib/markets/types';
import {
  logoMmFromLongSide,
  longSideRange,
  maxFitLongSide,
  PRODUCT_PHOTO,
  MOCKUP_PRODUCTS,
  productsForMaterial,
  resolveProductPlacement,
  SPOT_LABEL,
  zoomCrop,
  type MockupProduct,
  type ProductPlacement,
} from '@/lib/mockupScenes/products';

/* ------------------------------------------------------------------ */
/* Tipos y utilidades                                                  */
/* ------------------------------------------------------------------ */

export type ProductSizeChoice = {
  productId: string;
  widthMm: number;
  heightMm: number;
  priceCard: number | null;
  priceTransfer: number | null;
  /** La muestra real que se ve (logo sobre el producto, JPEG embebido), si ya está lista. */
  imageUrl: string | null;
  /** El detalle de cerca de esa muestra. */
  zoomUrl: string | null;
};

type Rect = { x: number; y: number; w: number; h: number };

type RenderResult = { imageUrl: string; zoomUrl: string | null };

type Quote = { card: number; transfer: number } | 'error';

/** 47 → "4,7" (cm, siempre con un decimal). */
function cm(mm: number): string {
  return (mm / 10).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Logo embebido (data URL), aunque venga como dirección web. */
async function logoAsDataUrl(url: string, signal?: AbortSignal): Promise<string> {
  if (url.startsWith('data:')) return url;
  const blob = await fetch(url, { signal }).then((r) => r.blob());
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

/**
 * Material del estudio para un uso del generador (`para-cuero` → `cuero`). Null si ese uso
 * todavía no tiene productos fotografiados (ahí el generador usa el paso de medida anterior).
 */
export function studioMaterialForUso(usoSlug?: string | null, material?: string | null): string | null {
  const fromUso = usoSlug?.startsWith('para-') ? usoSlug.slice(5) : null;
  const m = fromUso ?? material ?? null;
  return m && (STUDIO_MATERIALS as readonly string[]).includes(m) ? m : null;
}

/* Mismo lenguaje que la ficha de sellos por uso (ProductPurchasePanel). */
const label = 'text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500';
const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2';

function ArrowIcon({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.7}>
      <path d="M4 10h12M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Espera a que el valor se quede quieto un rato (para no pedir una muestra por cada px de la barra). */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

function useIsWide(query: string): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return wide;
}

/* ------------------------------------------------------------------ */
/* Vista de foto: la muestra real o, mientras llega, una vista rápida  */
/* ------------------------------------------------------------------ */

type PhotoViewProps = {
  product: MockupProduct;
  /** Parte de la foto que se ve (px de la foto, 3:2). */
  crop: Rect;
  place: ProductPlacement | null;
  logo: { dataUrl: string } | null;
  /** Muestra real (si ya está lista para esta medida). */
  realUrl: string | null;
  loading: boolean;
  label?: string;
  className?: string;
};

/**
 * Mientras se arma la muestra real (≈1 s), se ve la foto del producto con el logo superpuesto
 * en el lugar y la medida exactos: el cliente ve el cambio de tamaño al instante.
 */
function PhotoView({ product, crop, place, logo, realUrl, loading, label, className = '' }: PhotoViewProps) {
  const fits = place?.fits ?? true;
  const ppm = product.pxPerMm;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className={`relative aspect-[3/2] w-full overflow-hidden bg-[#ebe8e2] ${className}`}>
      {realUrl && fits ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={realUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/mockup-scenes/${product.file}`}
            alt=""
            className="absolute max-w-none select-none"
            draggable={false}
            style={{
              width: pct(PRODUCT_PHOTO.w, crop.w),
              height: pct(PRODUCT_PHOTO.h, crop.h),
              left: `-${pct(crop.x, crop.w)}`,
              top: `-${pct(crop.y, crop.h)}`,
            }}
          />
          {place && logo && (
            <div
              className={`absolute ${fits ? '' : 'outline-dashed outline-2 outline-red-600'}`}
              style={{
                left: pct(place.cx - (place.wMm * ppm) / 2 - crop.x, crop.w),
                top: pct(place.cy - (place.hMm * ppm) / 2 - crop.y, crop.h),
                width: pct(place.wMm * ppm, crop.w),
                height: pct(place.hMm * ppm, crop.h),
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logo.dataUrl}
                alt=""
                className="h-full w-full object-contain"
                style={{
                  mixBlendMode: 'multiply',
                  opacity: fits ? (product.material === 'madera' ? 0.82 : 0.5) : 0.55,
                  filter: fits ? 'sepia(1) saturate(1.6) brightness(0.45)' : 'none',
                }}
              />
            </div>
          )}
        </>
      )}
      {label && (
        <span className="absolute left-3 top-3 bg-[#f7f7f5]/90 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-900">
          {label}
        </span>
      )}
      {loading && fits && (
        <span className="absolute bottom-3 left-3 flex items-center gap-2 bg-[#f7f7f5]/90 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-800 backdrop-blur-sm">
          <span className="h-2.5 w-2.5 animate-spin rounded-full border-[1.5px] border-neutral-300 border-t-neutral-900" />
          Preparando la muestra
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Componente principal                                                */
/* ------------------------------------------------------------------ */

export type ProductSizeStudioProps = {
  /** Logo del cliente (data URL). */
  logoUrl: string | null;
  /** Material del generador (`madera` o `cuero`). */
  material: string;
  /** `auto` elige según el ancho de la pantalla. */
  layout?: 'auto' | 'web' | 'mobile';
  market?: MarketCode;
  /** Lado más largo inicial (mm). */
  initialLongMm?: number;
  onChoose?: (choice: ProductSizeChoice) => void;
  /** Analítica: cada interacción del estudio (producto, medida, "no entra", vista…). */
  onEvent?: (name: string, metadata: Record<string, unknown>) => void;
  /** Texto del botón principal (por defecto «Elegir 3,5 × 4,0 cm»). */
  ctaLabel?: string;
  /** Debajo del botón principal (p. ej. «Atrás» y la consulta por WhatsApp), con la medida que se ve. */
  footer?: ReactNode | ((current: { sizeLabel: string; price: number | null }) => ReactNode);
  /** Muestra pestañas para probar el logo en productos de otros materiales. */
  showMaterials?: boolean;
  className?: string;
};

/** Materiales que tienen productos, en el orden de la web. */
const STUDIO_MATERIALS = (['cuero', 'madera', 'ceramica', 'chocolate', 'lacre', 'pan', 'fruta', 'packaging'] as const).filter(
  (m) => Object.values(MOCKUP_PRODUCTS).some((p) => p.material === m),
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

/** Pestaña de texto con una línea debajo (materiales). */
const textTab = (on: boolean) =>
  `relative h-10 shrink-0 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors duration-150 ${focusRing} after:absolute after:inset-x-0 after:-bottom-px after:h-px after:transition-colors ${
    on ? 'text-neutral-950 after:bg-neutral-950' : 'text-neutral-400 after:bg-transparent hover:text-neutral-800'
  }`;

/**
 * "Elegí el tamaño": el logo sobre un producto real, con una barra para cambiar la medida,
 * el detalle de la marca de cerca, la medida exacta y el precio.
 */
export default function ProductSizeStudio({
  logoUrl,
  material,
  layout = 'auto',
  market = 'ar',
  initialLongMm,
  onChoose,
  onEvent,
  ctaLabel: ctaLabelProp,
  footer,
  showMaterials = false,
  className = '',
}: ProductSizeStudioProps) {
  const [mat, setMat] = useState(material);
  useEffect(() => setMat(material), [material]);
  const products = useMemo(() => productsForMaterial(mat), [mat]);
  const [productId, setProductId] = useState<string | null>(null);
  const product = products.find((p) => p.id === productId) ?? products[0] ?? null;

  const autoWide = useIsWide('(min-width: 900px)');
  const isWeb = layout === 'web' || (layout === 'auto' && autoWide);

  // Logo recortado (para la vista rápida y la proporción).
  const [logo, setLogo] = useState<{ dataUrl: string; aspect: number; ink: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    setLogo(null);
    if (!logoUrl) return;
    void trimLogoImageForPreview(logoUrl).then((t) => {
      if (!cancelled && t)
        setLogo({ dataUrl: t.dataUrl, aspect: t.widthPx / Math.max(1, t.heightPx), ink: t.inkRadiusFrac });
    });
    return () => {
      cancelled = true;
    };
  }, [logoUrl]);
  const aspect = logo?.aspect ?? null;
  // Hasta dónde llega el dibujo: un logo redondo entra más grande en un producto redondo.
  const ink = logo?.ink ?? 1;

  const range = useMemo(() => (aspect ? longSideRange(aspect) : { min: 10, max: 150 }), [aspect]);
  const maxFit = useMemo(
    () => (aspect && product ? maxFitLongSide(product, aspect, ink) : null),
    [aspect, product, ink],
  );

  // Medida: lado más largo del logo (mm). Es la decisión del cliente: no cambia al cambiar de objeto.
  const [longMm, setLongMm] = useState<number | null>(initialLongMm ?? null);
  useEffect(() => {
    if (longMm != null || !aspect) return;
    const start = maxFit != null ? Math.min(40, maxFit) : 40;
    setLongMm(clampNum(Math.round(start), range.min, range.max));
  }, [aspect, maxFit, range, longMm]);
  const L = longMm == null ? null : clampNum(longMm, range.min, range.max);

  const dims = aspect && L != null ? logoMmFromLongSide(aspect, L) : null;
  const place = useMemo(
    () =>
      product && aspect && dims
        ? resolveProductPlacement(product, aspect, { widthMm: dims.wMm, heightMm: dims.hMm }, ink)
        : null,
    [product, aspect, dims?.wMm, dims?.hMm, ink], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const fits = place?.fits ?? true;

  /* ----- Muestra real (servidor) ----- */
  const settledL = useSettled(L, 350);
  const cache = useRef(new Map<string, RenderResult>());
  const cacheLogo = useRef<string | null>(null);
  const [, bump] = useState(0);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (cacheLogo.current !== logoUrl) {
    cache.current.clear();
    cacheLogo.current = logoUrl;
  }
  const keyOf = (pid: string, mm: number) => `${pid}|${mm}`;
  const currentKey = product && L != null ? keyOf(product.id, L) : null;
  const current = currentKey ? cache.current.get(currentKey) ?? null : null;

  useEffect(() => {
    if (!logoUrl || !product || settledL == null || !aspect) return;
    const { wMm, hMm } = logoMmFromLongSide(aspect, settledL);
    if (!resolveProductPlacement(product, aspect, { widthMm: wMm, heightMm: hMm }, ink).fits) return;
    const key = keyOf(product.id, settledL);
    if (cache.current.has(key)) return;
    const controller = new AbortController();
    setLoadingKey(key);
    setFailed(false);
    // El servidor recibe el logo embebido: si viene como dirección (pedido retomado), se baja antes.
    logoAsDataUrl(logoUrl, controller.signal)
      .then((logo) =>
        fetch('/api/mockups/product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ logo, objeto: product.id, ladoMayorMm: settledL, tintaFrac: ink }),
          signal: controller.signal,
        }),
      )
      .then((r) => r.json())
      .then((j: { success?: boolean; imageUrl?: string; zoomUrl?: string | null }) => {
        if (j?.success && j.imageUrl) {
          cache.current.set(key, { imageUrl: j.imageUrl, zoomUrl: j.zoomUrl ?? null });
          bump((n) => n + 1);
        } else {
          setFailed(true);
        }
      })
      .catch((e: unknown) => {
        if ((e as { name?: string })?.name !== 'AbortError') setFailed(true);
      })
      .finally(() => setLoadingKey((k) => (k === key ? null : k)));
    return () => controller.abort();
  }, [logoUrl, product, settledL, aspect, ink]);

  const loading = Boolean(fits && currentKey && !current && !failed);

  /* ----- Precio ----- */
  const quoteW = dims ? Math.round(dims.wMm) : null;
  const quoteH = dims ? Math.max(1, Math.round(dims.hMm)) : null;
  const settledQuote = useSettled(quoteW && quoteH ? `${quoteW}x${quoteH}` : null, 300);
  const quotes = useRef(new Map<string, Quote>());
  const [, bumpQ] = useState(0);
  useEffect(() => {
    if (!settledQuote || quotes.current.has(settledQuote)) return;
    const [w, h] = settledQuote.split('x').map(Number);
    let cancelled = false;
    void cotizarMm(w, h).then((q) => {
      quotes.current.set(settledQuote, q ? { card: q.precio_link_ars, transfer: q.precio_transferencia_ars } : 'error');
      if (!cancelled) bumpQ((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [settledQuote]);
  const exactQuote = quoteW && quoteH ? quotes.current.get(`${quoteW}x${quoteH}`) ?? null : null;
  const lastQuote = useRef<Quote | null>(null);
  if (exactQuote) lastQuote.current = exactQuote;
  const quote = exactQuote ?? lastQuote.current;
  const quoteStale = !exactQuote && Boolean(lastQuote.current);

  /* ----- Vista grande / chica (celular) ----- */
  const [bigView, setBigView] = useState<'producto' | 'detalle'>('producto');

  /* ----- Analítica ----- */
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  // Último estado visto: los botones lo leen después del render para medir la medida nueva.
  const latestRef = useRef<{ productId: string | null; longMm: number | null; medida: string | null; fits: boolean }>({
    productId: null,
    longMm: null,
    medida: null,
    fits: true,
  });
  latestRef.current = {
    productId: product?.id ?? null,
    longMm: L,
    medida: dims ? `${Math.round(dims.wMm)}x${Math.round(dims.hMm)}` : null,
    fits,
  };
  // "No entra": solo si la medida queda quieta un momento (no en cada px de la barra).
  useEffect(() => {
    if (fits || L == null || !product) return;
    const t = setTimeout(
      () =>
        onEventRef.current?.('size_studio_no_entra', {
          material: mat,
          producto: product.id,
          lado_mayor_mm: L,
          entra_hasta_mm: maxFit,
        }),
      700,
    );
    return () => clearTimeout(t);
  }, [fits, L, product, mat, maxFit]);

  /* ----- Web: ocupa justo el alto que queda en la pantalla (todo a la vista, sin scroll) ----- */
  const webRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ h: number; cols: string } | null>(null);
  useEffect(() => {
    if (!isWeb) return;
    const measure = () => {
      const el = webRef.current;
      if (!el) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const h = Math.max(420, Math.floor(vh - top - 20));
      // Columnas: riel · pieza · panel. La pieza mide justo lo que ocupa la foto (3:2) en el alto
      // disponible, así no queda aire muerto a su lado; el panel se queda con el resto.
      const rail = clampNum(vw * 0.065, 92, 124);
      const gap = clampNum(vw * 0.03, 24, 56);
      const tabsRow = 40 + clampNum(vh * 0.026, 16, 28);
      const byHeight = (h - tabsRow - 76) * 1.5;
      const maxMain = el.clientWidth - rail - gap * 2 - 340;
      const main = Math.floor(Math.max(240, Math.min(byHeight, maxMain)));
      const cols = `${rail}px ${main}px minmax(340px, 1fr)`;
      setFit((f) => (f && f.h === h && f.cols === cols ? f : { h, cols }));
    };
    measure();
    window.addEventListener('resize', measure);
    // Lo de arriba puede cambiar de alto (avisos, fuentes): se vuelve a medir.
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    return () => {
      window.removeEventListener('resize', measure);
      ro.disconnect();
    };
  }, [isWeb]);

  const changeL = useCallback(
    (next: number) => setLongMm(clampNum(Math.round(next), range.min, range.max)),
    [range],
  );

  if (!products.length || !product) return null;

  if (!logoUrl || !logo || L == null || !dims) {
    return (
      <div
        className={`flex aspect-[3/2] w-full items-center justify-center bg-[#ebe8e2] text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500 ${className}`}
      >
        {logoUrl ? 'Cargando tu logo…' : 'Subí tu logo para verlo en un producto.'}
      </div>
    );
  }

  const fullCrop: Rect = { x: 0, y: 0, w: PRODUCT_PHOTO.w, h: PRODUCT_PHOTO.h };
  const zCrop: Rect = place ? zoomCrop(product, place) : fullCrop;
  const sizeText = `${cm(dims.wMm)} × ${cm(dims.hMm)} cm`;
  const productLine = `${product.label} de ${product.sizeText}`;

  const viewOf = (kind: 'producto' | 'detalle', showLoading = true) => (
    <PhotoView
      product={product}
      crop={kind === 'producto' ? fullCrop : zCrop}
      place={place}
      logo={logo}
      realUrl={(kind === 'producto' ? current?.imageUrl : current?.zoomUrl) ?? null}
      loading={showLoading && loading}
    />
  );
  const productView = viewOf('producto');
  const zoomView = viewOf('detalle');

  const emit = (name: string, metadata: Record<string, unknown> = {}) =>
    onEventRef.current?.(name, { material: mat, ...metadata });
  /** Medida cambiada (al soltar la barra o tocar − / +): se lee después del render. */
  const emitSize = (via: string) =>
    setTimeout(() => {
      const c = latestRef.current;
      emit('size_studio_medida', {
        via,
        producto: c.productId,
        lado_mayor_mm: c.longMm,
        medida_mm: c.medida,
        entra: c.fits,
      });
    }, 0);

  const footerNode =
    typeof footer === 'function'
      ? footer({
          sizeLabel: `${cm(dims.wMm)} × ${cm(dims.hMm)} cm`,
          price:
            exactQuote && exactQuote !== 'error'
              ? market === 'ar'
                ? exactQuote.card
                : displayWizardProductPrice(exactQuote.card, exactQuote.transfer, market)
              : null,
        })
      : footer;

  /* ----- Piezas compartidas ----- */
  const pctOf = (v: number) => clampNum(((v - range.min) / Math.max(1, range.max - range.min)) * 100, 0, 100);
  const atPct = pctOf(L);
  const fitPct = maxFit != null ? pctOf(maxFit) : 100;
  const rangeStyle = { '--pss-at': `${atPct}%`, '--pss-fit': `${fitPct}%` } as CSSProperties;
  const productIndex = products.findIndex((p) => p.id === product.id);
  const productName = product.label.toLowerCase();

  const stepBtn = `flex h-10 w-10 items-center justify-center text-neutral-900 transition-colors duration-150 hover:bg-neutral-100 active:bg-neutral-200 disabled:opacity-30 disabled:hover:bg-transparent ${focusRing}`;

  const sizeReadout = (big: boolean) => (
    <span
      className={`font-semibold leading-none tracking-[-0.035em] tabular-nums text-neutral-950 ${
        big ? 'text-[clamp(2.125rem,4.6vh,2.875rem)]' : 'text-[1.875rem]'
      }`}
    >
      {cm(dims.wMm)}
      <span className="px-[0.14em] font-light text-neutral-400">×</span>
      {cm(dims.hMm)}
      <span className="pl-1.5 text-[0.42em] font-medium uppercase tracking-[0.12em] text-neutral-500">cm</span>
    </span>
  );

  const sizeControl = (big: boolean) => (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className={label}>Medida del sello</p>
          <p className="mt-2.5" aria-live="polite">
            {sizeReadout(big)}
          </p>
        </div>
        <div className="flex shrink-0 border border-neutral-300 bg-white">
          <button
            type="button"
            className={stepBtn}
            aria-label="Achicar medio centímetro"
            disabled={L <= range.min}
            onClick={() => {
              changeL(L - 5);
              emitSize('menos');
            }}
          >
            <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M5 10h10" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className={`${stepBtn} border-l border-neutral-300`}
            aria-label="Agrandar medio centímetro"
            disabled={L >= range.max}
            onClick={() => {
              changeL(L + 5);
              emitSize('mas');
            }}
          >
            <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M5 10h10M10 5v10" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* Barra: tramo recorrido en negro, lo que entra en gris y lo que no entra en rojo tenue. */}
      <div className="relative mt-4">
        <input
          type="range"
          className="pss-range w-full"
          min={range.min}
          max={range.max}
          step={1}
          value={L}
          style={rangeStyle}
          aria-label="Tamaño del sello"
          aria-valuetext={`${cm(dims.wMm)} por ${cm(dims.hMm)} centímetros`}
          onChange={(e) => changeL(Number(e.target.value))}
          onPointerUp={() => emitSize('barra')}
          onKeyUp={() => emitSize('teclado')}
        />
        {maxFit != null && fitPct < 100 && (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 h-3 w-px -translate-y-1/2 bg-neutral-950"
            style={{ left: `calc(8px + (100% - 16px) * ${fitPct / 100})` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[9.5px] font-semibold uppercase leading-none tracking-[0.1em] text-neutral-400">
        <span>{cm(range.min)} cm</span>
        <span>{cm(range.max)} cm</span>
      </div>

      <div className="mt-4 min-h-[22px] text-[13px] leading-snug" aria-live="polite">
        {!fits ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-l-2 border-red-700 pl-3 text-red-800">
            <span>
              {maxFit != null
                ? `No entra en ${productName}: entra hasta ${cm(maxFit)} cm.`
                : `Tu logo no entra en ${productName}. Probá otro producto.`}
            </span>
            {maxFit != null && (
              <button
                type="button"
                onClick={() => {
                  changeL(maxFit);
                  emit('size_studio_usar_maximo', { lado_mayor_mm: maxFit });
                }}
                className={`group inline-flex min-h-[36px] items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-neutral-950 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-950 ${focusRing}`}
              >
                Usar {cm(maxFit)} cm
                <ArrowIcon className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
              </button>
            )}
          </div>
        ) : (
          <p className="text-neutral-600">
            {maxFit != null ? (
              <>
                En {productName} entra hasta{' '}
                <span className="font-semibold tabular-nums text-neutral-950">{cm(maxFit)} cm</span>
              </>
            ) : place ? (
              SPOT_LABEL[place.spot]
            ) : null}
          </p>
        )}
      </div>
    </div>
  );

  const money = (v: number) => formatMarketMoney(v, market);
  const isAr = market === 'ar';
  const localPrice = (q: { card: number; transfer: number }) => displayWizardProductPrice(q.card, q.transfer, market);
  const priceNote = (text: string) => <p className="text-right text-[13px] text-neutral-500">{text}</p>;

  /** Precio como en la ficha: transferencia grande, tarjeta y cuotas debajo. */
  const priceBlock = () => {
    if (quote === 'error') return priceNote('Te pasamos el precio de esta medida por WhatsApp.');
    if (!quote) return priceNote('Calculando precio…');
    if (!isAr) {
      return (
        <div className={`flex flex-col items-end text-right transition-opacity duration-200 ${quoteStale ? 'opacity-45' : ''}`}>
          <p className={`${label} pb-2`}>Precio del sello</p>
          <p className="text-[clamp(2.125rem,4.6vh,2.875rem)] font-semibold leading-none tracking-[-0.035em] tabular-nums text-neutral-950">
            {money(localPrice(quote))}
          </p>
          <p className="pt-2.5 text-[13px] leading-snug text-neutral-600">El envío DHL se suma en el checkout.</p>
        </div>
      );
    }
    return (
      <div className={`flex flex-col items-end text-right transition-opacity duration-200 ${quoteStale ? 'opacity-45' : ''}`}>
        <p className={`${label} pb-2`}>Precio por transferencia</p>
        <div className="flex items-center gap-3">
          <span className="border border-[rgba(123,81,49,0.3)] bg-[rgba(184,132,79,0.1)] px-2 py-1 text-[10.5px] font-semibold uppercase leading-none tracking-[0.1em] text-[var(--alcohn-bronze-dark)]">
            {TRANSFER_DISCOUNT_PERCENT}% off
          </span>
          <p className="text-[clamp(2.125rem,4.6vh,2.875rem)] font-semibold leading-none tracking-[-0.035em] tabular-nums text-neutral-950">
            {money(quote.transfer)}
          </p>
        </div>
        <p className="pt-2.5 text-[13px] leading-snug text-neutral-600 [@media(max-height:680px)]:hidden">
          o {money(quote.card)} con tarjeta, en {INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés de{' '}
          <span className="font-semibold tabular-nums text-neutral-950">
            {money(installmentAmountArs(quote.card, 'link'))}
          </span>
        </p>
      </div>
    );
  };

  const priceReady = Boolean(exactQuote && exactQuote !== 'error');
  const choose = () => {
    if (!fits || !priceReady) return;
    emit('size_studio_elegir', {
      producto: product.id,
      medida_mm: `${Math.round(dims.wMm)}x${Math.round(dims.hMm)}`,
      precio: exactQuote && exactQuote !== 'error' ? exactQuote.card : null,
    });
    onChoose?.({
      productId: product.id,
      widthMm: Math.round(dims.wMm),
      heightMm: Math.round(dims.hMm),
      priceCard: exactQuote && exactQuote !== 'error' ? exactQuote.card : null,
      priceTransfer: exactQuote && exactQuote !== 'error' ? exactQuote.transfer : null,
      imageUrl: current?.imageUrl ?? null,
      zoomUrl: current?.zoomUrl ?? null,
    });
  };

  const ctaLabel = !fits
    ? 'Elegí una medida que entre'
    : quote === 'error'
      ? 'Consultanos el precio por WhatsApp'
      : !priceReady
        ? 'Calculando precio…'
        : ctaLabelProp ?? `Elegir ${sizeText}`;
  const cta = (tall: boolean) => (
    <button
      type="button"
      onClick={choose}
      disabled={!fits || !priceReady}
      className={`group flex w-full items-center justify-center gap-2.5 whitespace-nowrap bg-neutral-950 px-5 text-[12.5px] font-semibold uppercase tracking-[0.1em] text-white hover:bg-neutral-800 hover:shadow-[0_14px_28px_-14px_rgba(17,16,14,0.6)] active:bg-black disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600 disabled:shadow-none ${
        tall ? 'h-14' : 'h-12'
      } ${focusRing}`}
    >
      <span className="tabular-nums">{ctaLabel}</span>
      {fits && priceReady && <ArrowIcon className="transition-transform duration-300 group-hover:translate-x-1" />}
    </button>
  );

  /** Ficha técnica de la pieza, como el rótulo de una obra. */
  const placardItems = [
    {
      k: 'Pieza',
      v: (
        <>
          {product.label}
          <span className="font-normal text-neutral-500"> · {product.sizeText}</span>
        </>
      ),
      strong: false,
    },
    { k: 'Ubicación', v: place ? SPOT_LABEL[place.spot] : '—', strong: false },
    { k: 'Tu marca', v: sizeText, strong: true },
  ];
  const placard = (
    <dl className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] border-y border-neutral-200">
      {placardItems.map((it, i) => (
        <div key={it.k} className={`min-w-0 py-3.5 ${i > 0 ? 'border-l border-neutral-200 pl-[clamp(0.75rem,1.5vw,1.25rem)]' : ''}`}>
          <dt className={`truncate ${label}`}>{it.k}</dt>
          <dd
            className={`mt-1 truncate text-[14px] leading-snug ${it.strong ? 'font-semibold tabular-nums' : 'font-medium'} ${
              it.strong && !fits ? 'text-red-800' : 'text-neutral-950'
            }`}
          >
            {it.v}
          </dd>
        </div>
      ))}
    </dl>
  );

  const productTile = (p: MockupProduct, extra = '') => {
    const on = p.id === product.id;
    const pFit = aspect ? maxFitLongSide(p, aspect, ink) : null;
    const fitsHere = pFit != null && L <= pFit;
    return (
      <button
        key={p.id}
        type="button"
        aria-pressed={on}
        onClick={() => {
          setProductId(p.id);
          if (p.id !== product.id) emit('size_studio_producto', { producto: p.id, entra: fitsHere });
        }}
        className={`group block min-w-0 text-left focus:outline-none ${extra}`}
      >
        <span
          className={`block overflow-hidden bg-[#ebe8e2] outline outline-1 outline-offset-[3px] transition-[outline-color] duration-200 group-focus-visible:outline-2 group-focus-visible:outline-neutral-950 ${
            on ? 'outline-neutral-950' : 'outline-transparent group-hover:outline-neutral-300'
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/mockup-scenes/productos/mini/${p.file.split('/').pop()}`}
            alt=""
            className={`aspect-[3/2] w-full object-cover transition-[transform,opacity] duration-500 group-hover:scale-[1.04] ${
              fitsHere ? '' : 'opacity-40 grayscale'
            }`}
            loading="lazy"
          />
        </span>
        <span
          className={`mt-2.5 block truncate text-[12.5px] leading-tight ${
            on ? 'font-semibold text-neutral-950' : 'font-medium text-neutral-700'
          }`}
        >
          {p.label}
        </span>
        <span
          className={`mt-1 block truncate text-[9.5px] font-semibold uppercase tracking-[0.1em] ${
            fitsHere ? 'text-neutral-400' : 'text-red-700'
          }`}
        >
          {fitsHere ? p.sizeText : 'No entra'}
        </span>
      </button>
    );
  };

  const counter = (
    <span className="text-[11px] font-medium tabular-nums tracking-[0.08em] text-neutral-400">
      {String(productIndex + 1).padStart(2, '0')} / {String(products.length).padStart(2, '0')}
    </span>
  );

  /** Pestañas de material (solo si se pidieron). */
  const materialTabs = showMaterials ? (
    <div className="flex items-end gap-x-[clamp(1rem,1.6vw,1.75rem)]" role="group" aria-label="Material del producto">
      {STUDIO_MATERIALS.map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mat === m}
          className={textTab(mat === m)}
          onClick={(e) => {
            setMat(m);
            setProductId(null);
            e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
          }}
        >
          {MATERIAL_LABEL[m]}
        </button>
      ))}
    </div>
  ) : null;

  const failedNote = failed ? (
    <p className="text-[12.5px] leading-snug text-neutral-500">
      No pudimos armar la muestra real; lo que ves es una vista aproximada con la medida exacta.
    </p>
  ) : null;

  /* ----- Versión web ----- */
  if (isWeb) {
    // Las fotos van en cajas que miden su lugar (container queries): ocupan todo lo que pueden
    // sin pasarse del alto, así la composición entera entra en una pantalla.
    const fitBox = 'relative min-h-0 [container-type:size]';
    return (
      // Grilla de tres columnas, como una ficha de galería:
      //  riel de productos (angosto) · la pieza con tu marca (protagonista) · medida y compra.
      // Arriba de las dos primeras, los materiales; el panel ocupa todo el alto.
      <div
        ref={webRef}
        style={{
          height: fit?.h ?? 'calc(100svh - 220px)',
          gridTemplateColumns: fit?.cols ?? 'clamp(92px,6.5vw,124px) minmax(0,1fr) clamp(340px,28vw,520px)',
        }}
        className={`grid grid-rows-[auto_minmax(0,1fr)] gap-x-[clamp(1.5rem,3vw,3.5rem)] ${className}`}
      >
        <div className="col-span-2 col-start-1 row-start-1 mb-[clamp(1rem,2.6vh,1.75rem)] flex items-end justify-between gap-6 border-b border-neutral-200">
          <div className="min-w-0 overflow-x-auto [scrollbar-width:none]">
            {materialTabs ?? <p className={`pb-3 ${label}`}>Tu marca en un producto real</p>}
          </div>
          <span className="shrink-0 pb-3">{counter}</span>
        </div>

        {/* Riel: los productos donde probar la marca, en columna; si no entran, se desliza. */}
        <nav aria-label="Probalo en otro producto" className="col-start-1 row-start-2 flex min-h-0 flex-col">
          <p className={`shrink-0 pb-3 ${label}`}>Probalo en</p>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-1 pb-2 pt-1 [scrollbar-width:none]">
            {products.map((p) => productTile(p))}
          </div>
        </nav>

        {/* La pieza: protagonista. Foto + rótulo con el mismo ancho, lo más grande que entre. */}
        <div className={`col-start-2 row-start-2 ${fitBox}`}>
          <figure style={{ width: 'max(0px, min(100cqw, (100cqh - 76px) * 1.5))' }}>
            {productView}
            <figcaption className="mt-3">{placard}</figcaption>
          </figure>
        </div>

        <div className="col-start-3 row-span-2 row-start-1 flex min-h-0 min-w-0 flex-col">
          <header className="shrink-0">
            <p className={label}>Tu sello · medida</p>
            <h2 className="mt-2 text-[clamp(1.875rem,4.2vh,2.75rem)] font-semibold leading-[1.02em] tracking-[-0.03em] text-neutral-950">
              Elegí el tamaño
            </h2>
          </header>

          {/* El detalle toma el alto que sobra; en pantallas bajas se achica y nunca empuja el botón. */}
          <div className={`mt-[clamp(0.75rem,2vh,1.5rem)] flex-1 ${fitBox}`}>
            <figure className="pss-zoom" style={{ width: 'max(0px, min(100cqw, (100cqh - 28px) * 1.5))' }}>
              {zoomView}
              <figcaption className={`mt-2 whitespace-nowrap ${label}`}>Detalle · de cerca</figcaption>
            </figure>
          </div>

          <div className="mt-[clamp(0.75rem,2vh,1.25rem)] shrink-0 border-t border-neutral-200 pt-[clamp(0.75rem,2vh,1.25rem)]">
            {sizeControl(true)}
          </div>
          <div className="mt-[clamp(0.25rem,1vh,0.75rem)] shrink-0 border-t border-neutral-200 pt-[clamp(0.75rem,2vh,1.25rem)]">
            {priceBlock()}
          </div>
          <div className="mt-[clamp(0.75rem,2vh,1.25rem)] shrink-0">{cta(true)}</div>
          {footerNode && <div className="mt-[clamp(0.5rem,1.4vh,0.875rem)] shrink-0">{footerNode}</div>}
          {failedNote && <div className="mt-2 shrink-0">{failedNote}</div>}
        </div>
      </div>
    );
  }

  /* ----- Versión celular ----- */
  // Nada encima de la foto: la vista (producto / de cerca) se cambia con un selector debajo.
  const viewBtn = (on: boolean) =>
    `h-9 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] transition-colors duration-150 ${focusRing} ${
      on ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-600 hover:text-neutral-950'
    }`;
  return (
    <div className={`flex flex-col ${className}`}>
      <header className="px-1 pb-4">
        <p className={label}>Tu sello · medida</p>
        <h2 className="mt-2 text-[2rem] font-semibold leading-[1.02em] tracking-[-0.03em] text-neutral-950">
          Elegí el tamaño
        </h2>
        <p className="mt-2 text-[14px] leading-relaxed text-neutral-700">
          Mové la barra y mirá cómo queda en un producto real.
        </p>
      </header>

      {materialTabs && (
        <div className="-mx-3 mb-4 overflow-x-auto border-b border-neutral-200 px-4 [scrollbar-width:none]">
          {materialTabs}
        </div>
      )}

      <figure>
        {viewOf(bigView)}
        <figcaption className="flex items-center justify-between gap-3 border-b border-neutral-200 px-1 py-2.5">
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13px] font-medium text-neutral-950">{product.label}</span>
            <span className="mt-0.5 block truncate text-[9.5px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
              {product.sizeText}
            </span>
          </span>
          <span className="flex shrink-0 border border-neutral-300" role="group" aria-label="Vista">
            <button
              type="button"
              aria-pressed={bigView === 'producto'}
              className={viewBtn(bigView === 'producto')}
              onClick={() => {
                setBigView('producto');
                emit('size_studio_vista', { vista: 'producto' });
              }}
            >
              Producto
            </button>
            <button
              type="button"
              aria-pressed={bigView === 'detalle'}
              className={`border-l border-neutral-300 ${viewBtn(bigView === 'detalle')}`}
              onClick={() => {
                setBigView('detalle');
                emit('size_studio_vista', { vista: 'detalle' });
              }}
            >
              De cerca
            </button>
          </span>
        </figcaption>
      </figure>

      <div className="space-y-9 px-1 pb-6 pt-6">
        {sizeControl(false)}
        <div>
          <div className="flex items-baseline justify-between gap-3 border-b border-neutral-200 pb-2.5">
            <p className={label}>Probalo en otro producto</p>
            {counter}
          </div>
          {/* Fila deslizable: entran tres y asoma el cuarto. */}
          <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 pt-4 [scrollbar-width:none]">
            {products.map((p) => productTile(p, 'w-[30%] shrink-0 snap-start'))}
          </div>
        </div>
        {failedNote}
        {footerNode}
      </div>

      <div className="sticky bottom-0 z-10 -mx-3 border-t border-[var(--alcohn-line-strong)] bg-[#f7f7f5] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_30px_rgba(17,16,14,0.1)]">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-neutral-500">
              {isAr ? 'Por transferencia' : 'Precio del sello'}
            </p>
            <div className={`mt-1 flex items-center gap-2 transition-opacity ${quoteStale ? 'opacity-45' : ''}`}>
              <span className="text-[1.375rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-neutral-950">
                {quote && quote !== 'error' ? money(isAr ? quote.transfer : localPrice(quote)) : '—'}
              </span>
              {isAr && <span className="border border-[rgba(123,81,49,0.3)] bg-[rgba(184,132,79,0.1)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--alcohn-bronze-dark)]">
                {TRANSFER_DISCOUNT_PERCENT}% off
              </span>}
            </div>
          </div>
          <p className="shrink-0 text-right text-[11.5px] leading-tight text-neutral-600">
            Sello de
            <br />
            <span className="text-[14px] font-semibold tabular-nums text-neutral-950">{sizeText}</span>
          </p>
        </div>
        {cta(false)}
      </div>
    </div>
  );
}
