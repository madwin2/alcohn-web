/**
 * Genera feeds/google-merchant-products.tsv para Google Merchant Center.
 * Ejecutar: npm run feed:merchant
 *
 * El mismo contenido se publica en https://www.alcohnsellos.com/feeds/google-merchant-products.tsv
 * (ver src/lib/merchantFeed.ts).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { argentinaFeedRowCount, buildArgentinaMerchantFeed } from '../src/lib/merchantFeed';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const outDir = path.join(ROOT, 'feeds');
const outFile = path.join(outDir, 'google-merchant-products.tsv');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, buildArgentinaMerchantFeed(), 'utf8');

console.log(`Feed generado: ${outFile}`);
console.log(`${argentinaFeedRowCount()} productos`);
