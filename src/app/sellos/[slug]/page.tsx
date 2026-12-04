import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getStampPriceFrom, getStampUseCaseBySlug, stampUseCases } from '@/data/stampUseCases';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildProductJsonLd,
  createPageMetadata,
} from '@/lib/seo';
import StampProductPage from '@/components/sellos/StampProductPage';
import { getStampCategoryQuotes } from '@/lib/cotizador/categoryQuotesServer';

/** La tabla de precios sale del catálogo: se regenera cada hora para seguir los cambios de precio. */
export const revalidate = 3600;

type PageParams = {
  params: {
    slug: string;
  };
};

export function generateStaticParams() {
  return stampUseCases.map((useCase) => ({ slug: useCase.slug }));
}

export function generateMetadata({ params }: PageParams): Metadata {
  const useCase = getStampUseCaseBySlug(params.slug);

  if (!useCase) {
    return {
      title: 'Sellos personalizados - Alcohn',
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const canonical = `/sellos/${useCase.slug}`;
  const description = useCase.seoDescription ?? useCase.description;

  return createPageMetadata({
    title: useCase.seoTitle,
    description,
    path: canonical,
    image: useCase.heroImage,
  });
}

export default async function SelloUseCasePage({ params }: PageParams) {
  const useCase = getStampUseCaseBySlug(params.slug);

  if (!useCase) {
    notFound();
  }

  const priceFrom = getStampPriceFrom(useCase.buyMaterial);
  const canonical = `/sellos/${useCase.slug}`;

  const productJsonLd = buildProductJsonLd({
    name: `Sello de bronce para ${useCase.material}`,
    description: useCase.seoDescription ?? useCase.description,
    path: canonical,
    image: useCase.heroImage,
    category: 'Sellos de bronce personalizados',
    price: priceFrom,
    additionalProperty: [
      { name: 'Material de uso', value: useCase.material },
      { name: 'Oficio', value: useCase.oficio },
    ],
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Inicio', path: '/' },
    { name: 'Productos', path: '/productos' },
    { name: useCase.title, path: canonical },
  ]);

  const faqJsonLd = buildFaqJsonLd(useCase.faqs);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <StampProductPage useCase={useCase} sizeQuotes={await getStampCategoryQuotes()} />
    </>
  );
}
