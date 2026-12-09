/**
 * Qué ofrecerle a un pedido en "Sumá algo más": según el uso, el material y la medida de
 * su sello, con la misma regla del generador (`getWizardAddonSuggestion`):
 *  - madera, pan, fruta, colmenas → calentador eléctrico (se marca con el sello caliente)
 *  - cuero hasta 3×3 cm → mango de golpe (alternativa: base para remachadora)
 *  - cuero más grande → base para remachadora
 * Lo recomendado va primero con el motivo; después el resto de los accesorios.
 * Si el pedido ya tiene un accesorio (calentador, mango o base), no se ofrece otro.
 */

import { accessories, getAccessoryTransferPrice } from '@/data/accessories';
import { getWizardAddonSuggestion, resolveWizardAddon } from '@/lib/wizardAddons';

export type OrderUseProfile = {
  /** `para-cuero`, `para-madera`, `para-pan`… si se sabe. */
  usoSlug: string | null;
  /** cuero, madera, alimentos… si se sabe. */
  material: string | null;
  /** Medida del sello principal (mm), si se sabe. */
  stampMm: { width: number; height: number } | null;
};

export type OrderSuggestion = {
  slug: string;
  title: string;
  image: string;
  /** Precio por transferencia (ARS): se suma al saldo del pedido. */
  priceArs: number;
  /** Para qué le sirve, en una línea. */
  pitch: string;
  /** "Para tu sello de cuero de 4 × 3,7 cm" si es la recomendada. */
  reason: string | null;
};

const KIND_BY_CODE: Record<string, string> = {
  soldador: 'SOLDADOR',
  mango_golpe: 'MANGO_GOLPE',
  base_remachadora: 'BASE_REMACHADORA',
};

const USO_LABEL: Record<string, string> = {
  'para-cuero': 'cuero',
  'para-madera': 'madera',
  'para-pan': 'pan',
  'para-fruta': 'fruta',
  'para-colmenas': 'colmenas',
  'para-jabon': 'jabón',
  'para-packaging': 'packaging',
  'para-ceramica': 'cerámica',
  'para-lacre': 'lacre',
  'para-hielo': 'hielo',
  'para-chocolate': 'chocolate',
};

const CUERO = new Set(['mango-de-golpe', 'base-aluminio-remachadora']);
const CALIENTE = new Set(['calentador-electrico']);
const USOS_CALIENTE = new Set(['para-madera', 'para-pan', 'para-fruta', 'para-colmenas']);

/** Accesorios que tienen sentido para el uso; null si no se sabe el uso (se muestran todos). */
function relevantSlugs(profile: OrderUseProfile): Set<string> | null {
  if (profile.usoSlug === 'para-cuero' || (!profile.usoSlug && profile.material === 'cuero')) return CUERO;
  if ((profile.usoSlug && USOS_CALIENTE.has(profile.usoSlug)) || (!profile.usoSlug && (profile.material === 'madera' || profile.material === 'alimentos'))) {
    return CALIENTE;
  }
  return null;
}

function cm(mm: number): string {
  return (mm / 10).toLocaleString('es-AR', { maximumFractionDigits: 1 });
}

export function buildOrderSuggestions(profile: OrderUseProfile, ownedKinds: string[]): OrderSuggestion[] {
  const owned = new Set(ownedKinds);
  if (Object.values(KIND_BY_CODE).some((k) => owned.has(k))) return [];
  const usoMaterial = profile.usoSlug ? USO_LABEL[profile.usoSlug] ?? null : null;
  const materialWord = usoMaterial ?? (profile.material === 'cuero' || profile.material === 'madera' ? profile.material : null);
  const suggestion = getWizardAddonSuggestion(profile.material ?? undefined, profile.stampMm, profile.usoSlug);
  const ranked = [suggestion?.primary, suggestion?.alternative].filter((s): s is string => Boolean(s));

  const sizeWord = profile.stampMm ? ` de ${cm(profile.stampMm.width)} × ${cm(profile.stampMm.height)} cm` : '';
  const reasonFor = (slug: string): string | null => {
    if (slug !== suggestion?.primary) return null;
    if (materialWord) return `Recomendado para tu sello de ${materialWord}${sizeWord}`;
    return 'Recomendado para tu sello';
  };

  // Con el uso conocido, solo lo que sirve para ese uso (un mango de golpe no sirve para pan).
  const relevant = relevantSlugs(profile);
  const ordered = [
    ...ranked.map((slug) => accessories.find((a) => a.slug === slug)).filter(Boolean),
    ...accessories.filter((a) => !ranked.includes(a.slug)),
  ] as typeof accessories;

  return ordered
    .filter((a) => !relevant || relevant.has(a.slug))
    .flatMap((a) => {
      const addon = resolveWizardAddon(a.slug, profile.usoSlug);
      const priceArs = addon?.transferPrice ?? getAccessoryTransferPrice(a);
      if (!(priceArs > 0)) return [];
      return [
        {
          slug: a.slug,
          title: a.title,
          image: a.image,
          priceArs,
          pitch: addon?.pitch ?? a.description,
          reason: reasonFor(a.slug),
        },
      ];
    });
}
