import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getOrderTracking, isOrderId, type TrackingItem } from '@/lib/orders/orderTracking';
import { EXAMPLE_VECTOR, isExampleOrderId } from '@/lib/orders/orderExamples';
import { brandFromDesignName } from '@/lib/orders/reelBrand';
import ReelRenderStage from './ReelRenderStage';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Video del sello',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

/**
 * `/render/video-pedido/[id]?v=whatsapp|compartir` — escena del video 9:16 del sello de un
 * pedido, para que el generador (Chrome sin pantalla) la grabe cuadro por cuadro con
 * `window.__reel.setFrame(n)`. Muestra lo mismo que ya ve el cliente en /pedido/[id]
 * (su vector), así que no expone nada nuevo. Opcionales: `sello` (id del sello; si no, el
 * primero vectorizado) y `marca` (nombre para el título de la versión de WhatsApp).
 * Con un id de pedido de ejemplo usa el vector de ejemplo de la web (para probar).
 */
export default async function RenderVideoPedido({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { v?: string; sello?: string; marca?: string };
}) {
  if (!isOrderId(params.id)) notFound();
  const variant = searchParams.v === 'compartir' ? 'compartir' : 'whatsapp';

  let item: Pick<TrackingItem, 'title' | 'vectorUrl' | 'designLongSideMm' | 'mockupMaterial'> | null = null;
  if (isExampleOrderId(params.id)) {
    item = { title: 'Ossira', vectorUrl: EXAMPLE_VECTOR, designLongSideMm: 50, mockupMaterial: 'cuero' };
  } else {
    const tracking = await getOrderTracking(params.id);
    if (!tracking) notFound();
    const withVector = tracking.items.filter((i) => i.kind === 'SELLO' && i.vectorUrl);
    item = withVector.find((i) => i.id === searchParams.sello) ?? withVector[0] ?? null;
  }
  if (!item?.vectorUrl) notFound();

  const brand = searchParams.marca !== undefined ? searchParams.marca.trim() || null : brandFromDesignName(item.title);
  const form = item.mockupMaterial === 'pan' ? 'contorno' : item.mockupMaterial === 'lacre' ? 'lacre' : 'placa';

  return (
    <ReelRenderStage
      variant={variant}
      svgUrl={item.vectorUrl}
      longSideMm={item.designLongSideMm}
      form={form}
      brand={brand}
    />
  );
}
