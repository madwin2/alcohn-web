import type { Metadata } from 'next';
import Link from 'next/link';
import { buildExampleCases } from '@/lib/orders/orderExamples';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pedidos de ejemplo | Alcohn',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * `/pedido/ejemplos` — modo prueba de la página del pedido: un pedido inventado en cada
 * estado, desde la confirmación de compra hasta que ya debería haber llegado.
 * Se abren con `?prueba=1`: "Sumar" se simula y no sale ningún evento.
 */
export default function PedidoEjemplosPage() {
  const cases = buildExampleCases();
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-8">
      <p className="text-[11.5px] font-medium uppercase tracking-[0.18em] text-[var(--alcohn-bronze-dark)]">Modo prueba</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Página del pedido: todos los estados</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-neutral-600">
        Pedidos inventados que pasan por el mismo código que los reales. Sumar algo se simula (no toca la base) y no
        se manda ningún evento. Solo la fecha de máquina es de ejemplo.
      </p>
      <ol className="mt-8 divide-y divide-neutral-200 border-y border-neutral-200">
        {cases.map((c, i) => (
          <li key={c.slug}>
            <Link
              href={`/pedido/ejemplos/${c.slug}?prueba=1`}
              className="flex items-start gap-4 py-4 hover:bg-neutral-50"
            >
              <span className="w-7 shrink-0 pt-0.5 text-right font-mono text-[13px] text-neutral-400">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15.5px] font-semibold">
                  {c.name}
                  {c.variant === 'confirmacion' && (
                    <span className="ml-2 align-middle text-[10.5px] font-semibold uppercase tracking-wider text-[var(--alcohn-bronze-dark)]">
                      confirmación de compra
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-[13.5px] leading-snug text-neutral-600">{c.when}</span>
              </span>
              <span aria-hidden className="pt-0.5 text-neutral-400">→</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
