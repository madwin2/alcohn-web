'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cotizarMm } from '@/lib/cotizador/fetchCotizacion';
import { INSTALLMENTS_WITHOUT_INTEREST, installmentAmountArs } from '@/lib/installments';
import { trimLogoImageForPreview } from '@/lib/logoTrimClient';
import { formatMarketMoney } from '@/lib/markets/money';
import type { MarketCode } from '@/lib/markets/types';
import {
  logoMmFromLongSide,
  longSideRange,
  maxFitLongSide,
  PRODUCT_PHOTO,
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
};

type Rect = { x: number; y: number; w: number; h: number };

type RenderResult = { imageUrl: string; zoomUrl: string | null };

type Quote = { card: number; transfer: number } | 'error';

/** 47 → "4,7" (cm, siempre con un decimal). */
function cm(mm: number): string {
  return (mm / 10).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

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
    <div className={`relative aspect-[3/2] w-full overflow-hidden bg-[#e9e5dd] ${className}`}>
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
        <span className="absolute left-2 top-2 bg-white/90 px-2 py-1 text-[12px] font-semibold text-neutral-900">
          {label}
        </span>
      )}
      {loading && fits && (
        <span className="absolute bottom-2 left-2 bg-neutral-950/80 px-2 py-1 text-[12px] font-medium text-white">
          Preparando la muestra…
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
  className?: string;
};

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
  className = '',
}: ProductSizeStudioProps) {
  const products = useMemo(() => productsForMaterial(material), [material]);
  const [productId, setProductId] = useState<string | null>(null);
  const product = products.find((p) => p.id === productId) ?? products[0] ?? null;

  const autoWide = useIsWide('(min-width: 900px)');
  const isWeb = layout === 'web' || (layout === 'auto' && autoWide);

  // Logo recortado (para la vista rápida y la proporción).
  const [logo, setLogo] = useState<{ dataUrl: string; aspect: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    setLogo(null);
    if (!logoUrl) return;
    void trimLogoImageForPreview(logoUrl).then((t) => {
      if (!cancelled && t) setLogo({ dataUrl: t.dataUrl, aspect: t.widthPx / Math.max(1, t.heightPx) });
    });
    return () => {
      cancelled = true;
    };
  }, [logoUrl]);
  const aspect = logo?.aspect ?? null;

  const range = useMemo(() => (aspect ? longSideRange(aspect) : { min: 10, max: 150 }), [aspect]);
  const maxFit = useMemo(
    () => (aspect && product ? maxFitLongSide(product, aspect) : null),
    [aspect, product],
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
        ? resolveProductPlacement(product, aspect, { widthMm: dims.wMm, heightMm: dims.hMm })
        : null,
    [product, aspect, dims?.wMm, dims?.hMm], // eslint-disable-line react-hooks/exhaustive-deps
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
    if (!resolveProductPlacement(product, aspect, { widthMm: wMm, heightMm: hMm }).fits) return;
    const key = keyOf(product.id, settledL);
    if (cache.current.has(key)) return;
    const controller = new AbortController();
    setLoadingKey(key);
    setFailed(false);
    fetch('/api/mockups/product', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ logo: logoUrl, objeto: product.id, ladoMayorMm: settledL }),
      signal: controller.signal,
    })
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
  }, [logoUrl, product, settledL, aspect]);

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

  const changeL = useCallback(
    (next: number) => setLongMm(clampNum(Math.round(next), range.min, range.max)),
    [range],
  );

  if (!products.length || !product) return null;

  if (!logoUrl || !logo || L == null || !dims) {
    return (
      <div className={`flex aspect-[3/2] w-full items-center justify-center bg-[#e9e5dd] text-[14px] text-neutral-600 ${className}`}>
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

  /* ----- Piezas compartidas ----- */
  const pctOf = (v: number) => ((v - range.min) / Math.max(1, range.max - range.min)) * 100;
  const fitPct = maxFit != null ? pctOf(maxFit) : 0;
  const trackStyle = {
    '--alc-track': `linear-gradient(to right, var(--alcohn-bronze) 0 ${pctOf(L)}%, #d8d3ca ${pctOf(L)}% ${fitPct}%, #efc9bd ${fitPct}% 100%)`,
  } as React.CSSProperties;

  const stepBtn =
    'flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--alcohn-line-strong)] bg-white text-[22px] font-medium text-neutral-900 active:scale-[0.97] disabled:opacity-40';

  const sizeControl = (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-medium text-neutral-700">Tamaño del sello</span>
        <span className="text-[24px] font-semibold tabular-nums text-neutral-950">{sizeText}</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <button
          type="button"
          className={stepBtn}
          aria-label="Achicar medio centímetro"
          disabled={L <= range.min}
          onClick={() => changeL(L - 5)}
        >
          −
        </button>
        <input
          type="range"
          className="alc-size-range"
          min={range.min}
          max={range.max}
          step={1}
          value={L}
          style={trackStyle}
          aria-label="Tamaño del sello"
          aria-valuetext={`${cm(dims.wMm)} por ${cm(dims.hMm)} centímetros`}
          onChange={(e) => changeL(Number(e.target.value))}
        />
        <button
          type="button"
          className={stepBtn}
          aria-label="Agrandar medio centímetro"
          disabled={L >= range.max}
          onClick={() => changeL(L + 5)}
        >
          +
        </button>
      </div>
      <div className="mt-0.5 flex justify-between px-14 text-[12px] text-neutral-500">
        <span>{cm(range.min)} cm</span>
        <span>{cm(range.max)} cm</span>
      </div>
      <div className="mt-2 min-h-[24px] text-[13.5px] leading-snug" aria-live="polite">
        {!fits ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border border-red-200 bg-red-50 px-3 py-2 text-red-900">
            <span>
              {maxFit != null
                ? `No entra en ${product.label.toLowerCase()}. Entra hasta ${cm(maxFit)} cm.`
                : `Tu logo no entra en ${product.label.toLowerCase()}. Probá otro producto.`}
            </span>
            {maxFit != null && (
              <button
                type="button"
                onClick={() => changeL(maxFit)}
                className="min-h-[40px] border border-red-900 bg-white px-3 text-[13.5px] font-semibold text-red-900"
              >
                Usar {cm(maxFit)} cm
              </button>
            )}
          </div>
        ) : (
          <span className="text-neutral-700">
            {place ? SPOT_LABEL[place.spot] : ''}
            {maxFit != null ? ` · en ${product.label.toLowerCase()} entra hasta ${cm(maxFit)} cm` : ''}
          </span>
        )}
      </div>
    </div>
  );

  const money = (v: number) => formatMarketMoney(v, market);
  const priceBlock = (compact: boolean) => {
    if (quote === 'error') {
      return <p className="text-[13.5px] text-neutral-600">Te pasamos el precio de esta medida por WhatsApp.</p>;
    }
    if (!quote) {
      return <p className="text-[13.5px] text-neutral-500">Calculando precio…</p>;
    }
    return compact ? (
      <div className={`leading-tight transition-opacity ${quoteStale ? 'opacity-50' : ''}`}>
        <div className="text-[18px] font-semibold tabular-nums text-neutral-950">{money(quote.card)}</div>
        <div className="text-[12px] text-neutral-600">
          {INSTALLMENTS_WITHOUT_INTEREST} cuotas de {money(installmentAmountArs(quote.card, 'link'))}
        </div>
      </div>
    ) : (
      <div className={`space-y-1 transition-opacity ${quoteStale ? 'opacity-50' : ''}`}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[14px] text-neutral-700">Con tarjeta</span>
          <span className="text-[22px] font-semibold tabular-nums text-neutral-950">{money(quote.card)}</span>
        </div>
        <div className="text-right text-[12.5px] text-neutral-600">
          o {INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés de {money(installmentAmountArs(quote.card, 'link'))}
        </div>
        <div className="flex items-baseline justify-between gap-2 text-emerald-800">
          <span className="text-[14px]">Transferencia (15% off)</span>
          <span className="text-[16px] font-semibold tabular-nums">{money(quote.transfer)}</span>
        </div>
      </div>
    );
  };

  const choose = () =>
    onChoose?.({
      productId: product.id,
      widthMm: Math.round(dims.wMm),
      heightMm: Math.round(dims.hMm),
      priceCard: exactQuote && exactQuote !== 'error' ? exactQuote.card : null,
      priceTransfer: exactQuote && exactQuote !== 'error' ? exactQuote.transfer : null,
    });

  const ctaLabel = fits ? `Elegir ${sizeText}` : 'Elegí una medida que entre';
  const cta = (
    <button
      type="button"
      onClick={choose}
      disabled={!fits}
      className="flex min-h-[52px] w-full items-center justify-center bg-[var(--alcohn-ink)] px-4 text-[15px] font-semibold text-white active:scale-[0.99] disabled:bg-neutral-400"
    >
      {ctaLabel}
    </button>
  );

  const productPicker = (cols: string) => (
    <div>
      <p className="mb-2 text-[14px] font-medium text-neutral-700">Probalo en</p>
      <div className={`grid gap-2 ${cols}`}>
        {products.map((p) => {
          const on = p.id === product.id;
          const pFit = aspect ? maxFitLongSide(p, aspect) : null;
          const fitsHere = pFit != null && L <= pFit;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => setProductId(p.id)}
              className={`group flex flex-col border bg-white text-left ${
                on ? 'border-[var(--alcohn-ink)] shadow-[inset_0_0_0_1px_var(--alcohn-ink)]' : 'border-[var(--alcohn-line)]'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/mockup-scenes/productos/mini/${p.file.split('/').pop()}`}
                alt=""
                className={`aspect-[3/2] w-full object-cover ${fitsHere ? '' : 'opacity-50'}`}
                loading="lazy"
              />
              <span className="px-1.5 py-1.5 text-[12.5px] font-medium leading-tight text-neutral-900">
                {p.label}
                <span className={`block text-[11.5px] font-normal ${fitsHere ? 'text-neutral-500' : 'text-red-800'}`}>
                  {fitsHere ? p.sizeText : 'No entra'}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const failedNote = failed ? (
    <p className="text-[12.5px] text-neutral-600">
      No pudimos armar la muestra real; lo que ves es una vista aproximada con la medida exacta.
    </p>
  ) : null;

  /* ----- Versión web ----- */
  if (isWeb) {
    return (
      // Ocupa todo el ancho: el panel de la derecha crece con la pantalla (340–520 px) y el producto
      // usa el resto, sin pasarse del alto de la pantalla (así la barra y el precio quedan a la vista).
      <div className={`grid grid-cols-[minmax(0,1fr)_clamp(340px,30vw,520px)] gap-5 xl:gap-8 ${className}`}>
        <div className="min-w-0 space-y-4">
          <figure className="border border-[var(--alcohn-line)] bg-[var(--alcohn-surface)] p-2">
            <div className="mx-auto w-full" style={{ maxWidth: 'max(480px, calc((100svh - 330px) * 1.5))' }}>
              {productView}
            </div>
            <figcaption className="px-1 pt-2 text-center text-[13.5px] text-neutral-700 xl:text-[14.5px]">
              {productLine} · <span className="font-medium text-neutral-950">tu logo: {sizeText}</span>
            </figcaption>
          </figure>
          {productPicker('grid-cols-[repeat(auto-fill,minmax(118px,1fr))]')}
        </div>
        <div className="min-w-0 space-y-4">
          <figure className="border border-[var(--alcohn-line)] bg-[var(--alcohn-surface)] p-2">
            {/* En pantallas bajas el detalle se achica para que la barra, el precio y el botón entren. */}
            <div className="mx-auto w-full" style={{ maxWidth: 'max(260px, calc((100svh - 560px) * 1.5))' }}>
              {zoomView}
            </div>
            <figcaption className="px-1 pt-2 text-center text-[13.5px] text-neutral-700">
              Así se ve la marca de cerca
            </figcaption>
          </figure>
          <div className="border border-[var(--alcohn-line)] bg-[var(--alcohn-surface)] p-4">
            {sizeControl}
            <div className="my-4 border-t border-[var(--alcohn-line)]" />
            {priceBlock(false)}
            <div className="mt-4">{cta}</div>
            {failedNote && <div className="mt-2">{failedNote}</div>}
          </div>
        </div>
      </div>
    );
  }

  /* ----- Versión celular ----- */
  const small = bigView === 'producto' ? 'detalle' : 'producto';
  // La miniatura ocupa ~38 % × 45 % del cuadro: se pone en la esquina que menos tapa la marca.
  const insetCorner = (() => {
    if (bigView !== 'producto' || !place) return 'br';
    const ppm = product.pxPerMm;
    const lx0 = (place.cx - (place.wMm * ppm) / 2) / PRODUCT_PHOTO.w;
    const lx1 = (place.cx + (place.wMm * ppm) / 2) / PRODUCT_PHOTO.w;
    const ly0 = (place.cy - (place.hMm * ppm) / 2) / PRODUCT_PHOTO.h;
    const ly1 = (place.cy + (place.hMm * ppm) / 2) / PRODUCT_PHOTO.h;
    const iw = 0.4;
    const ih = 0.47;
    const corners = [
      { id: 'br', x0: 1 - iw, y0: 1 - ih },
      { id: 'tr', x0: 1 - iw, y0: 0 },
      { id: 'bl', x0: 0, y0: 1 - ih },
      { id: 'tl', x0: 0, y0: 0 },
    ] as const;
    let best: (typeof corners)[number]['id'] = 'br';
    let bestArea = Infinity;
    for (const c of corners) {
      const ox = Math.max(0, Math.min(lx1, c.x0 + iw) - Math.max(lx0, c.x0));
      const oy = Math.max(0, Math.min(ly1, c.y0 + ih) - Math.max(ly0, c.y0));
      if (ox * oy < bestArea - 1e-4) {
        bestArea = ox * oy;
        best = c.id;
      }
    }
    return best;
  })();
  const insetPos = { br: 'bottom-2 right-2', tr: 'top-2 right-2', bl: 'bottom-2 left-2', tl: 'top-2 left-2' }[insetCorner];
  return (
    <div className={`flex flex-col ${className}`}>
      <div className="space-y-3 pb-3">
        <div className="relative">
          {viewOf(bigView)}
          {/* Miniatura con la otra vista: tocarla las intercambia. */}
          <button
            type="button"
            onClick={() => setBigView(small)}
            aria-label={small === 'detalle' ? 'Ver la marca de cerca' : 'Ver el producto entero'}
            className={`absolute ${insetPos} w-[38%] border-2 border-white bg-white shadow-[0_4px_14px_rgba(0,0,0,0.25)]`}
          >
            {viewOf(small, false)}
            <span className="block bg-white py-0.5 text-center text-[11.5px] font-semibold text-neutral-900">
              {small === 'detalle' ? 'Ver de cerca' : 'Ver producto'}
            </span>
          </button>
        </div>
        <div className="px-1">{sizeControl}</div>
        <div className="px-1">{productPicker('grid-cols-4')}</div>
        {failedNote && <div className="px-1">{failedNote}</div>}
      </div>
      <div className="sticky bottom-0 z-10 -mx-1 border-t border-[var(--alcohn-line)] bg-[var(--alcohn-surface)] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-8px_20px_rgba(17,16,14,0.08)]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div className="text-[13px] leading-tight text-neutral-700">
            Sello de
            <div className="text-[16px] font-semibold tabular-nums text-neutral-950">{sizeText}</div>
          </div>
          {priceBlock(true)}
        </div>
        {cta}
      </div>
    </div>
  );
}
