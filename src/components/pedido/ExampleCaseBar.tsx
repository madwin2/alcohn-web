'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

/** Barra de los pedidos de ejemplo: qué estado es, cuándo pasa y anterior / siguiente. */
export default function ExampleCaseBar({
  cases,
  index,
  when,
}: {
  cases: { slug: string; name: string }[];
  index: number;
  when: string;
}) {
  const router = useRouter();
  const href = (i: number) => `/pedido/ejemplos/${cases[i].slug}?prueba=1`;
  const prev = index > 0 ? href(index - 1) : null;
  const next = index < cases.length - 1 ? href(index + 1) : null;
  const btn =
    'inline-flex min-h-[36px] items-center border border-white/25 px-3 text-[12px] font-semibold uppercase tracking-wider text-white hover:bg-white/10';

  return (
    <div className="border-b border-white/10 bg-[#1d1915] px-5 py-3 text-white md:px-8 xl:px-10">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/pedido/ejemplos" className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--alcohn-bronze)]">
          Ejemplo {index + 1}/{cases.length}
        </Link>
        <select
          aria-label="Elegir ejemplo"
          value={cases[index].slug}
          onChange={(e) => router.push(`/pedido/ejemplos/${e.target.value}?prueba=1`)}
          className="min-h-[36px] max-w-full flex-1 border border-white/25 bg-transparent px-2 text-[14px] font-semibold text-white sm:flex-none [&>option]:text-neutral-900"
        >
          {cases.map((c, i) => (
            <option key={c.slug} value={c.slug}>
              {i + 1}. {c.name}
            </option>
          ))}
        </select>
        <div className="ml-auto flex gap-2">
          {prev ? (
            <Link href={prev} className={btn}>
              ← Anterior
            </Link>
          ) : null}
          {next ? (
            <Link href={next} className={btn}>
              Siguiente →
            </Link>
          ) : null}
        </div>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-snug text-neutral-400">{when}</p>
    </div>
  );
}
