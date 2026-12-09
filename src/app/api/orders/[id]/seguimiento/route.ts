/**
 * GET /api/orders/[id]/seguimiento
 *
 * Estado del pedido para el cliente (lo usa la confirmación de compra, que es una página
 * de cliente). Mismo contenido que `/pedido/[id]`: ver `lib/orders/orderTracking.ts`.
 */

import { NextResponse } from 'next/server';
import { getOrderTracking, isOrderId } from '@/lib/orders/orderTracking';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  if (!isOrderId(params.id)) {
    return NextResponse.json({ error: 'Pedido inválido' }, { status: 400, headers: HEADERS });
  }
  const tracking = await getOrderTracking(params.id);
  if (!tracking) {
    return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404, headers: HEADERS });
  }
  return NextResponse.json(tracking, { headers: HEADERS });
}
