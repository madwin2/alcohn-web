import { formatMeasureCm } from '@/lib/stampSizeCategories';
import type { Measure } from '@/components/sellos/productBuyHooks';

/** Dibujo a escala: la medida del sello al lado de una tarjeta (8,5 × 5,4 cm). */
export default function SizeScale({
  measure,
  className = 'h-auto w-full max-w-[260px]',
}: {
  measure: Measure;
  className?: string;
}) {
  const card = { w: 8.56, h: 5.4 };
  const w = Math.max(measure.ancho, measure.largo);
  const h = Math.min(measure.ancho, measure.largo);
  const pad = 0.6;
  const totalW = card.w + pad + w;
  const totalH = Math.max(card.h, h);
  const unit = 100 / totalW;
  return (
    <svg
      viewBox={`0 0 100 ${totalH * unit + 8}`}
      className={className}
      role="img"
      aria-label={`Sello de hasta ${formatMeasureCm(w, h)} al lado de una tarjeta de crédito`}
    >
      <rect
        x={0.5}
        y={(totalH - card.h) * unit + 0.5}
        width={card.w * unit - 1}
        height={card.h * unit - 1}
        rx={2}
        fill="none"
        stroke="#a3a3a3"
        strokeDasharray="2 1.5"
        strokeWidth={0.6}
      />
      <text x={(card.w * unit) / 2} y={totalH * unit + 6} textAnchor="middle" fontSize={4} fill="#737373">
        tarjeta
      </text>
      <rect
        x={(card.w + pad) * unit}
        y={(totalH - h) * unit}
        width={w * unit}
        height={h * unit}
        fill="#b8844f"
        fillOpacity={0.25}
        stroke="#8a5f33"
        strokeWidth={0.8}
      />
      <text
        x={(card.w + pad + w / 2) * unit}
        y={totalH * unit + 6}
        textAnchor="middle"
        fontSize={4}
        fill="#404040"
      >
        {formatMeasureCm(w, h)}
      </text>
    </svg>
  );
}
