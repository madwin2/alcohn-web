import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import OrderTrackingView from '@/components/pedido/OrderTrackingView';
import ExampleCaseBar from '@/components/pedido/ExampleCaseBar';
import { buildExampleCases } from '@/lib/orders/orderExamples';
import { getCotizadorCatalog } from '@/lib/cotizador/catalogCache';
import { cotizarRectangularMm } from '@/lib/cotizador/quote';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pedido de ejemplo | Alcohn',
  robots: { index: false, follow: false, nocache: true },
};

/** `/pedido/ejemplos/[caso]` — un pedido de ejemplo, tal como lo vería el cliente. */
export default async function PedidoEjemploPage({ params }: { params: { caso: string } }) {
  const catalog = await getCotizadorCatalog().catch(() => null);
  const cases = buildExampleCases(
    catalog ? (w, h) => cotizarRectangularMm(catalog, w, h)?.precio_transferencia_ars ?? null : null
  );
  const idx = cases.findIndex((c) => c.slug === params.caso);
  if (idx < 0) notFound();
  const c = cases[idx];
  const nav = cases.map((x) => ({ slug: x.slug, name: x.name }));

  return (
    <div>
      <ExampleCaseBar cases={nav} index={idx} when={c.when} />
      <OrderTrackingView
        key={c.slug}
        tracking={c.tracking}
        variant={c.variant}
        heroExtra={c.heroExtra ? <p className="text-[14px] text-neutral-700">{c.heroExtra}</p> : undefined}
      />
    </div>
  );
}
