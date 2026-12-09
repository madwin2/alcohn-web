import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import OrderTrackingView from '@/components/pedido/OrderTrackingView';
import { getOrderTracking, isOrderId } from '@/lib/orders/orderTracking';
import { requireInternationalMarket } from '@/lib/markets/params';
import { marketPath } from '@/lib/markets/paths';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Tu pedido | Alcohn',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

/** `/{market}/pedido/[id]` — la misma página del pedido, para los países de afuera. */
export default async function InternationalPedidoPage({ params }: { params: { market: string; id: string } }) {
  const market = requireInternationalMarket(params.market);
  if (!isOrderId(params.id)) notFound();
  const tracking = await getOrderTracking(params.id);
  if (!tracking) notFound();
  // El link siempre lleva al país del pedido (el del WhatsApp es /pedido/[id]).
  if (tracking.market !== market) redirect(marketPath(tracking.market, `/pedido/${tracking.id}`));

  return (
    <div>
      <OrderTrackingView tracking={tracking} variant="pagina" />
    </div>
  );
}
