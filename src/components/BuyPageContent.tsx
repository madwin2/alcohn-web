import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import BuyWizard from '@/components/BuyWizard';
import { useMarket } from '@/contexts/MarketContext';
import { localizeTree } from '@/lib/markets/localizeTree';
import {
  getWizardOptionBySlug,
  type WizardMaterial,
} from '@/data/stampUseCases';

const WIZARD_MATERIALS: WizardMaterial[] = [
  'cuero',
  'madera',
  'ambos',
  'ceramica',
  'alimentos',
  'otros',
];

function getWizardMaterial(value: string | null): WizardMaterial | undefined {
  if (!value) return undefined;
  return WIZARD_MATERIALS.includes(value as WizardMaterial)
    ? (value as WizardMaterial)
    : undefined;
}

function BuyPageContentView() {
  const searchParams = useSearchParams();
  const productSlug = searchParams.get('product');
  const usoSlug = searchParams.get('uso');
  const fromUso = usoSlug ? getWizardOptionBySlug(usoSlug) : undefined;
  const initialMaterial =
    fromUso?.buyMaterial ?? getWizardMaterial(searchParams.get('material'));
  const initialUsoSlug = fromUso?.slug ?? (usoSlug || undefined);

  return (
    <div className="buy-page h-[100svh] overflow-hidden bg-[#f7f7f5] py-0 md:h-auto md:min-h-screen md:pb-16">
      <div className="mx-auto flex h-full min-h-0 w-full flex-col px-0 md:px-[clamp(1.25rem,2.5vw,3rem)]">
        {/* El título de la página queda para lectores de pantalla y buscadores; a la vista,
            cada paso tiene el suyo (misma composición que la ficha de producto). */}
        <h1 className="sr-only">Diseñá tu sello, mirá la muestra y pagá online</h1>

        <div className="min-h-0 flex-1">
          <BuyWizard
            initialProduct={productSlug || undefined}
            initialMaterial={initialMaterial}
            initialUsoSlug={initialUsoSlug}
          />
        </div>
      </div>
    </div>
  );
}

function BuyPageContent() {
  const { market } = useMarket();
  return localizeTree(BuyPageContentView(), market);
}

export default function BuyPageContentWithSuspense() {
  return (
    <Suspense
      fallback={
        <div className="atelier-page flex min-h-screen items-center justify-center">
          <div className="text-center">
            <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-gray-900" />
            <p className="text-gray-600">Cargando...</p>
          </div>
        </div>
      }
    >
      <BuyPageContent />
    </Suspense>
  );
}
