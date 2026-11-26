'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { formatMarketMoney } from '@/lib/markets/money';
import { installmentAmountArs, INSTALLMENTS_WITHOUT_INTEREST, TRANSFER_DISCOUNT_PERCENT } from '@/lib/installments';
import { FREE_SHIPPING_MIN_STAMPS } from '@/lib/shipping/freeShipping';
import { formatMeasureCm } from '@/lib/stampSizeCategories';
import { InlineSizeSlider } from '@/components/sellos/LogoSizeSlider';
import { categoryName, useProductPurchase } from '@/components/sellos/productPurchaseContext';

export const FICHA_EASE = [0.22, 1, 0.36, 1] as const;

const cellLabel = 'text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500';
const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2';
const cellButton =
  'ficha-cell group flex h-full w-full min-w-0 items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-neutral-50 focus:outline-none focus-visible:bg-neutral-50 sm:px-5';

/** Texto que cambia con una transición corta (precio, cantidad, total). */
function Swap({ value }: { value: string }) {
  return (
    <span className="relative inline-flex">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className="inline-block"
          initial={{ y: '45%', opacity: 0, filter: 'blur(5px)' }}
          animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
          exit={{ y: '-45%', opacity: 0, filter: 'blur(5px)' }}
          transition={{ duration: 0.34, ease: FICHA_EASE }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function ArrowIcon({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.7}>
      <path d="M4 10h12M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MeasureCell() {
  const { selection, needsMeasure, pickerId, pickerOpen, openPicker, sliderActive, sizeSteps, setSizeStep, commitSizeStep } =
    useProductPurchase();
  const missing = needsMeasure && !selection;
  // Con logo: la medida se ajusta con una barra suelta, arriba de la caja (sin abrir el selector).
  if (sliderActive && selection) {
    return (
      <InlineSizeSlider
        steps={sizeSteps}
        currentLong={selection.measure.ancho}
        onChange={setSizeStep}
        onCommit={commitSizeStep}
        labelClassName={cellLabel}
      />
    );
  }
  return (
    <motion.button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={pickerOpen}
      aria-controls={pickerId}
      onClick={openPicker}
      animate={missing ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.4 }}
      className={`${cellButton} ${missing ? 'bg-[rgba(184,132,79,0.08)]' : ''}`}
    >
      <span className="min-w-0">
        <span className={`block ${cellLabel} ${missing ? 'text-[var(--alcohn-bronze-dark)]' : ''}`}>Medida</span>
        {selection ? (
          <span className="mt-1 block truncate text-[15px] text-neutral-950">
            <strong className="font-semibold tabular-nums">
              {formatMeasureCm(selection.measure.ancho, selection.measure.largo)}
            </strong>
            <span className="ficha-row-hide text-neutral-500"> · Sello {categoryName(selection.category).toLowerCase()}</span>
          </span>
        ) : (
          <span className="mt-1 block truncate text-[15px] font-medium text-neutral-950">
            <span className="ficha-row-only">Elegir</span>
            <span className="ficha-row-hide">Elegí la medida de tu sello</span>
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-2.5 text-neutral-500 transition-colors duration-200 group-hover:text-neutral-950">
        {selection && <span className="ficha-row-hide text-[12.5px] underline underline-offset-2">Cambiar</span>}
        <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth={1.7}>
          <path d="M8 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </motion.button>
  );
}

function QtyCell() {
  const { qty, setQty } = useProductPurchase();
  const btn = `flex h-9 w-8 shrink-0 items-center justify-center text-neutral-800 transition-colors duration-150 hover:bg-neutral-100 active:bg-neutral-200 disabled:opacity-30 disabled:hover:bg-transparent ${focusRing}`;
  return (
    <div className="ficha-cell border-l border-neutral-200 px-4 py-3.5">
      <p className={cellLabel}>Cantidad</p>
      {/* Mide lo mismo que el texto de las otras celdas; los botones sobresalen hacia el padding. */}
      <div className="-ml-2 mt-1 flex h-[1.5em] items-center text-[15px]">
        <button type="button" onClick={() => setQty((q) => q - 1)} disabled={qty <= 1} className={btn} aria-label="Restar uno">
          <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M5 10h10" strokeLinecap="round" />
          </svg>
        </button>
        <span className="flex w-6 justify-center font-semibold tabular-nums text-neutral-950" aria-live="polite">
          <Swap value={String(qty)} />
        </span>
        <button type="button" onClick={() => setQty((q) => q + 1)} className={btn} aria-label="Sumar uno">
          <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M5 10h10M10 5v10" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function LogoCell() {
  const { logo, uploadLogo, clearLogo, muestra, openMuestraContact } = useProductPurchase();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) uploadLogo(file);
  };
  const empty = logo.status === 'none' || logo.status === 'error';

  return (
    <div className="h-full min-w-0">
      <input ref={fileInputRef} type="file" accept="image/*,.svg,.pdf" className="hidden" onChange={handleChange} />
      {empty ? (
        <button type="button" onClick={() => fileInputRef.current?.click()} className={cellButton}>
          <span className="min-w-0">
            <span className={`block truncate ${cellLabel}`}>
              Tu logo<span className="ficha-row-hide normal-case tracking-normal text-neutral-400"> · opcional</span>
            </span>
            <span className="mt-1 flex items-center gap-2 text-[15px] font-medium text-neutral-950">
              <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-neutral-500 transition-[color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:text-neutral-950" fill="none" stroke="currentColor" strokeWidth={1.7}>
                <path d="M10 14V4M6 8l4-4 4 4M4 16h12" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="truncate">
                Subir<span className="ficha-row-hide"> archivo</span>
              </span>
            </span>
          </span>
        </button>
      ) : (
        <div className="ficha-cell px-4 py-3.5 sm:px-5">
          <p className={cellLabel}>Tu logo</p>
          <div className="mt-1 flex h-[22.5px] min-w-0 items-center gap-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden border border-neutral-200 bg-neutral-50">
              {logo.status === 'uploading' ? (
                <span className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-neutral-300 border-t-neutral-900" />
              ) : 'preview' in logo && logo.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo.preview} alt="Tu logo" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-[8px] text-neutral-500">PDF</span>
              )}
            </div>
            {logo.status === 'ready' && muestra.status === 'needs-contact' ? (
              <button
                type="button"
                onClick={openMuestraContact}
                className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-neutral-950 underline decoration-[var(--alcohn-bronze)] underline-offset-[3px]"
              >
                Ver muestra
              </button>
            ) : (
              <p className={`min-w-0 flex-1 truncate text-[13px] ${logo.status === 'ready' ? 'text-neutral-950' : 'text-neutral-500'}`}>
                {logo.status !== 'ready' ? (
                  'Subiendo…'
                ) : muestra.status === 'generating' ? (
                  'Generando muestra…'
                ) : muestra.status === 'ready' ? (
                  <>
                    <span className="text-emerald-600">✓</span> Muestra lista
                  </>
                ) : (
                  <>
                    <span className="text-emerald-600">✓</span> {logo.name}
                  </>
                )}
              </p>
            )}
            <button type="button" onClick={clearLogo} className="shrink-0 px-1 text-[12px] text-neutral-500 underline underline-offset-2 hover:text-neutral-950">
              Quitar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function BuyButtons({ className = '' }: { className?: string }) {
  const { logo, add, selection, unitPrice, qty } = useProductPurchase();
  const uploading = logo.status === 'uploading';
  const total = selection ? formatMarketMoney(unitPrice * qty, 'ar') : null;
  const label = 'text-[12.5px] font-semibold uppercase tracking-[0.1em]';
  return (
    <div className={`ficha-buttons ${className}`}>
      <button
        type="button"
        onClick={() => add('checkout')}
        disabled={uploading}
        className={`ficha-btn group flex h-14 min-w-0 items-center justify-center gap-2.5 whitespace-nowrap bg-neutral-950 px-5 text-white hover:bg-neutral-800 hover:shadow-[0_14px_28px_-14px_rgba(17,16,14,0.6)] active:bg-black disabled:cursor-wait disabled:opacity-60 ${label} ${focusRing}`}
      >
        <span>{uploading ? 'Subiendo logo…' : 'Comprar ahora'}</span>
        {total && !uploading && (
          <span className="font-medium tabular-nums text-white/60">
            · <Swap value={total} />
          </span>
        )}
        <ArrowIcon className="transition-transform duration-300 group-hover:translate-x-1" />
      </button>
      <button
        type="button"
        onClick={() => add('cart')}
        disabled={uploading}
        className={`ficha-btn group flex h-[52px] min-w-0 shrink-0 items-center justify-center gap-2.5 whitespace-nowrap border border-neutral-950 bg-white px-5 text-neutral-950 hover:bg-neutral-950 hover:text-white disabled:cursor-wait disabled:opacity-60 sm:h-14 ${label} ${focusRing}`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5}>
          <path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="9.5" cy="19.5" r="1.25" />
          <circle cx="17" cy="19.5" r="1.25" />
          <path d="M13.2 9.6v3.6M11.4 11.4H15" strokeLinecap="round" />
        </svg>
        <span>Agregar al carrito</span>
      </button>
    </div>
  );
}

/**
 * Celular: precio y botones de compra fijos abajo, siempre visibles (en el panel se ocultan).
 * Va por portal a <body> porque el panel tiene transformaciones que romperían el
 * `position: fixed`. Publica su alto en <html> (`--sticky-cta-height`) para que el botón de
 * WhatsApp suba y el footer no quede tapado (ver `data-buy-bar` en globals.css).
 */
function MobileBuyBar() {
  const { logo, add, selection, unitPrice } = useProductPurchase();
  const barRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const uploading = logo.status === 'uploading';

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const bar = barRef.current;
    if (!mounted || !bar) return;
    const root = document.documentElement;
    const media = window.matchMedia('(max-width: 767px)');
    const sync = () => {
      if (media.matches) {
        root.dataset.buyBar = 'on';
        root.dataset.stickyCta = 'visible';
        root.style.setProperty('--sticky-cta-height', `${bar.offsetHeight}px`);
      } else {
        delete root.dataset.buyBar;
        delete root.dataset.stickyCta;
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(bar);
    // Mientras se ve la fila de medida / logo / cantidad, el botón de WhatsApp no la tapa.
    const config = document.querySelector('.ficha-config');
    const io =
      config && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) root.dataset.fichaConfig = 'visible';
            else delete root.dataset.fichaConfig;
          })
        : null;
    if (config && io) io.observe(config);
    media.addEventListener('change', sync);
    return () => {
      ro.disconnect();
      io?.disconnect();
      delete root.dataset.fichaConfig;
      media.removeEventListener('change', sync);
      delete root.dataset.buyBar;
      delete root.dataset.stickyCta;
      root.style.removeProperty('--sticky-cta-height');
    };
  }, [mounted]);

  if (!mounted) return null;

  const label = 'text-[12.5px] font-semibold uppercase tracking-[0.08em]';
  return createPortal(
    <div
      ref={barRef}
      className="sticky-cta-bar fixed inset-x-0 bottom-0 z-40 border-t border-[var(--alcohn-line-strong)] bg-[var(--alcohn-paper)] px-4 pb-[calc(max(env(safe-area-inset-bottom),0.25rem)+0.75rem)] pt-3 shadow-[0_-10px_30px_rgba(17,16,14,0.12)] md:hidden"
    >
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-neutral-500">
            {selection ? 'Por transferencia' : 'Desde · por transferencia'}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-[1.375rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-neutral-950">
              <Swap value={formatMarketMoney(unitPrice, 'ar')} />
            </span>
            <span className="border border-[rgba(123,81,49,0.3)] bg-[rgba(184,132,79,0.1)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--alcohn-bronze-dark)]">
              {TRANSFER_DISCOUNT_PERCENT}% off
            </span>
          </div>
        </div>
        <p className="shrink-0 text-right text-[11.5px] leading-tight text-neutral-600">
          o {INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés
          <br />
          de{' '}
          <span className="font-semibold tabular-nums text-neutral-950">
            <Swap value={formatMarketMoney(installmentAmountArs(unitPrice, 'transfer'), 'ar')} />
          </span>
        </p>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => add('checkout')}
          disabled={uploading}
          className={`flex h-11 min-w-0 flex-[7] items-center justify-center gap-2 whitespace-nowrap bg-neutral-950 px-3 text-white active:bg-black disabled:cursor-wait disabled:opacity-60 ${label} ${focusRing}`}
        >
          <span>{uploading ? 'Subiendo logo…' : 'Comprar ahora'}</span>
          <ArrowIcon />
        </button>
        <button
          type="button"
          onClick={() => add('cart')}
          disabled={uploading}
          aria-label="Agregar al carrito"
          className={`flex h-11 min-w-0 flex-[3] flex-col items-center justify-center gap-0.5 whitespace-nowrap border border-neutral-950 bg-white px-1 text-[9.5px] font-semibold uppercase leading-none tracking-[0.08em] text-neutral-950 active:bg-neutral-100 disabled:cursor-wait disabled:opacity-60 ${focusRing}`}
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5}>
            <path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="9.5" cy="19.5" r="1.25" />
            <circle cx="17" cy="19.5" r="1.25" />
            <path d="M13.2 9.6v3.6M11.4 11.4H15" strokeLinecap="round" />
          </svg>
          <span className="max-w-full truncate">Al carrito</span>
        </button>
      </div>
    </div>,
    document.body
  );
}

/**
 * Compra directa en la ficha: precio → configurador (medida, logo, cantidad) → comprar. Al abrir
 * la información extra (desktop) se compacta en el lugar: ver `.ficha` en globals.css.
 */
export default function ProductPurchasePanel() {
  const { selection, unitPrice, logo, needsMeasure, sliderActive } = useProductPurchase();

  return (
    <div id="comprar" className="ficha-buy scroll-mt-24">
      <div data-hero-cta className="ficha-price flex flex-col items-end text-right max-md:hidden">
        <div className="ficha-collapse">
          <div>
            <p className={`${cellLabel} pb-2`}>{selection ? 'Precio por transferencia' : 'Desde · por transferencia'}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="border border-[rgba(123,81,49,0.3)] bg-[rgba(184,132,79,0.1)] px-2 py-1 text-[10.5px] font-semibold uppercase leading-none tracking-[0.1em] text-[var(--alcohn-bronze-dark)]">
            {TRANSFER_DISCOUNT_PERCENT}% off
          </span>
          <p className="ficha-price-value text-[clamp(2.125rem,4.6vh,2.875rem)] font-semibold leading-[1em] tracking-[-0.035em] tabular-nums text-neutral-950">
            <Swap value={formatMarketMoney(unitPrice, 'ar')} />
          </p>
        </div>
        <div className="ficha-collapse">
          <div>
            <p className="pt-2.5 text-[13px] leading-snug text-neutral-600">
              o {INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés de{' '}
              <span className="font-semibold tabular-nums text-neutral-950">
                <Swap value={formatMarketMoney(installmentAmountArs(unitPrice, 'transfer'), 'ar')} />
              </span>
            </p>
          </div>
        </div>
      </div>

      {sliderActive && selection && (
        <div className="mt-[clamp(0.75rem,2vh,1.5rem)] max-md:mt-0">
          <MeasureCell />
        </div>
      )}
      <div
        data-row={!sliderActive}
        data-slider={sliderActive && !!selection}
        className="ficha-config mt-[clamp(1rem,2.4vh,1.75rem)] border max-md:mt-0 border-neutral-300 bg-white data-[slider=true]:mt-2"
      >
        {!(sliderActive && selection) && <MeasureCell />}
        <div className="ficha-config-side">
          <LogoCell />
          <QtyCell />
        </div>
      </div>
      {needsMeasure && !selection && (
        <p role="alert" className="mt-2.5 text-[12.5px] text-[var(--alcohn-bronze-dark)]">
          Elegí una medida para agregar el sello al carrito.
        </p>
      )}
      {logo.status === 'error' && (
        <p role="alert" className="mt-2.5 text-[12.5px] text-red-700">
          {logo.message}
        </p>
      )}

      <BuyButtons className="mt-2 max-md:hidden" />
      <MobileBuyBar />
      <div className="ficha-collapse">
        <div>
          <p className="pb-1 pt-3.5 text-[12.5px] text-neutral-500">
            Envío gratis desde {FREE_SHIPPING_MIN_STAMPS} sellos · subí tu logo y mirá la muestra gratis acá mismo
          </p>
        </div>
      </div>
    </div>
  );
}
