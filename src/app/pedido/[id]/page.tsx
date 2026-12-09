import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import OrderTrackingView from '@/components/pedido/OrderTrackingView';
import { getOrderTracking, isOrderId } from '@/lib/orders/orderTracking';
import { marketPath } from '@/lib/markets/paths';

export const dynamic = 'force-dynamic';

/** Página privada de cada cliente: nunca se indexa ni se sigue. */
export const metadata: Metadata = {
  title: 'Tu pedido | Alcohn',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

/**
 * `/pedido/[id]` — seguimiento del pedido para el cliente: estado, su sello en 3D en
 * cuanto está vectorizado (antes de entrar a la máquina), la foto real al terminarlo y la
 * opción de sumar algo mientras no salió. El link es el id de la orden (UUID al azar).
 * Un pedido internacional se manda a `/{market}/pedido/[id]` (tuteo, moneda, header del país).
 */
export default async function PedidoPage({ params }: { params: { id: string } }) {
  if (!isOrderId(params.id)) notFound();
  const tracking = await getOrderTracking(params.id);
  if (!tracking) notFound();
  if (tracking.market !== 'ar') redirect(marketPath(tracking.market, `/pedido/${tracking.id}`));

  return (
    <div>
      <OrderTrackingView tracking={tracking} variant="pagina" />
    </div>
  );
}
