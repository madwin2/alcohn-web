'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { OrderTracking } from '@/lib/orders/orderTracking';
import { getStampUseCaseBySlug, type WizardMaterial } from '@/data/stampUseCases';
import { useCategoryQuotes, useFichaLogoUpload } from '@/components/sellos/productBuyHooks';
import { InlineSizeSlider, nearestStepIndex, useScaleSteps } from '@/components/sellos/LogoSizeSlider';
import type { LogoScaleStep } from '@/lib/cotizador/logoScale';
import { resolveMockupGeneration } from '@/lib/logoMockupPipeline';
import { trackEvent } from '@/lib/analytics/client';
import { pushGtmEvent } from '@/lib/analytics/gtm';
import PedidoModal from './PedidoModal';
import { sumarAlPedido } from './sumarApi';

/** Usos que se ofrecen para el sello nuevo (el del pedido va primero). */
const USOS: { slug: string; label: string }[] = [
  { slug: 'para-cuero', label: 'Cuero' },
  { slug: 'para-madera', label: 'Madera' },
  { slug: 'para-pan', label: 'Pan' },
  { slug: 'para-packaging', label: 'Packaging' },
  { slug: 'para-jabon', label: 'Jabón' },
  { slug: 'para-lacre', label: 'Lacre' },
  { slug: 'para-ceramica', label: 'Cerámica' },
  { slug: 'para-hielo', label: 'Hielo' },
];

const label = 'text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500';

function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * "Otro sello" sin salir de la página del pedido, como la ficha por uso: elegís para qué es,
 * subís el logo, movés la medida (con el precio al lado), ves la muestra y lo sumás.
 */
export default function AddStampSheet({
  open,
  onClose,
  tracking,
  onAdded,
  credit = 0,
}: {
  open: boolean;
  onClose: () => void;
  tracking: OrderTracking;
  onAdded: (t: OrderTracking, info: { title: string; price: number }) => void;
  /** Bonificación de envío si este sello completa los 3 (se descuenta del precio). */
  credit?: number;
}) {
  const titleId = useId();
  const defaultUso =
    tracking.useProfile.usoSlug && USOS.some((u) => u.slug === tracking.useProfile.usoSlug)
      ? tracking.useProfile.usoSlug
      : 'para-cuero';
  const [usoSlug, setUsoSlug] = useState(defaultUso);
  const useCase = getStampUseCaseBySlug(usoSlug);
  const buyMaterial: WizardMaterial = useCase?.buyMaterial ?? 'cuero';

  const { logo, upload, clear } = useFichaLogoUpload({ usoSlug, buyMaterial });
  const quotes = useCategoryQuotes();
  const steps = useScaleSteps(logo.status === 'ready' ? logo.aspect : null, quotes);
  const [step, setStep] = useState<LogoScaleStep | null>(null);
  const [price, setPrice] = useState<{ mm: string; value: number | null } | null>(null);
  const [mockup, setMockup] = useState<{ key: string; url: string | null; loading: boolean } | null>(null);
  const [state, setState] = useState<'editando' | 'enviando' | 'listo' | 'error'>('editando');
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef(newKey());
  const fileRef = useRef<HTMLInputElement>(null);

  // Al abrir, de cero.
  useEffect(() => {
    if (!open) return;
    keyRef.current = newKey();
    setState('editando');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // La medida arranca en 4 cm de lado largo (o la más cercana) cuando llegan los pasos del logo.
  useEffect(() => {
    if (steps.length === 0) {
      setStep(null);
      return;
    }
    setStep((cur) => steps[nearestStepIndex(steps, cur?.long ?? 4)]);
  }, [steps]);

  const mm = step ? { w: Math.round(step.w * 10), h: Math.round(step.h * 10) } : null;
  const mmKey = mm ? `${mm.w}x${mm.h}` : '';

  // Precio exacto de esa medida (el mismo cotizador que usa el servidor al sumarlo).
  useEffect(() => {
    if (!mm) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      fetch('/api/cotizador', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ancho_mm: mm.w, alto_mm: mm.h }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { precio_transferencia_ars?: number } | null) => {
          if (!cancelled) setPrice({ mm: mmKey, value: d?.precio_transferencia_ars ?? null });
        })
        .catch(() => !cancelled && setPrice({ mm: mmKey, value: null }));
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mmKey]);

  // Muestra en el material, cuando la medida se queda quieta.
  const logoData = logo.status === 'ready' && logo.dataUrl.startsWith('data:image') ? logo.dataUrl : null;
  const mockupKey = logoData && mm ? `${usoSlug}-${mmKey}-${logoData.length}` : '';
  useEffect(() => {
    if (!mockupKey || !logoData || !mm) return;
    let cancelled = false;
    setMockup((m) => ({ key: mockupKey, url: m?.url ?? null, loading: true }));
    const t = window.setTimeout(() => {
      const { mockupMaterial, sceneId } = resolveMockupGeneration(buyMaterial, usoSlug);
      fetch('/api/mockups/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logo: logoData,
          size: `${mm.w}x${mm.h}mm`,
          material: sceneId ? buyMaterial : mockupMaterial,
          uso: usoSlug,
          displayLongMm: 34,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { success?: boolean; mockupUrl?: string } | null) => {
          if (!cancelled) setMockup({ key: mockupKey, url: d?.success && d.mockupUrl ? d.mockupUrl : null, loading: false });
        })
        .catch(() => !cancelled && setMockup((m) => ({ key: mockupKey, url: m?.url ?? null, loading: false })));
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mockupKey]);

  const currentPrice = price && price.mm === mmKey ? price.value : undefined;
  const canSubmit = logo.status === 'ready' && mm && typeof currentPrice === 'number' && state === 'editando';

  const submit = async () => {
    if (!canSubmit || !mm || logo.status !== 'ready') return;
    setState('enviando');
    setError(null);
    try {
      const data = await sumarAlPedido(
        tracking,
        { tipo: 'sello', solicitudId: logo.solicitudId, widthMm: mm.w, heightMm: mm.h, usoSlug, key: keyRef.current },
        { title: 'Otro sello', price: currentPrice ?? 0 }
      );
      setState('listo');
      pushGtmEvent('pedido_sumado', { tipo: 'sello', value: data.price, currency: 'ARS', market: 'ar' });
      void trackEvent('pedido_sumado', {
        metadata: { orden_id: tracking.id, tipo: 'sello', uso: usoSlug, medida: mmKey, precio: data.price },
      });
      onAdded(data.tracking, { title: 'otro sello', price: data.price });
    } catch (err) {
      setState('editando');
      setError(err instanceof Error ? err.message : 'No pudimos sumarlo.');
    }
  };

  const close = () => {
    if (state === 'enviando') return;
    if (state === 'listo') clear();
    onClose();
  };

  return (
    <PedidoModal open={open} onClose={close} labelledBy={titleId} busy={state === 'enviando'} size="lg">
      {state === 'listo' ? (
        <div className="p-8 text-center sm:p-12">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--alcohn-bronze)] text-white">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <h2 id={titleId} className="mt-5 text-2xl font-semibold tracking-tight">Listo, sumamos tu sello</h2>
          <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-neutral-600">
            Ya está en tu pedido #{tracking.shortId}. Lo vectorizamos y lo vas a ver acá en 3D antes de que entre a la máquina.
          </p>
          {!tracking.addsToCart && (
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-neutral-500">
              Te mandamos el pedido actualizado por WhatsApp. Si lo sumaste sin querer, respondé ese mensaje y lo sacamos.
            </p>
          )}
          <button
            type="button"
            onClick={close}
            className="mt-7 inline-flex min-h-[48px] items-center bg-neutral-950 px-8 text-[13px] font-semibold uppercase tracking-wider text-white hover:bg-black"
          >
            Volver a mi pedido
          </button>
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 sm:grid-cols-[1.1fr_1fr]">
          {/* Muestra */}
          {/* En celular, sin logo todavía no ocupa lugar: el protagonista es el botón de subir. */}
          <div
            className={`relative bg-[#1a1714] sm:block sm:aspect-auto sm:min-h-[460px] ${
              logo.status === 'none' || logo.status === 'error' ? 'hidden' : 'aspect-[16/10] max-h-[26dvh] w-full sm:max-h-none'
            }`}
          >
            {mockup?.url ? (
              // eslint-disable-next-line @next/next/no-img-element -- muestra generada al vuelo
              <img src={mockup.url} alt="Muestra de tu nuevo sello" className="h-full w-full object-cover" />
            ) : logo.status === 'ready' && logo.preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa local del logo
              <img src={logo.preview} alt="Tu logo" className="h-full w-full object-contain p-12" />
            ) : (
              <div className="flex h-full items-center justify-center p-10 text-center text-[14px] text-neutral-400">
                Subí el logo y acá ves cómo queda marcado.
              </div>
            )}
            {mockup?.loading && (
              <span className="absolute left-4 top-4 bg-black/60 px-2.5 py-1 text-[11px] uppercase tracking-[0.14em] text-neutral-200">
                Preparando la muestra…
              </span>
            )}
          </div>

          {/* Opciones */}
          <div className="flex min-w-0 flex-col gap-3.5 px-5 pt-4 sm:gap-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className={label}>Pedido #{tracking.shortId}</p>
                <h2 id={titleId} className="mt-1 text-[1.55rem] font-semibold leading-tight tracking-tight">
                  Sumar otro sello
                </h2>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Cerrar"
                className="flex h-10 w-10 shrink-0 items-center justify-center text-neutral-500 hover:text-neutral-950"
              >
                <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                  <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div>
              <p className={label}>¿Para qué es?</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {USOS.map((u) => (
                  <button
                    key={u.slug}
                    type="button"
                    aria-pressed={usoSlug === u.slug}
                    onClick={() => setUsoSlug(u.slug)}
                    className={`min-h-[36px] border px-2.5 text-[13px] sm:min-h-[38px] sm:px-3 ${
                      usoSlug === u.slug
                        ? 'border-neutral-950 bg-neutral-950 text-white'
                        : 'border-neutral-300 bg-white text-neutral-800 hover:border-neutral-950'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className={label}>Logo</p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={logo.status === 'uploading'}
                className={`mt-2 flex w-full gap-3 border border-dashed border-neutral-400 bg-white text-left text-[14px] hover:border-neutral-950 disabled:opacity-60 ${
                  logo.status === 'none'
                    ? 'min-h-[112px] flex-col items-center justify-center px-4 py-5 text-center sm:min-h-[52px] sm:flex-row sm:justify-between sm:py-0 sm:text-left'
                    : 'min-h-[52px] items-center justify-between px-4'
                }`}
              >
                {logo.status === 'none' && (
                  <svg viewBox="0 0 24 24" className="h-7 w-7 text-[var(--alcohn-bronze-dark)] sm:hidden" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
                    <path d="M12 16V4m0 0l-4.5 4.5M12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 005.5 20h13a1.5 1.5 0 001.5-1.5V15" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                <span className={logo.status === 'none' ? 'sm:min-w-0 sm:flex-1 sm:truncate' : 'min-w-0 flex-1 truncate'}>
                  {logo.status === 'none' && (
                    <>
                      <span className="block font-semibold sm:inline sm:font-normal">Subí el logo</span>
                      <span className="block text-[12.5px] text-neutral-500 sm:inline sm:text-[14px] sm:text-neutral-950">
                        <span className="sm:hidden">PNG, JPG o PDF · te mostramos cómo queda marcado</span>
                        <span className="hidden sm:inline"> (PNG, JPG o PDF)</span>
                      </span>
                    </>
                  )}
                  {logo.status === 'uploading' && `Subiendo ${logo.name}…`}
                  {logo.status === 'ready' && logo.name}
                  {logo.status === 'error' && 'Probá con otro archivo'}
                </span>
                <span
                  className={`shrink-0 text-[12.5px] font-semibold uppercase tracking-wider ${
                    logo.status === 'none' ? 'mt-1 bg-neutral-950 px-4 py-2 text-white sm:mt-0 sm:bg-transparent sm:p-0 sm:text-neutral-950' : ''
                  }`}
                >
                  {logo.status === 'ready' ? 'Cambiar' : 'Elegir'}
                </span>
              </button>
              {logo.status === 'error' && <p className="mt-1.5 text-[13px] text-amber-800">{logo.message}</p>}
              {logo.status === 'ready' && !logo.aspect && (
                <p className="mt-1.5 text-[13px] text-neutral-600">
                  Con PDF no podemos medirlo acá: escribinos por WhatsApp y lo sumamos nosotros.
                </p>
              )}
            </div>

            {steps.length > 1 && step && (
              <InlineSizeSlider
                steps={steps}
                currentLong={step.long}
                onChange={setStep}
                labelClassName={label}
              />
            )}

            {/* En celular queda fijo abajo de la ventana: precio y botón siempre a mano. */}
            <div className="sticky bottom-0 -mx-5 mt-auto border-t border-[var(--alcohn-line)] bg-[var(--alcohn-paper)] px-5 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3 sm:static sm:mx-0 sm:px-0 sm:pb-0 sm:pt-4">
              {mm && credit > 0 && typeof currentPrice === 'number' && (
                <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px] text-[var(--alcohn-bronze-dark)]">
                  <span>Envío gratis: llegás a 3 sellos</span>
                  <span className="tabular-nums">−${Math.min(credit, currentPrice).toLocaleString('es-AR')}</span>
                </div>
              )}
              {mm && (
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] text-neutral-600">{credit > 0 ? 'Se suma al saldo' : 'Precio por transferencia'}</span>
                  <span className="text-xl font-semibold tabular-nums">
                    {currentPrice === undefined
                      ? '…'
                      : currentPrice === null
                        ? 'A cotizar'
                        : `$${Math.max(0, currentPrice - credit).toLocaleString('es-AR')}`}
                  </span>
                </div>
              )}
              <p className="mt-1 text-[12px] leading-snug text-neutral-600 sm:mt-2 sm:text-[12.5px] sm:leading-relaxed">
                <span className="sm:hidden">Se suma al saldo: lo abonás por transferencia antes del envío.</span>
                <span className="hidden sm:inline">
                  Se suma al saldo de tu pedido y lo abonás por transferencia junto con el resto, antes del envío. Te
                  llega todo junto.
                </span>
              </p>
              {error && <p className="mt-2 text-[13px] text-amber-800">{error}</p>}
              <button
                type="button"
                onClick={submit}
                disabled={!canSubmit}
                className="mt-3 flex min-h-[50px] w-full items-center justify-center bg-neutral-950 px-6 text-[13.5px] font-semibold uppercase tracking-wider text-white hover:bg-black disabled:cursor-not-allowed disabled:bg-neutral-300"
              >
                {state === 'enviando'
                  ? 'Sumando…'
                  : typeof currentPrice === 'number'
                    ? `Sumar a mi pedido · $${currentPrice.toLocaleString('es-AR')}`
                    : 'Sumar a mi pedido'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PedidoModal>
  );
}
