'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { OrderSuggestion, OrderTracking, StampOffer } from '@/lib/orders/orderTracking';
import { offerMockupMaterial, versionRange, versionSizeForLong } from '@/lib/orders/stampOffers';
import { getAccessoryBySlug, getAccessoryLinkPrice } from '@/data/accessories';
import { config } from '@/lib/config';
import { pushGtmEvent } from '@/lib/analytics/gtm';
import { trackEvent } from '@/lib/analytics/client';
import { isAccessoryAvailableInMarket } from '@/lib/markets/catalog';
import { localizeText } from '@/lib/markets/localizeText';
import { marketPath } from '@/lib/markets/paths';
import { formatCatalogPriceFromLinkArs } from '@/lib/markets/pricing';
import AddStampSheet from './AddStampSheet';
import PedidoModal from './PedidoModal';
import { sumarAlPedido } from './sumarApi';

function whatsappUrl(shortId: string, what: string): string {
  const phone = String(config.whatsapp.number || '').replace(/\D/g, '');
  const text = `Hola Alcohn 👋 Quiero sumar ${what} a mi pedido #${shortId}.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const ars = (n: number) => `$${n.toLocaleString('es-AR')}`;

/** Lo que se confirma en el cartel: un accesorio o un sello recomendado. */
type Pick = {
  kind: 'accesorio' | 'oferta';
  /** slug del accesorio o id de la oferta. */
  ref: string;
  title: string;
  image: string | null;
  pitch: string;
  priceArs: number;
  recomendado: boolean;
  /** Bonificación de envío si este sello completa los 3 (se descuenta del precio). */
  credit?: number;
  /** Sello recomendado: se puede cambiar la medida en el cartel. */
  offer?: StampOffer;
};

const cmTxt = (mm: number) => (mm / 10).toLocaleString('es-AR', { maximumFractionDigits: 1 });

/**
 * Medida del sello en el cartel: deslizador para su logo (misma proporción), botones para las
 * medidas del sello patrio. Pide el precio de esa medida al cotizador.
 */
function SizePicker({
  offer,
  value,
  onChange,
}: {
  offer: StampOffer;
  value: { w: number; h: number };
  onChange: (v: { w: number; h: number }) => void;
}) {
  if (offer.kind === 'estandar') {
    if (!offer.sizes || offer.sizes.length < 2) return null;
    return (
      <div className="mt-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500">Medida</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {offer.sizes.map((z) => {
            const on = z.widthMm === value.w && z.heightMm === value.h;
            return (
              <button
                key={z.label}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ w: z.widthMm, h: z.heightMm })}
                className={`min-h-[36px] border px-2.5 text-[12.5px] tabular-nums ${
                  on ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-300 bg-white text-neutral-900 hover:border-neutral-950'
                }`}
              >
                {z.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  const { minLong, maxLong } = versionRange(offer.widthMm, offer.heightMm);
  const long = Math.max(value.w, value.h);
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between">
        <label htmlFor="medida-version" className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500">
          Medida
        </label>
        <span className="text-[14px] font-semibold tabular-nums">
          {cmTxt(value.w)} × {cmTxt(value.h)} cm
        </span>
      </div>
      <input
        id="medida-version"
        type="range"
        min={minLong}
        max={maxLong}
        step={1}
        value={long}
        onChange={(e) => onChange(versionSizeForLong(offer.widthMm, offer.heightMm, Number(e.target.value)))}
        className="mt-2 w-full accent-[var(--alcohn-bronze-dark)]"
      />
      <div className="flex justify-between text-[11px] tabular-nums text-neutral-500">
        <span>{cmTxt(minLong)} cm</span>
        <span>{cmTxt(maxLong)} cm</span>
      </div>
    </div>
  );
}

type Confirm =
  | { status: 'pregunta'; item: Pick; key: string }
  | { status: 'enviando'; item: Pick; key: string }
  | { status: 'listo'; item: Pick }
  | { status: 'error'; item: Pick; key: string; message: string };

const FALLBACK_STAMP = '/images/sello/sello-personalizado-logo.webp';

/** La muestra generada, encima de la foto; aparece cuando terminó de cargar. */
function MockupLayer({ src }: { src: string }) {
  const [ok, setOk] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // Si cargó antes de que React se enganche (viene en el HTML), el onLoad no llega.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) setOk(true);
  }, [src]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt=""
      loading="lazy"
      onLoad={() => setOk(true)}
      onError={() => setOk(false)}
      className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 group-hover:scale-[1.04] motion-reduce:transition-none ${
        ok ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}

/**
 * Miniatura de la fila: la foto manda (es lo que vende). Toda la tarjeta es el botón; el
 * "+ Sumar" sobre la foto deja claro qué pasa al tocarla. Abajo, nombre y medida · precio.
 */
function Tile({
  image,
  imageFit = 'cover',
  mockup,
  badge,
  title,
  sub,
  cta,
  highlight,
}: {
  image: string;
  imageFit?: 'cover' | 'contain';
  /** Muestra sobre su material: tapa la foto cuando termina de cargar (si falla, queda la foto). */
  mockup?: string | null;
  badge?: string | null;
  title: string;
  sub?: string | null;
  cta: string;
  highlight?: boolean;
}) {
  return (
    <span
      className={`flex h-full flex-col bg-white text-left outline outline-1 transition-[outline-color] group-hover:outline-neutral-900 group-focus-visible:outline-2 group-focus-visible:outline-neutral-900 ${
        highlight ? 'outline-[var(--alcohn-bronze)] outline-2' : 'outline-[var(--alcohn-line)]'
      }`}
    >
      <span
        className={`relative block aspect-square w-full overflow-hidden [@media(min-width:1024px)_and_(max-height:820px)]:aspect-[5/4] ${
          imageFit === 'contain' ? 'bg-[#efe9df]' : 'bg-neutral-100'
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image}
          alt=""
          loading="lazy"
          className={`h-full w-full transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none ${
            imageFit === 'contain' ? 'object-contain p-3' : 'object-cover'
          }`}
        />
        {mockup && <MockupLayer src={mockup} />}
        {badge && (
          <span className="absolute left-1.5 top-1.5 bg-[var(--alcohn-bronze)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white">
            {badge}
          </span>
        )}
        <span className="absolute bottom-1.5 right-1.5 inline-flex h-7 items-center gap-1 bg-neutral-950 px-2 text-[11px] font-semibold uppercase tracking-wider text-white group-hover:bg-[var(--alcohn-bronze-dark)]">
          <span aria-hidden className="text-[14px] leading-none">+</span>
          {cta}
        </span>
      </span>
      <span className="block px-2 pb-2 pt-1.5">
        <span className="line-clamp-2 block text-[12.5px] font-semibold leading-tight text-neutral-950">{title}</span>
        {sub && <span className="mt-0.5 block text-[11.5px] leading-snug text-neutral-600">{sub}</span>}
      </span>
    </span>
  );
}

/** Botón directo o link de WhatsApp (solo fuera de Argentina). Afuera del panel: si no, se
 * vuelve a montar en cada render y las muestras parpadean. */
function Action({
  direct,
  shortId,
  whatsapp,
  label,
  onClick,
  children,
}: {
  direct: boolean;
  shortId: string;
  whatsapp: string;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return direct ? (
    <button type="button" aria-label={label} className="group block h-full w-full focus-visible:outline-none" onClick={onClick}>
      {children}
    </button>
  ) : (
    <a
      href={whatsappUrl(shortId, whatsapp)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      onClick={onClick}
      className="group block h-full focus-visible:outline-none"
    >
      {children}
    </a>
  );
}

/**
 * Panel "Sumá algo más a tu pedido" (columna derecha en compu, debajo del sello en celular).
 * Dos cuadrículas con foto grande:
 *  - Sumar otro sello: su mismo logo en otra medida, sellos patrios y otro logo (sube el
 *    archivo y ve la muestra ahí mismo, en `AddStampSheet`).
 *  - Accesorios: lo recomendado según uso, material y medida primero.
 * En Argentina se suma directo con un cartel de confirmación (va al saldo del pedido), con el
 * pedido pago o con la transferencia en revisión. Afuera de Argentina, por WhatsApp.
 */
export default function OrderUpsell({
  tracking,
  onUpdated,
}: {
  tracking: OrderTracking;
  onUpdated: (t: OrderTracking) => void;
}) {
  const market = tracking.market;
  const L = (s: string) => localizeText(s, market);
  const direct = tracking.canAddDirect;
  const titleId = useId();
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [stampOpen, setStampOpen] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const addedTimer = useRef<number | null>(null);

  const suggestions = tracking.suggestions.filter((s) => isAccessoryAvailableInMarket(s.slug, market));
  const offers = tracking.stampOffers ?? [];
  const price = (s: OrderSuggestion) => {
    if (market === 'ar') return ars(s.priceArs);
    const a = getAccessoryBySlug(s.slug);
    return a ? formatCatalogPriceFromLinkArs(getAccessoryLinkPrice(a), market) : '';
  };

  const track = (destino: string, extra: Record<string, unknown> = {}) => {
    pushGtmEvent('pedido_sumar_click', { destino, market, ...extra });
    void trackEvent('pedido_sumar_click', { metadata: { orden_id: tracking.id, destino, market, ...extra } });
  };

  const flashAdded = (title: string) => {
    setJustAdded(title);
    if (addedTimer.current) window.clearTimeout(addedTimer.current);
    addedTimer.current = window.setTimeout(() => setJustAdded(null), 6000);
  };

  // Medida elegida en el cartel (sellos recomendados) y su precio.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [sizePrice, setSizePrice] = useState<{ key: string; value: number | null } | null>(null);
  const sizeKey = size ? `${size.w}x${size.h}` : '';
  const offerOf = confirm && confirm.status !== 'listo' ? confirm.item.offer ?? null : null;
  const changed = Boolean(offerOf && size && (size.w !== offerOf.widthMm || size.h !== offerOf.heightMm));
  useEffect(() => {
    if (!changed || !size) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      fetch('/api/cotizador', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ancho_mm: size.w, alto_mm: size.h }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { precio_transferencia_ars?: number } | null) => {
          if (!cancelled) setSizePrice({ key: sizeKey, value: d?.precio_transferencia_ars ?? null });
        })
        .catch(() => !cancelled && setSizePrice({ key: sizeKey, value: null }));
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizeKey, changed]);
  /** Precio de la medida elegida: undefined mientras se cotiza, null si no se puede cotizar. */
  const currentPrice = (item: Pick): number | null | undefined =>
    !changed ? item.priceArs : sizePrice && sizePrice.key === sizeKey ? sizePrice.value : undefined;

  const sumar = async () => {
    if (!confirm || confirm.status === 'listo' || confirm.status === 'enviando') return;
    const { item, key } = confirm;
    const price = currentPrice(item);
    if (typeof price !== 'number') return;
    setConfirm({ status: 'enviando', item, key });
    try {
      const data = await sumarAlPedido(
        tracking,
        item.kind === 'accesorio'
          ? { tipo: 'accesorio', slug: item.ref, key }
          : { tipo: 'oferta', offerId: item.ref, key, ...(changed && size ? { widthMm: size.w, heightMm: size.h } : {}) },
        { title: item.title, price: Math.max(0, price - (item.credit ?? 0)) }
      );
      setConfirm({ status: 'listo', item });
      onUpdated(data.tracking);
      flashAdded(item.title);
      pushGtmEvent('pedido_sumado', { tipo: item.kind, destino: item.ref, value: data.price, currency: 'ARS', market });
      void trackEvent('pedido_sumado', {
        metadata: { orden_id: tracking.id, tipo: item.kind, slug: item.ref, precio: data.price, recomendado: item.recomendado },
      });
    } catch (err) {
      setConfirm({ status: 'error', item, key, message: err instanceof Error ? err.message : 'No pudimos sumarlo.' });
    }
  };

  const ask = (item: Pick) => {
    setSize(item.offer ? { w: item.offer.widthMm, h: item.offer.heightMm } : null);
    setSizePrice(null);
    setConfirm({ status: 'pregunta', item, key: newKey() });
    track(item.ref, { recomendado: item.recomendado });
  };

  const sectionLabel =
    'text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500 [@media(min-width:1024px)_and_(max-height:820px)]:text-[10px]';
  const row = 'mt-2 grid grid-cols-3 gap-2';
  const accesorios = suggestions.slice(0, 3);
  // Envío gratis desde 3 sellos: cuántos le faltan y cuánto se le descuenta con el que completa.
  const fsInfo = tracking.freeShipping;
  // Solo cuando falta uno y se cobró envío (lo que se descuenta): con un sello, "te faltan 2" no convence.
  const freeNudge = direct && fsInfo && !fsInfo.applied && fsInfo.missing === 1 && fsInfo.shippingCost > 0 ? fsInfo : null;
  const stampCredit = freeNudge && freeNudge.missing === 1 ? freeNudge.shippingCost : 0;
  const mockupMaterial = offerMockupMaterial(tracking.useProfile.usoSlug, tracking.useProfile.material);
  const mockupWord = { cuero: 'cuero', madera: 'madera', pan: 'pan', lacre: 'lacre' }[mockupMaterial];
  const offerMockup = (o: StampOffer) =>
    o.mockup
      ? `/api/orders/${tracking.id}/oferta-mockup?oferta=${encodeURIComponent(o.id)}&material=${mockupMaterial}&v=5`
      : null;

  return (
    <section aria-labelledby="sumar-titulo" className="flex h-full flex-col">
      <h2
        id="sumar-titulo"
        className="text-[1.45rem] font-semibold leading-[1.1] tracking-tight text-neutral-950 xl:text-[1.6rem] [@media(min-width:1024px)_and_(max-height:820px)]:text-[1.25rem]"
      >
        {L('Sumá algo más a tu pedido')}
      </h2>
      {freeNudge ? (
        <div className="mt-2.5 flex items-center gap-3 bg-[#11100e] px-3 py-2.5 text-white [@media(min-width:1024px)_and_(max-height:820px)]:mt-2 [@media(min-width:1024px)_and_(max-height:820px)]:py-2">
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-[var(--alcohn-bronze)]" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
            <path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7" strokeLinejoin="round" />
            <circle cx="6.5" cy="17" r="1.6" />
            <circle cx="17" cy="17" r="1.6" />
          </svg>
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold leading-tight">
              {freeNudge.missing === 1
                ? L('Te falta 1 sello para el envío gratis')
                : L(`Te faltan ${freeNudge.missing} sellos para el envío gratis`)}
            </span>
            <span className="mt-0.5 block text-[12px] leading-snug text-neutral-400">
              {freeNudge.missing === 1 && freeNudge.shippingCost > 0
                ? L(`Sumá uno y te descontamos los ${ars(freeNudge.shippingCost)} del envío.`)
                : L('Desde 3 sellos en el mismo pedido, el envío es gratis.')}
            </span>
          </span>
          <span className="flex shrink-0 gap-1" aria-label={L(`${freeNudge.stamps} de 3 sellos`)}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-2 w-4 ${i < freeNudge.stamps ? 'bg-[var(--alcohn-bronze)]' : 'bg-white/20'}`}
              />
            ))}
          </span>
        </div>
      ) : (
        <p className="mt-1.5 text-[13px] leading-snug text-neutral-600">
          {direct
            ? L('Viaja en el mismo envío y se paga con el saldo, sin otra seña.')
            : L('Viaja en el mismo envío: escribinos y lo sumamos.')}
        </p>
      )}

      {justAdded && (
        <p role="status" className="mt-3 flex items-center gap-2 bg-[#11100e] px-3 py-2 text-[13px] text-white">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--alcohn-bronze)] text-[#11100e]">
            <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.6} aria-hidden>
              <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          {L(`Sumamos ${justAdded} a tu pedido.`)}
        </p>
      )}

      {/* ---------- Sumar otro sello ---------- */}
      <h3 className={`mt-4 ${sectionLabel} [@media(min-width:1024px)_and_(max-height:820px)]:mt-2.5`}>{L('Otro sello')}
        {offers.some((o) => o.mockup) && (
          <span className="font-normal normal-case tracking-normal text-neutral-500"> · {L(`así marca en ${mockupWord}`)}</span>
        )}
      </h3>
      {offers.length > 0 && (
        <ul className={row}>
          {offers.slice(0, 3).map((o) => (
            <li key={o.id}>
              <Action
                direct={direct}
                shortId={tracking.shortId}
                label={`${L('Sumar')} ${L(o.title)}, ${o.sizeLabel}, ${ars(o.priceArs)}`}
                whatsapp={o.kind === 'version' ? `mi mismo logo en ${o.sizeLabel}` : `un sello ${o.title} de ${o.sizeLabel}`}
                onClick={() =>
                  direct
                    ? ask({
                        kind: 'oferta',
                        ref: o.id,
                        title: o.title,
                        image: offerMockup(o) ?? o.image ?? FALLBACK_STAMP,
                        pitch: o.kind === 'version' ? `${o.reason}. Elegí la medida de esta versión.` : o.pitch,
                        offer: o,
                        priceArs: o.priceArs,
                        recomendado: o.kind === 'version',
                        credit: stampCredit,
                      })
                    : track(o.id, { recomendado: o.kind === 'version' })
                }
              >
                <Tile
                  mockup={offerMockup(o)}
                  image={o.image ?? FALLBACK_STAMP}
                  imageFit={o.kind === 'version' && o.image ? 'contain' : 'cover'}
                  badge={o.kind === 'version' ? L('Recomendado') : null}
                  title={L(o.title)}
                  sub={`${o.sizeLabel} · ${ars(o.priceArs)}`}
                  cta={L('Sumar')}
                  highlight={o.kind === 'version'}
                />
              </Action>
            </li>
          ))}
        </ul>
      )}
      {/* Otro logo: sube el archivo y ve la muestra ahí mismo. */}
      <div className="mt-2">
        <Action
                direct={direct}
                shortId={tracking.shortId}
          label={L('Sumar un sello con otro logo')}
          whatsapp="otro sello con otro diseño"
          onClick={() => {
            if (direct) setStampOpen(true);
            track('otro_sello');
          }}
        >
          <span className="flex items-center gap-3 bg-white p-1.5 pr-2 text-left outline outline-1 outline-[var(--alcohn-line)] transition-[outline-color] group-hover:outline-neutral-900 group-focus-visible:outline-2 group-focus-visible:outline-neutral-900">
            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center bg-[#efe9df] text-[var(--alcohn-bronze-dark)]">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8}>
                <path d="M12 16V4m0 0l-4.5 4.5M12 4l4.5 4.5M4.5 15v3.5A1.5 1.5 0 006 20h12a1.5 1.5 0 001.5-1.5V15" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-semibold leading-tight text-neutral-950">
                {L(tracking.hasMakeable ? 'Otro logo, tu firma o un monograma' : 'Un sello con tu logo')}
              </span>
              <span className="mt-0.5 block text-[11.5px] leading-tight text-neutral-600 [@media(min-width:1024px)_and_(max-height:820px)]:hidden">
                {direct ? L('Subilo y mirá la muestra antes de sumarlo') : L('Pedilo por WhatsApp')}
              </span>
            </span>
            <span className="inline-flex h-7 shrink-0 items-center gap-1 bg-neutral-950 px-2 text-[11px] font-semibold uppercase tracking-wider text-white group-hover:bg-[var(--alcohn-bronze-dark)]">
              <span aria-hidden className="text-[14px] leading-none">+</span>
              {L('Subir')}
            </span>
          </span>
        </Action>
      </div>

      {/* ---------- Accesorios: lo recomendado primero ---------- */}
      {accesorios.length > 0 && (
        <>
          <div className="mt-4 flex items-baseline justify-between gap-3 [@media(min-width:1024px)_and_(max-height:820px)]:mt-2.5">
            <h3 className={sectionLabel}>{L('Accesorios')}</h3>
            <Link
              href={marketPath(market, '/accesorios')}
              onClick={() => track('catalogo_accesorios')}
              className="text-[12px] font-medium text-neutral-900 underline underline-offset-2"
            >
              {L('Ver todos')}
            </Link>
          </div>
          <ul className={row}>
            {accesorios.map((s) => (
              <li key={s.slug}>
                <Action
                direct={direct}
                shortId={tracking.shortId}
                  label={`${L('Sumar')} ${L(s.title)}, ${price(s)}`}
                  whatsapp={`un ${s.title.toLowerCase()}`}
                  onClick={() =>
                    direct
                      ? ask({
                          kind: 'accesorio',
                          ref: s.slug,
                          title: s.title,
                          image: s.image,
                          pitch: s.reason ? `${s.reason}. ${s.pitch}` : s.pitch,
                          priceArs: s.priceArs,
                          recomendado: Boolean(s.reason),
                        })
                      : track(s.slug, { recomendado: Boolean(s.reason) })
                  }
                >
                  <Tile
                    image={s.image}
                    badge={s.reason ? L('Recomendado') : null}
                    title={L(s.title)}
                    sub={price(s)}
                    cta={L('Sumar')}
                    highlight={Boolean(s.reason)}
                  />
                </Action>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Confirmación */}
      <PedidoModal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        labelledBy={titleId}
        busy={confirm?.status === 'enviando'}
      >
        {confirm && (
          <div className="p-6 sm:p-7">
            {confirm.status === 'listo' ? (
              <div className="text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--alcohn-bronze)] text-white">
                  <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <h3 id={titleId} className="mt-4 text-xl font-semibold tracking-tight">
                  Listo, fue añadido
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-neutral-600">
                  {confirm.item.title} ya está en tu pedido #{tracking.shortId}. Te llega todo junto, en el mismo envío.
                </p>
                {!tracking.addsToCart && (
                  <p className="mt-2 text-[13px] leading-relaxed text-neutral-500">
                    Te mandamos el pedido actualizado por WhatsApp. Si lo sumaste sin querer, respondé ese mensaje y lo sacamos.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setConfirm(null)}
                  className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center bg-neutral-950 px-6 text-[13px] font-semibold uppercase tracking-wider text-white hover:bg-black"
                >
                  Listo
                </button>
              </div>
            ) : (
              <>
                <h3 id={titleId} className="text-xl font-semibold tracking-tight">
                  ¿Sumamos esto a tu pedido?
                </h3>
                <div className="mt-4 flex items-center gap-4 border border-[var(--alcohn-line)] bg-white p-3">
                  <span className="relative h-20 w-20 shrink-0 overflow-hidden bg-neutral-100">
                    {confirm.item.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={confirm.item.image} alt="" className="h-full w-full object-contain" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold leading-tight">{confirm.item.title}</span>
                    <span className="mt-1 block text-[13px] leading-snug text-neutral-600">{confirm.item.pitch}</span>
                  </span>
                </div>
                {confirm.item.offer && size && (
                  <SizePicker offer={confirm.item.offer} value={size} onChange={setSize} />
                )}
                {(() => {
                  const p = currentPrice(confirm.item);
                  const fmt = (n: number) => (p === undefined ? '…' : p === null ? 'A cotizar' : ars(n));
                  const credit = confirm.item.credit ?? 0;
                  return credit > 0 ? (
                    <div className="mt-4 space-y-1.5 border-t border-[var(--alcohn-line)] pt-4 text-[14px]">
                      <div className="flex items-baseline justify-between">
                        <span className="text-neutral-600">Precio por transferencia</span>
                        <span className="tabular-nums">{fmt(p ?? 0)}</span>
                      </div>
                      <div className="flex items-baseline justify-between text-[var(--alcohn-bronze-dark)]">
                        <span>Envío gratis: llegás a 3 sellos</span>
                        <span className="tabular-nums">−{ars(Math.min(credit, p ?? credit))}</span>
                      </div>
                      <div className="flex items-baseline justify-between border-t border-[var(--alcohn-line)] pt-2">
                        <span className="font-semibold">Se suma al saldo</span>
                        <span className="text-xl font-semibold tabular-nums">{fmt(Math.max(0, (p ?? 0) - credit))}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex items-baseline justify-between border-t border-[var(--alcohn-line)] pt-4">
                      <span className="text-[14px] text-neutral-600">Precio por transferencia</span>
                      <span className="text-xl font-semibold tabular-nums">{fmt(p ?? 0)}</span>
                    </div>
                  );
                })()}
                <p className="mt-2 text-[12.5px] leading-relaxed text-neutral-600">
                  Se suma al saldo de tu pedido #{tracking.shortId}: lo abonás por transferencia junto con el resto
                  cuando esté listo, antes del envío. No hace falta otra seña.
                </p>
                {confirm.status === 'error' && <p className="mt-3 text-[13px] text-amber-800">{confirm.message}</p>}
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirm(null)}
                    disabled={confirm.status === 'enviando'}
                    className="min-h-[48px] border border-neutral-300 bg-white text-[13px] font-semibold uppercase tracking-wider text-neutral-900 hover:border-neutral-950"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={sumar}
                    disabled={confirm.status === 'enviando' || typeof currentPrice(confirm.item) !== 'number'}
                    className="min-h-[48px] bg-neutral-950 text-[13px] font-semibold uppercase tracking-wider text-white hover:bg-black disabled:opacity-70"
                  >
                    {confirm.status === 'enviando' ? 'Sumando…' : 'Sí, sumar'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </PedidoModal>

      {direct && (
        <AddStampSheet
          credit={stampCredit}
          open={stampOpen}
          onClose={() => setStampOpen(false)}
          tracking={tracking}
          onAdded={(t, info) => {
            onUpdated(t);
            flashAdded(info.title);
          }}
        />
      )}
    </section>
  );
}
