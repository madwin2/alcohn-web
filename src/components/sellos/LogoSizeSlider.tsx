'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { STAMP_SIZE_CATEGORIES, type StampSizeCategoryKey } from '@/lib/stampSizeCategories';
import { buildLogoScaleSteps, type LogoScaleStep } from '@/lib/cotizador/logoScale';
import { categoryByContainment, type CategoryQuote } from '@/components/sellos/productBuyHooks';

export const fmtCm = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/** Estimación inmediata con las medidas del catálogo (mientras llega la del cotizador). */
function estimateLogoScaleSteps(
  aspect: number,
  quotes: Record<StampSizeCategoryKey, CategoryQuote>
): LogoScaleStep[] {
  return buildLogoScaleSteps(aspect, (ancho, alto) => categoryByContainment(quotes, { ancho, largo: alto }));
}

/**
 * Tamaños posibles del logo con su proporción, cotizados en el servidor con el mismo cotizador del
 * checkout (con una estimación local mientras tanto). Sin proporción, ninguno.
 */
export function useScaleSteps(
  aspect: number | null,
  quotes: Record<StampSizeCategoryKey, CategoryQuote>
): LogoScaleStep[] {
  const estimate = useMemo(() => (aspect ? estimateLogoScaleSteps(aspect, quotes) : []), [aspect, quotes]);
  const [server, setServer] = useState<{ aspect: number; steps: LogoScaleStep[] } | null>(null);
  useEffect(() => {
    if (!aspect) return;
    let cancelled = false;
    fetch(`/api/cotizador/escala?aspect=${aspect.toFixed(4)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { steps?: LogoScaleStep[] } | null) => {
        if (!cancelled && data?.steps && data.steps.length > 1) setServer({ aspect, steps: data.steps });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [aspect]);
  return server && server.aspect === aspect ? server.steps : estimate;
}

export function nearestStepIndex(steps: LogoScaleStep[], long: number): number {
  let best = 0;
  steps.forEach((st, i) => {
    if (Math.abs(st.long - long) < Math.abs(steps[best].long - long)) best = i;
  });
  return best;
}

/**
 * La celda "Medida" con logo: una barra fina que agranda o achica el logo con su proporción, con
 * la medida al lado y marquitas de chico / mediano / grande debajo.
 */
export function InlineSizeSlider({
  steps,
  currentLong,
  onChange,
  onCommit,
  labelClassName,
}: {
  steps: LogoScaleStep[];
  currentLong: number;
  onChange: (step: LogoScaleStep) => void;
  /** Al soltar la barra (para medir el uso). */
  onCommit?: (step: LogoScaleStep) => void;
  labelClassName: string;
}) {
  const index = nearestStepIndex(steps, currentLong);
  const current = steps[index];
  const span = Math.max(1, steps.length - 1);
  const catLabel = (key: StampSizeCategoryKey) =>
    STAMP_SIZE_CATEGORIES.find((c) => c.key === key)?.label.replace('Sello ', '') ?? key;

  // Dónde arranca cada tamaño en la barra.
  const marks = STAMP_SIZE_CATEGORIES.map((cat) => {
    const first = steps.findIndex((s) => s.category === cat.key);
    return first < 0 ? null : { key: cat.key, label: catLabel(cat.key), at: (first / span) * 100 };
  }).filter((m): m is NonNullable<typeof m> => m !== null);

  return (
    <div className="pb-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className={labelClassName}>Medida</span>
        <span className="truncate text-[14.5px] text-neutral-950" aria-live="polite">
          <strong className="font-semibold tabular-nums">
            {fmtCm(current.w)} × {fmtCm(current.h)} cm
          </strong>
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={steps.length - 1}
        step={1}
        value={index}
        onChange={(e) => onChange(steps[Number(e.target.value)])}
        onPointerUp={() => onCommit?.(current)}
        onKeyUp={() => onCommit?.(current)}
        aria-label="Medida del sello"
        aria-valuetext={`${fmtCm(current.w)} por ${fmtCm(current.h)} centímetros, ${catLabel(current.category)}`}
        className="logo-size-range mt-0.5 w-full"
        style={{ '--range-pct': `${(index / span) * 100}%` } as CSSProperties}
      />
      <div className="relative h-3.5 text-[9.5px] font-semibold uppercase leading-none tracking-[0.1em]">
        {marks.map((m) => {
          const active = m.key === current.category;
          // La última marca se alinea a la derecha para no salirse de la celda.
          const alignRight = m.at > 85;
          return (
            <span
              key={m.key}
              className={`absolute top-0 whitespace-nowrap border-l pl-1 transition-colors ${
                active ? 'border-neutral-950 text-neutral-950' : 'border-neutral-300 text-neutral-400'
              }`}
              style={alignRight ? { right: 0 } : { left: `${m.at}%` }}
            >
              {m.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
