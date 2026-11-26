import { buildMerchantFeedByFileName } from '@/lib/merchantFeed';

/**
 * Feeds públicos para Google Merchant Center (fuente programada, descarga diaria):
 * /feeds/google-merchant-products.tsv y /feeds/google-merchant-products-{cl,pe,co,mx}.tsv
 */
export const dynamic = 'force-static';
export const revalidate = 3600;

export function generateStaticParams() {
  return ['', '-cl', '-pe', '-co', '-mx'].map((suffix) => ({
    file: `google-merchant-products${suffix}.tsv`,
  }));
}

export function GET(_request: Request, { params }: { params: { file: string } }) {
  const body = buildMerchantFeedByFileName(params.file);
  if (!body) {
    return new Response('Not found', { status: 404 });
  }
  return new Response(body, {
    headers: {
      'Content-Type': 'text/tab-separated-values; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
