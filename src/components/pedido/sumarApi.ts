'use client';

import type { OrderTracking } from '@/lib/orders/orderTracking';
import { isTestMode, logTestMode } from '@/lib/testMode';

export type SumarBody =
  | { tipo: 'accesorio'; slug: string; key: string }
  | { tipo: 'sello'; solicitudId: string; widthMm: number; heightMm: number; usoSlug: string; key: string }
  | { tipo: 'oferta'; offerId: string; key: string; widthMm?: number; heightMm?: number };

export type SumarResult = { tracking: OrderTracking; price: number; title: string };

/**
 * Suma un ítem al pedido (`POST /api/orders/[id]/sumar`). En modo prueba no toca la base:
 * anota lo que se habría mandado y devuelve el pedido como estaba.
 */
export async function sumarAlPedido(
  tracking: OrderTracking,
  body: SumarBody,
  preview: { title: string; price: number }
): Promise<SumarResult> {
  if (isTestMode()) {
    logTestMode('pedido', 'sumar_al_pedido', { orden: tracking.shortId, ...body });
    await new Promise((r) => setTimeout(r, 700));
    return { tracking, ...preview };
  }
  const res = await fetch(`/api/orders/${tracking.id}/sumar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    tracking?: OrderTracking;
    price?: number;
    title?: string;
  };
  if (!res.ok || !data.ok || !data.tracking) throw new Error(data.error || 'No pudimos sumarlo. Probá de nuevo.');
  return { tracking: data.tracking, price: data.price ?? preview.price, title: data.title ?? preview.title };
}
