import {
  ABECEDARIO_FONTS,
  ABECEDARIO_PROFUNDIDAD_MM,
  ABECEDARIO_SOPORTE_UTIL_MM,
  ABECEDARIO_TAMANOS_MM,
} from '@/lib/abecedarioConfigurator';

const ABECEDARIO_SPECS = [
  { label: 'Material', value: 'Bronce de alta calidad' },
  { label: 'Proceso', value: 'CNC alta precisión' },
  { label: 'Profundidad', value: `${ABECEDARIO_PROFUNDIDAD_MM} mm de grabado` },
  {
    label: 'Alto de letra',
    value: `${ABECEDARIO_TAMANOS_MM[0]} a ${ABECEDARIO_TAMANOS_MM[ABECEDARIO_TAMANOS_MM.length - 1]} mm`,
  },
  { label: 'Tipografías', value: `${ABECEDARIO_FONTS.length} a elección` },
  { label: 'Soporte', value: `${ABECEDARIO_SOPORTE_UTIL_MM / 10} cm útiles` },
  { label: 'Uso', value: 'Cuero, madera, cerámica y packaging' },
  { label: 'Producción', value: '10-14 días hábiles' },
] as const;

interface AbecedarioSpecificationsCardProps {
  className?: string;
}

export default function AbecedarioSpecificationsCard({ className = '' }: AbecedarioSpecificationsCardProps) {
  return (
    <dl className={`divide-y divide-[var(--alcohn-line)] border-y border-[var(--alcohn-line)] ${className}`}>
      {ABECEDARIO_SPECS.map((spec) => (
        <div key={spec.label} className="flex items-baseline justify-between gap-3 py-1.5 md:gap-4 md:py-2">
          <dt className="craft-label text-[10px]">{spec.label}</dt>
          <dd className="text-right text-xs leading-relaxed text-neutral-800">{spec.value}</dd>
        </div>
      ))}
    </dl>
  );
}
