'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { OrderTracking, TrackingStage, TrackingStageKey } from '@/lib/orders/orderTracking';
import { config } from '@/lib/config';
import { pushGtmEvent } from '@/lib/analytics/gtm';
import { trackEvent } from '@/lib/analytics/client';
import { localizeText } from '@/lib/markets/localizeText';
import { marketPath } from '@/lib/markets/paths';
import type { MarketCode } from '@/lib/markets/types';
import { OrderStampViewer, StampViewerTeaser, ViewerTabs, type View, type ViewerStamp } from './OrderStampViewer';
import OrderUpsell from './OrderUpsell';
import { KIT_ACCESSORY_KINDS, type KitAccessory } from '@/components/three/KitPieces';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function whatsappHref(text: string): string {
  const phone = String(config.whatsapp.number || '').replace(/\D/g, '');
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Titular según la etapa: [frase, remate en bronce]. */
function heroTitle(t: OrderTracking, variant: OrderTrackingVariant): [string, string] {
  if (!t.paid) {
    return t.paymentPending ? ['Recibimos tu pedido.', 'Estamos verificando el pago.'] : ['Tu pedido', 'está esperando el pago.'];
  }
  // Un pedido de solo accesorios no tiene "sello": se habla del pedido.
  const noun = t.hasMakeable ? 'Tu sello' : 'Tu pedido';
  const done = t.stages.every((s) => s.status === 'hecho');
  if (done) {
    if (t.shipping.pickup) return [noun, 'está listo para retirar.'];
    return t.shipping.arrivedLikely ? [noun, 'ya debería haber llegado.'] : [noun, 'está en camino.'];
  }
  const thanks = t.firstName ? `Gracias, ${t.firstName}.` : 'Gracias por tu compra.';
  if (!t.hasMakeable) {
    return variant === 'confirmacion' ? [thanks, 'Ya preparamos tu pedido.'] : ['Recibimos tu pedido.', 'Lo preparamos para el envío.'];
  }
  if (variant === 'confirmacion' && (t.currentStage === 'diseno' || t.currentStage === 'pago')) {
    return [thanks, 'Ya estamos con tu sello.'];
  }
  const byStage: Record<TrackingStageKey, [string, string]> = {
    pago: ['Recibimos tu pedido.', 'Ya está en producción.'],
    diseno: ['Recibimos tu pedido.', 'Estamos preparando tu diseño.'],
    fabricacion:
      t.machine === 'programado' ? ['Tu sello está listo', 'para mecanizarse.'] : ['Tu diseño está listo', 'para entrar a la máquina.'],
    terminado: t.machine === 'revisando' ? ['Tu sello ya salió', 'de la máquina.'] : ['Ya se está', 'mecanizando en bronce.'],
    envio: t.shipping.labelReady ? ['Tu sello está terminado.', 'Preparamos el envío.'] : ['Tu sello', 'está terminado.'],
  };
  return byStage[t.currentStage];
}

/** Avance compacto: una línea por etapa (el detalle de la actual va arriba, en el titular). */
function StageList({ stages, L }: { stages: TrackingStage[]; L: (s: string) => string }) {
  return (
    <ol className="space-y-0">
      {stages.map((s, i) => {
        const last = i === stages.length - 1;
        const done = s.status === 'hecho';
        const current = s.status === 'actual';
        return (
          <li key={s.key} className="relative flex items-start gap-3 pb-3.5 last:pb-0 [@media(min-width:1024px)_and_(max-height:820px)]:pb-2">
            {!last && (
              <span
                aria-hidden
                className={`absolute left-[10px] top-6 h-[calc(100%-18px)] w-px ${done ? 'bg-[var(--alcohn-bronze)]' : 'bg-white/15'}`}
              />
            )}
            <span
              aria-hidden
              className={`relative z-10 mt-px flex h-[21px] w-[21px] shrink-0 items-center justify-center rounded-full border-2 ${
                done
                  ? 'border-[var(--alcohn-bronze)] bg-[var(--alcohn-bronze)] text-[#11100e]'
                  : current
                    ? 'border-[var(--alcohn-bronze)] bg-transparent'
                    : 'border-white/20 bg-transparent'
              }`}
            >
              {done ? (
                <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.6}>
                  <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : current ? (
                <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--alcohn-bronze)] motion-reduce:animate-none" />
              ) : null}
            </span>
            <p
              className={`text-[14px] leading-snug ${
                current ? 'font-semibold text-white' : done ? 'text-neutral-300' : 'text-neutral-500'
              }`}
            >
              {L(s.label)}
              <span className="sr-only">{done ? ' (listo)' : current ? ' (en curso)' : ' (pendiente)'}</span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export type OrderTrackingVariant = 'pagina' | 'confirmacion';

/**
 * Celular: barra fija abajo que lleva a "Sumá algo más" mientras esa sección no está a la vista
 * (en celular queda debajo del sello y no se ve en el primer pantallazo). Muestra lo recomendado.
 */
function MobileSumarBar({
  tracking,
  target,
  L,
}: {
  tracking: OrderTracking;
  target: React.RefObject<HTMLElement>;
  L: (s: string) => string;
}) {
  const [visible, setVisible] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = target.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    let seen = false;
    const io = new IntersectionObserver(
      ([entry]) => {
        // Se oculta cuando "Sumá algo más" está a la vista o ya quedó arriba.
        seen = entry.isIntersecting || entry.boundingClientRect.top < 0;
        setVisible(mq.matches && !seen);
      },
      // Cuenta como "a la vista" recién cuando entra a la mitad de arriba de la pantalla
      // (que asome solo el título abajo no alcanza).
      { threshold: 0, rootMargin: '0px 0px -50% 0px' }
    );
    io.observe(el);
    const onMq = () => setVisible(mq.matches && !seen);
    mq.addEventListener('change', onMq);
    return () => {
      io.disconnect();
      mq.removeEventListener('change', onMq);
    };
  }, [target]);

  // Con la barra visible, el botón flotante de WhatsApp sube por encima (globals.css).
  useEffect(() => {
    const root = document.documentElement;
    const clear = () => {
      if (root.getAttribute('data-sticky-cta') === 'visible') root.removeAttribute('data-sticky-cta');
    };
    if (visible) {
      root.setAttribute('data-sticky-cta', 'visible');
      const h = barRef.current?.offsetHeight;
      if (h) root.style.setProperty('--sticky-cta-height', `${h}px`);
    } else {
      clear();
    }
    return clear;
  }, [visible]);

  const top = tracking.suggestions.find((s) => s.reason) ?? null;
  const thumbs = top ? [top] : tracking.suggestions.slice(0, 2);
  const line = top
    ? `${L('Sumá')} ${L(top.title).toLowerCase()} · $${top.priceArs.toLocaleString('es-AR')}`
    : tracking.suggestions.length > 0
      ? L('Otro sello o un accesorio, en el mismo envío')
      : L(tracking.hasMakeable ? 'Otro sello: tu firma o una versión chica' : 'Un sello de bronce con tu logo');
  const go = () => {
    target.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    pushGtmEvent('pedido_sumar_click', { destino: 'barra_celular', recomendado: top?.slug ?? null, market: tracking.market });
    void trackEvent('pedido_sumar_click', {
      metadata: { orden_id: tracking.id, destino: 'barra_celular', recomendado: top?.slug ?? null, market: tracking.market },
    });
  };

  return (
    <div
      ref={barRef}
      aria-hidden={!visible}
      className={`sticky-cta-bar mobile-safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[var(--alcohn-line)] bg-[var(--alcohn-paper)] px-4 pt-3 text-neutral-950 shadow-[0_-12px_32px_rgba(0,0,0,0.35)] transition-transform duration-300 motion-reduce:transition-none lg:hidden ${
        visible ? 'translate-y-0' : 'pointer-events-none translate-y-full'
      }`}
    >
      <button type="button" onClick={go} tabIndex={visible ? 0 : -1} className="flex w-full items-center gap-3 text-left">
        {thumbs.length > 0 && (
          <span className="flex shrink-0 -space-x-3">
            {thumbs.map((t) => (
              <span key={t.slug} className="relative h-12 w-12 overflow-hidden border-2 border-[var(--alcohn-paper)] bg-neutral-100">
                <Image src={t.image} alt="" fill sizes="48px" className="object-cover" />
              </span>
            ))}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--alcohn-bronze-dark)]">
            {top ? L('Recomendado para tu sello') : L('Sumá algo a tu pedido')}
          </span>
          <span className="block truncate text-[14.5px] font-semibold leading-tight">{line}</span>
        </span>
        <span className="inline-flex min-h-[44px] shrink-0 items-center bg-neutral-950 px-4 text-[12px] font-semibold uppercase tracking-wider text-white">
          {L('Ver')}
        </span>
      </button>
    </div>
  );
}

/**
 * Página del pedido. En compu entra en una sola pantalla y usa todo el ancho:
 * estado a la izquierda, el sello (3D / cómo marca / foto) al centro y "sumá algo más"
 * a la derecha. En celular: titular, sello, sumar, estado y detalle, en ese orden.
 * Es la misma en `/pedido/[id]`, `/{market}/pedido/[id]` y en la confirmación de compra.
 */
/** "martes 9 de diciembre" (la fecha viene como YYYY-MM-DD). */
function fmtDay(isoDate: string, withMonth = true): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const weekday = d.toLocaleDateString('es-AR', { timeZone: 'UTC', weekday: 'long' });
  const month = d.toLocaleDateString('es-AR', { timeZone: 'UTC', month: 'long' });
  return `${weekday} ${d.getUTCDate()}${withMonth ? ` de ${month}` : ''}`;
}

/** "A", "A y B", "A, B y C". */
function joinY(list: string[]): string {
  return list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;
}

/**
 * Cuándo entra a la máquina: la fecha del programa o el estimado por la cola. Si hay sellos
 * esperando el diseño, la fecha es la de los listos y de los otros solo se dice que esperan.
 */
function EtaBox({
  eta,
  machine,
  items,
  L,
}: {
  eta: NonNullable<OrderTracking['eta']>;
  machine: OrderTracking['machine'];
  items: OrderTracking['items'];
  L: (s: string) => string;
}) {
  const waiting = eta.waiting ?? [];
  const titleOf = (id: string) => items.find((i) => i.id === id)?.title ?? L('Otro sello');
  const waitingTitles = waiting.map(titleOf);
  const readyTitles = items
    .filter((i) => (i.needsDesign || i.kind === 'ABECEDARIO') && !i.done && !waiting.includes(i.id))
    .map((i) => i.title);
  const subject = waiting.length > 0 ? joinY(readyTitles) : null;
  const plural = subject ? readyTitles.length > 1 : items.filter((i) => (i.needsDesign || i.kind === 'ABECEDARIO') && !i.done).length > 1;
  const box =
    'mt-4 border-l-2 border-[var(--alcohn-bronze)] px-4 py-2 [@media(min-width:1024px)_and_(max-height:820px)]:mt-3 [@media(min-width:1024px)_and_(max-height:820px)]:py-2';
  const waitLine =
    waiting.length > 0 ? (
      <p className="mt-1 text-[13px] text-neutral-400">
        {joinY(waitingTitles)}: {L('te pasamos la fecha cuando esté el diseño.')}
      </p>
    ) : null;

  if (eta.kind === 'en_maquina') {
    return (
      <div className={box}>
        <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">
          {machine === 'revisando' ? L('Terminando y revisando') : L('En la máquina ahora')}
        </p>
        <p className="mt-1 text-[15px] font-semibold leading-snug text-white">
          {subject ? `${subject}: ${L('listo el')} ${fmtDay(eta.readyBy)}` : `${L('Listo para despachar')} ${L('el')} ${fmtDay(eta.readyBy)}`}
        </p>
        {waitLine}
      </div>
    );
  }
  const sameDay = eta.machiningFrom === eta.machiningTo;
  const when =
    eta.kind === 'programado' && sameDay
      ? `${L('el')} ${fmtDay(eta.machiningFrom)}`
      : `${L('entre el')} ${fmtDay(eta.machiningFrom, false)} ${L('y el')} ${fmtDay(eta.machiningTo)}`;
  const verb = plural ? L('entran a la máquina') : L('entra a la máquina');
  return (
    <div className={box}>
      <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">
        {eta.kind === 'programado' ? L('Programado en la máquina') : L('Fecha estimada')}
      </p>
      <p className="mt-1 text-[15px] font-semibold leading-snug text-white first-letter:uppercase">
        {subject ? `${subject} ${verb}` : verb} {when}
      </p>
      {subject ? (
        waitLine
      ) : (
        <p className="mt-0.5 text-[13px] text-neutral-400">
          {L('Listo para despachar')} {L('el')} {fmtDay(eta.readyBy)}
          {eta.kind === 'estimado' && eta.ahead <= 3 ? ` · ${L('es de los próximos en la cola')}` : ''}
        </p>
      )}
    </div>
  );
}

export default function OrderTrackingView({
  tracking: initialTracking,
  variant = 'pagina',
  heroExtra,
}: {
  tracking: OrderTracking;
  variant?: OrderTrackingVariant;
  /** Avisos de la confirmación (pago en proceso, falta el logo…), debajo del estado. */
  heroExtra?: ReactNode;
}) {
  // Se actualiza en el lugar cuando el cliente suma algo (la API devuelve el pedido nuevo).
  const [tracking, setTracking] = useState(initialTracking);
  useEffect(() => setTracking(initialTracking), [initialTracking]);
  const market: MarketCode = tracking.market;
  const L = (s: string) => localizeText(s, market);

  const stamps = useMemo<ViewerStamp[]>(
    () =>
      tracking.items
        .filter((i) => i.needsDesign && i.vectorUrl)
        .map((i) => ({
          id: i.id,
          title: i.title,
          vectorUrl: i.vectorUrl as string,
          longSideMm: i.designLongSideMm,
          photoUrl: i.photoUrl,
          mockupMaterial: i.mockupMaterial,
        })),
    [tracking.items]
  );
  const [selected, setSelected] = useState(0);
  const stamp = stamps[Math.min(selected, stamps.length - 1)] ?? null;
  // Accesorios del pedido, para "Qué incluye" en el visor (lo que se suma aparece ahí).
  const accessoryKey = tracking.items.map((i) => i.kind).join(',');
  const accessories = useMemo<KitAccessory[]>(
    () => KIT_ACCESSORY_KINDS.filter((k) => accessoryKey.toUpperCase().split(',').includes(k)),
    [accessoryKey]
  );
  // "Qué incluye" (en el detalle del pedido): lleva el visor a esa vista.
  const visorRef = useRef<HTMLElement>(null);
  const [viewRequest, setViewRequest] = useState<{ view: View; n: number } | null>(null);
  const showIncludes = () => {
    setViewRequest((r) => ({ view: 'incluye', n: (r?.n ?? 0) + 1 }));
    visorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    pushGtmEvent('pedido_3d_interaccion', { accion: 'ver_incluye', market });
    void trackEvent('pedido_3d_interaccion', { metadata: { orden_id: tracking.id, accion: 'ver_incluye', market } });
  };
  // También en la confirmación con la transferencia en revisión (se suma al carrito del pedido).
  const showUpsell = tracking.canAddItems && (tracking.paid || tracking.canAddDirect);

  // Alto de una pantalla menos lo que ocupa el encabezado del sitio (barra + menú).
  const rootRef = useRef<HTMLDivElement>(null);
  const sumarRef = useRef<HTMLElement>(null);
  const [top, setTop] = useState(90);
  useIsoLayoutEffect(() => {
    const measure = () => {
      const el = rootRef.current;
      if (el) setTop(Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const viewTracked = useRef(false);
  useEffect(() => {
    if (viewTracked.current) return;
    viewTracked.current = true;
    const meta = { etapa: tracking.currentStage, con_3d: stamps.length > 0, variante: variant, market };
    pushGtmEvent('pedido_seguimiento_view', meta);
    void trackEvent('pedido_seguimiento_view', { metadata: { ...meta, orden_id: tracking.id } });
  }, [tracking.id, tracking.currentStage, stamps.length, variant, market]);

  // Con el diseño listo y antes de que entre a la máquina, es el momento de avisar si algo no está bien.
  const designReview = tracking.currentStage === 'fabricacion' && stamps.length > 0;
  const [title, accent] = heroTitle(tracking, variant);
  const allDone = tracking.stages.every((s) => s.status === 'hecho');
  const currentIndex = allDone
    ? tracking.stages.length - 1
    : tracking.stages.findIndex((s) => s.status === 'actual');
  const current = currentIndex >= 0 ? tracking.stages[currentIndex] : null;
  // Pagado y con el diseño en preparación: el texto de abajo del titular habla del diseño, no del pago.
  const heroDetail =
    current?.key === 'pago' && tracking.paid
      ? tracking.stages.find((s) => s.key === 'diseno')?.detail ?? current.detail
      : current?.detail ?? null;

  const deliveryLabel = tracking.shipping.pickup
    ? L('Retiro en Mar del Plata')
    : [tracking.shipping.company, tracking.shipping.type ? `a ${tracking.shipping.type.toLowerCase()}` : null]
        .filter(Boolean)
        .join(' ') || L('A coordinar');

  return (
    <div
      ref={rootRef}
      style={{ ['--pedido-top' as string]: `${top}px` }}
      className={`grid bg-black text-white
        [grid-template-areas:'titulo'_'visor'_'sumar'_'estado']
        lg:h-[calc(100dvh-var(--pedido-top))] lg:min-h-[560px] lg:grid-rows-[auto_minmax(0,1fr)]
        ${
          showUpsell
            ? "lg:grid-cols-[minmax(310px,1fr)_minmax(0,1.85fr)_minmax(380px,1.05fr)] lg:[grid-template-areas:'titulo_visor_sumar'_'estado_visor_sumar']"
            : "lg:grid-cols-[minmax(320px,1fr)_minmax(0,2.6fr)] lg:[grid-template-areas:'titulo_visor'_'estado_visor']"
        }`}
    >
      {/* ---------- Titular ---------- */}
      <header className="px-5 pb-6 pt-7 [grid-area:titulo] md:px-8 lg:pb-5 lg:pt-8 xl:px-10 [@media(min-width:1024px)_and_(max-height:820px)]:pb-3 [@media(min-width:1024px)_and_(max-height:820px)]:pt-5">
        <p className="text-[11.5px] font-medium uppercase tracking-[0.18em] text-[var(--alcohn-bronze)]">
          {L('Pedido')} #{tracking.shortId}
        </p>
        <h1 className="mt-3 text-[2rem] font-semibold leading-[1.04] tracking-tight md:text-[2.4rem] xl:text-[2.6rem] [@media(min-width:1024px)_and_(max-height:820px)]:mt-2 [@media(min-width:1024px)_and_(max-height:820px)]:text-[1.85rem]">
          {L(title)} <span className="text-[var(--alcohn-bronze)]">{L(accent)}</span>
        </h1>
        {heroDetail && <p className="mt-4 text-[14.5px] leading-relaxed text-neutral-300 [@media(min-width:1024px)_and_(max-height:820px)]:mt-2 [@media(min-width:1024px)_and_(max-height:820px)]:text-[13.5px]">{L(heroDetail)}</p>}
        {tracking.eta && <EtaBox eta={tracking.eta} machine={tracking.machine} items={tracking.items} L={L} />}
      </header>

      {/* ---------- Sello ---------- */}
      <section
        ref={visorRef}
        aria-label={L('Tu sello')}
        className={`relative w-full [grid-area:visor] sm:aspect-square lg:aspect-auto lg:h-full ${stamps.length > 1 ? 'aspect-[5/6]' : 'aspect-[6/5]'}`}
      >
        {stamp ? (
          <OrderStampViewer
            stamp={stamp}
            orderId={tracking.id}
            market={market}
            shareVideoUrl={tracking.shareVideoUrl}
            request={viewRequest}
            accessories={accessories}
          />
        ) : (
          <StampViewerTeaser market={market} mode={tracking.items.some((i) => i.needsDesign) ? 'pendiente' : 'sin_diseno'}
            canAdd={showUpsell}
            accessories={accessories}
          />
        )}
        {stamps.length > 1 && (
          // Debajo de la fila de "Descargar vector" y "Compartir"; en celular, una sola fila que se desliza.
          <div className="absolute inset-x-3 top-[56px] overflow-x-auto [scrollbar-width:none] md:inset-x-5 md:top-[64px] [&>div]:w-max [&>div]:flex-nowrap md:[&>div]:w-auto md:[&>div]:flex-wrap [&_button]:whitespace-nowrap">
            <ViewerTabs
              size="sm"
              label={L('Elegí el sello')}
              options={stamps.map((s, i) => ({
                id: String(i),
                label: `${s.title}${stamps.filter((o) => o.title === s.title).length > 1 ? ` (${i + 1})` : ''}`,
              }))}
              value={String(selected)}
              onChange={(id) => setSelected(Number(id))}
            />
          </div>
        )}
      </section>

      {/* ---------- Sumá algo más ---------- */}
      {showUpsell && (
        <aside ref={sumarRef} className="scroll-mt-20 bg-[var(--alcohn-paper)] px-5 py-8 text-neutral-950 [grid-area:sumar] md:px-8 lg:overflow-y-auto lg:px-6 lg:py-6 xl:px-7 [@media(min-width:1024px)_and_(max-height:820px)]:py-3">
          <OrderUpsell tracking={tracking} onUpdated={setTracking} />
        </aside>
      )}

      {showUpsell && <MobileSumarBar tracking={tracking} target={sumarRef} L={L} />}

      {/* ---------- Estado y detalle ---------- */}
      <section
        aria-label={L('Estado del pedido')}
        className="flex flex-col gap-6 px-5 pb-10 pt-8 [grid-area:estado] md:px-8 lg:min-h-0 lg:overflow-y-auto lg:pb-8 lg:pt-2 xl:px-10 [@media(min-width:1024px)_and_(max-height:820px)]:gap-4 [@media(min-width:1024px)_and_(max-height:820px)]:pb-5"
      >
        <StageList stages={tracking.stages} L={L} />

        {designReview && (
          <div className="border-l-2 border-[var(--alcohn-bronze)] px-4 py-1">
            <p className="text-[14px] font-semibold text-white">{L('¿Ves algo que no esté bien en tu diseño?')}</p>
            <p className="mt-0.5 text-[13px] text-neutral-400">{L('Avisanos antes de que entre a la máquina.')}</p>
            <a
              href={whatsappHref(`Hola Alcohn, vi el 3D de mi pedido #${tracking.shortId} y quiero consultar algo del diseño.`)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                pushGtmEvent('click_whatsapp', { ubicacion: 'pedido_revision_diseno', market });
                void trackEvent('whatsapp_click', {
                  metadata: { ubicacion: 'pedido_revision_diseno', orden_id: tracking.id, market },
                });
              }}
              className="mt-1 inline-flex min-h-[40px] items-center text-[13px] font-semibold text-[#4cc982] underline underline-offset-2"
            >
              {L('Escribirnos por WhatsApp')}
            </a>
          </div>
        )}

        {heroExtra && (
          <div className="space-y-3 border-l-2 border-[var(--alcohn-bronze)] pl-4 text-neutral-300 empty:hidden [&_.text-neutral-700]:text-neutral-300 [&_.text-neutral-900]:text-white">
            {heroExtra}
          </div>
        )}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/10 pt-5 text-[13px] lg:mt-auto">
          <div className="col-span-2">
            <dt className="flex items-baseline justify-between gap-3 text-[11px] uppercase tracking-[0.16em] text-neutral-500">
              {L('Tu pedido')}
              {stamp && stamp.mockupMaterial !== 'lacre' && (
              <button
                type="button"
                onClick={showIncludes}
                className="text-[12px] normal-case tracking-normal text-neutral-300 underline underline-offset-2 hover:text-white"
              >
                {L('Qué incluye')}
              </button>
              )}
            </dt>
            <dd className="mt-1 space-y-0.5 text-neutral-200">
              {tracking.items.map((i) => (
                <p key={i.id}>
                  {i.qty > 1 ? `${i.qty} × ` : ''}
                  {i.title}
                  {i.sizeLabel ? <span className="text-neutral-500"> · {i.sizeLabel}</span> : null}
                </p>
              ))}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">{L('Entrega')}</dt>
            <dd className="mt-1 text-neutral-200">{deliveryLabel}</dd>
          </div>
          {tracking.shipping.tracking ? (
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">{L('Seguimiento')}</dt>
              <dd className="mt-1 font-mono text-neutral-200">{tracking.shipping.tracking}</dd>
            </div>
          ) : tracking.balance > 0 ? (
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">{L('Saldo pendiente')}</dt>
              <dd className="mt-1 text-neutral-200">
                ${tracking.balance.toLocaleString('es-AR')}
                {tracking.balanceShipping === 'aparte' ? (
                  <span className="text-neutral-400"> + {L('envío')}</span>
                ) : tracking.balanceShipping === 'incluido' ? (
                  <span className="text-neutral-500"> · {L('con envío')}</span>
                ) : null}
              </dd>
            </div>
          ) : null}
          <div className="col-span-2 flex flex-wrap gap-x-5 gap-y-1 pt-1">
            <Link
              href={marketPath(market, '/como-usar-sellos')}
              className="text-neutral-300 underline underline-offset-2 hover:text-white"
            >
              {L('Cómo usar tu sello')}
            </Link>
            <a
              href={whatsappHref(`Hola Alcohn, tengo una consulta sobre mi pedido #${tracking.shortId}.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-neutral-300 underline underline-offset-2 hover:text-white"
            >
              {L('Consultas por WhatsApp')}
            </a>
            {variant === 'confirmacion' && (
              <Link
                href={marketPath(market, `/pedido/${tracking.id}`)}
                className="text-neutral-300 underline underline-offset-2 hover:text-white"
              >
                {L('Link de tu pedido')}
              </Link>
            )}
          </div>
        </dl>
      </section>
    </div>
  );
}
