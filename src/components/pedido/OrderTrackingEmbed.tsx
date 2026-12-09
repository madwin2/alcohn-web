'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { OrderTracking } from '@/lib/orders/orderTracking';
import { isTestMode } from '@/lib/testMode';
import OrderTrackingView from './OrderTrackingView';

/**
 * La confirmación de compra es la página del pedido: apenas se puede leer el pedido se
 * muestra completa (con los avisos de la confirmación en `heroExtra`). Mientras tanto, o
 * si no se puede leer (modo prueba, error), se muestra `fallback`: la confirmación simple.
 * `refreshKey` cambia cuando se confirma el pago, para volver a leer el estado.
 */
export default function OrderTrackingEmbed({
  orderId,
  refreshKey,
  heroExtra,
  fallback,
}: {
  orderId: string | null;
  refreshKey?: string;
  heroExtra?: ReactNode;
  fallback: ReactNode;
}) {
  const [tracking, setTracking] = useState<OrderTracking | null>(null);

  useEffect(() => {
    if (!orderId || isTestMode()) return;
    let cancelled = false;
    fetch(`/api/orders/${orderId}/seguimiento`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<OrderTracking>) : null))
      .then((data) => {
        if (!cancelled && data) setTracking(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [orderId, refreshKey]);

  if (!tracking) return <>{fallback}</>;
  return <OrderTrackingView tracking={tracking} variant="confirmacion" heroExtra={heroExtra} />;
}
