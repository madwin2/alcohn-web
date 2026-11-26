/**
 * Genera feeds/google-merchant-products-{cl,pe,co,mx}.tsv para Google Merchant Center.
 * Ejecutar: npm run feed:merchant:latam
 *
 * El mismo contenido se publica en https://www.alcohnsellos.com/feeds/google-merchant-products-{mercado}.tsv
 * (ver src/lib/merchantFeed.ts).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { INTERNATIONAL_MARKETS, getMarketConfig } from '../src/lib/markets/config';
import { buildMarketMerchantFeed, internationalFeedRowCount } from '../src/lib/merchantFeed';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const outDir = path.join(ROOT, 'feeds');
fs.mkdirSync(outDir, { recursive: true });

for (const market of INTERNATIONAL_MARKETS) {
  const outFile = path.join(outDir, `google-merchant-products-${market}.tsv`);
  fs.writeFileSync(outFile, buildMarketMerchantFeed(market), 'utf8');
  const currency = getMarketConfig(market).currency;
  console.log(`Feed generado: ${outFile} (${internationalFeedRowCount()} productos · ${currency})`);
}
