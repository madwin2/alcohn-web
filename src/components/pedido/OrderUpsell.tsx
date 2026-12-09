'use client';

import { useId, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { OrderSuggestion, OrderTracking } from '@/lib/orders/orderTracking';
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

type Confirm =
  | { status: 'pregunta'; item: OrderSuggestion; key: string }
  | { status: 'enviando'; item: OrderSuggestion; key: string }
  | { status: 'listo'; item: OrderSuggestion }
  | { status: 'error'; item: OrderSuggestion; key: string; message: string };

/**
 * Panel "Sumá algo más a tu pedido" (columna derecha en compu, debajo del sello en celular).
 * Lo recomendado según uso, material y medida va primero. En Argentina se suma directo con un
 * cartel de confirmación (va al saldo del pedido); afuera, por WhatsApp.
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

  const sumarAccesorio = async () => {
    if (!confirm || confirm.status === 'listo' || confirm.status === 'enviando') return;
    const { item, key } = confirm;
    setConfirm({ status: 'enviando', item, key });
    try {
      const data = await sumarAlPedido(
        tracking,
        { tipo: 'accesorio', slug: item.slug, key },
        { title: item.title, price: item.priceArs }
      );
      setConfirm({ status: 'listo', item });
      onUpdated(data.tracking);
      flashAdded(item.title);
      pushGtmEvent('pedido_sumado', { tipo: 'accesorio', destino: item.slug, value: data.price, currency: 'ARS', market });
      void trackEvent('pedido_sumado', {
        metadata: { orden_id: tracking.id, tipo: 'accesorio', slug: item.slug, precio: data.price, recomendado: Boolean(item.reason) },
      });
    } catch (err) {
      setConfirm({ status: 'error', item, key, message: err instanceof Error ? err.message : 'No pudimos sumarlo.' });
    }
  };

  return (
    <section aria-labelledby="sumar-titulo" className="flex h-full flex-col">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--alcohn-bronze-dark)]">
        {L('Antes de que salga')}
      </p>
      <h2
        id="sumar-titulo"
        className={`mt-1.5 text-[1.6rem] font-semibold leading-[1.1] tracking-tight text-neutral-950 xl:text-[1.85rem] [@media(min-width:1024px)_and_(max-height:820px)]:text-[1.45rem]`}
      >
        {L('Sumá algo más a tu pedido')}
      </h2>
      <p className="mt-2 text-[13.5px] leading-relaxed text-neutral-600">
        {direct
          ? L('Lo agregamos a este mismo pedido y te llega todo junto.')
          : L('Escribinos y lo agregamos a este mismo pedido.')}
      </p>

      {justAdded && (
        <p role="status" className="mt-3 flex items-center gap-2 bg-[#11100e] px-3 py-2.5 text-[13px] text-white">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--alcohn-bronze)] text-[#11100e]">
            <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.6} aria-hidden>
              <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          {L(`Sumamos ${justAdded} a tu pedido.`)}
        </p>
      )}

      {/* Otro sello */}
      {direct ? (
        <button
          type="button"
          onClick={() => {
            setStampOpen(true);
            track('otro_sello');
          }}
          className={`group mt-5 block w-full bg-[#11100e] p-4 text-left text-white hover:bg-black [@media(min-width:1024px)_and_(max-height:820px)]:mt-3 [@media(min-width:1024px)_and_(max-height:820px)]:py-3`}
        >
          <span className="block text-[11px] uppercase tracking-[0.18em] text-[var(--alcohn-bronze)]">{L('Otro diseño')}</span>
          <span className="mt-1.5 block text-[16px] font-semibold leading-snug">
            {L('Otro sello: tu firma, una versión chica o una segunda marca')}
          </span>
          <span className={`mt-3 inline-flex min-h-[40px] items-center text-[12.5px] font-semibold uppercase tracking-wider text-[var(--alcohn-bronze)] group-hover:underline [@media(min-width:1024px)_and_(max-height:820px)]:mt-1`}>
            {L('Subir logo y ver muestra')} →
          </span>
        </button>
      ) : (
        <a
          href={whatsappUrl(tracking.shortId, 'otro sello con otro diseño')}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('otro_sello')}
          className={`group mt-5 block bg-[#11100e] p-4 text-white hover:bg-black [@media(min-width:1024px)_and_(max-height:820px)]:mt-3 [@media(min-width:1024px)_and_(max-height:820px)]:py-3`}
        >
          <span className="block text-[11px] uppercase tracking-[0.18em] text-[var(--alcohn-bronze)]">{L('Otro diseño')}</span>
          <span className="mt-1.5 block text-[16px] font-semibold leading-snug">
            {L('Otro sello: tu firma, una versión chica o una segunda marca')}
          </span>
          <span className="mt-3 inline-flex min-h-[40px] items-center text-[12.5px] font-semibold uppercase tracking-wider text-[var(--alcohn-bronze)] group-hover:underline">
            {L('Pedir por WhatsApp')} →
          </span>
        </a>
      )}

      {/* Accesorios: lo recomendado primero */}
      <ul className={`mt-3 space-y-2.5 [@media(min-width:1024px)_and_(max-height:820px)]:space-y-2`}>
        {suggestions.map((s) => {
          const inner = (
            <>
              <span className={`relative h-[68px] w-[68px] shrink-0 overflow-hidden bg-neutral-100 [@media(min-width:1024px)_and_(max-height:820px)]:h-[52px] [@media(min-width:1024px)_and_(max-height:820px)]:w-[52px]`}>
                <Image src={s.image} alt="" fill sizes="68px" className="object-cover" />
              </span>
              <span className="min-w-0 flex-1">
                {s.reason && (
                  <span className="mb-0.5 block text-[10.5px] font-semibold uppercase leading-tight tracking-[0.08em] text-[var(--alcohn-bronze-dark)]">
                    {L(s.reason)}
                  </span>
                )}
                <span className="block text-[14px] font-semibold leading-tight text-neutral-950">{L(s.title)}</span>
                <span className="mt-0.5 block text-[12.5px] text-neutral-600">{price(s)}</span>
              </span>
              <span className="shrink-0 border border-neutral-900 px-3 py-2 text-[12px] font-semibold uppercase tracking-wider text-neutral-900 group-hover:bg-neutral-900 group-hover:text-white">
                {L('Sumar')}
              </span>
            </>
          );
          const cls = `group flex w-full items-center gap-3 border bg-white p-2.5 text-left hover:border-neutral-900 [@media(min-width:1024px)_and_(max-height:820px)]:p-2 ${
            s.reason ? 'border-[var(--alcohn-bronze)]' : 'border-[var(--alcohn-line)]'
          }`;
          return (
            <li key={s.slug}>
              {direct ? (
                <button
                  type="button"
                  className={cls}
                  onClick={() => {
                    setConfirm({ status: 'pregunta', item: s, key: newKey() });
                    track(s.slug, { recomendado: Boolean(s.reason) });
                  }}
                >
                  {inner}
                </button>
              ) : (
                <a
                  href={whatsappUrl(tracking.shortId, `un ${s.title.toLowerCase()}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => track(s.slug, { recomendado: Boolean(s.reason) })}
                  className={cls}
                >
                  {inner}
                </a>
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-[12.5px] text-neutral-500 lg:mt-auto lg:pt-4">
        {L('¿Preferís verlos con calma?')}{' '}
        <Link
          href={marketPath(market, '/accesorios')}
          onClick={() => track('catalogo_accesorios')}
          className="font-medium text-neutral-900 underline underline-offset-2"
        >
          {L('Ver todos los accesorios')}
        </Link>
      </p>

      {/* Confirmación de accesorio */}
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
                  {confirm.item.title} ya está en tu pedido #{tracking.shortId}. Te llega todo junto.
                </p>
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
                    <Image src={confirm.item.image} alt="" fill sizes="80px" className="object-cover" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold leading-tight">{confirm.item.title}</span>
                    <span className="mt-1 block text-[13px] leading-snug text-neutral-600">{confirm.item.pitch}</span>
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between border-t border-[var(--alcohn-line)] pt-4">
                  <span className="text-[14px] text-neutral-600">Precio por transferencia</span>
                  <span className="text-xl font-semibold tabular-nums">{ars(confirm.item.priceArs)}</span>
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-neutral-600">
                  Se suma al saldo de tu pedido #{tracking.shortId} y lo abonás por transferencia junto con el resto,
                  antes del envío.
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
                    onClick={sumarAccesorio}
                    disabled={confirm.status === 'enviando'}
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
