/**
 * Hoja de prueba de "medida en un objeto": cada producto con varias medidas de sello.
 *
 * Uso: npx tsx scripts/mockup-productos.ts <logo.png> [carpetaSalida] [medidas "30x10,60x20,..."]
 */
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { prepareLogoForStamp } from '../src/lib/logoStampPrepare';
import { renderProductMockup } from '../src/lib/mockupScenes/productRender';
import { MOCKUP_PRODUCTS } from '../src/lib/mockupScenes/products';

async function main() {
  const logoPath = process.argv[2];
  if (!logoPath) throw new Error('Falta el logo');
  const outDir = process.argv[3] || path.join(process.env.TEMP || '.', 'mockup-productos');
  const sizes = (process.argv[4] || "30x10,50x20,80x20,120x30").split(",").map((s) => {
    const [w, h] = s.split('x').map(Number);
    return { widthMm: w, heightMm: h };
  });
  fs.mkdirSync(outDir, { recursive: true });
  const prepared = await prepareLogoForStamp(fs.readFileSync(logoPath));
  const ids = Object.keys(MOCKUP_PRODUCTS);
  const tw = 480;
  const th = 320;
  const thumbs: sharp.OverlayOptions[] = [];
  for (let r = 0; r < ids.length; r++) {
    for (let c = 0; c < sizes.length; c++) {
      const t0 = Date.now();
      const res = await renderProductMockup(prepared, ids[r], sizes[c]);
      const name = `${ids[r]}__${sizes[c].widthMm}x${sizes[c].heightMm}.jpg`;
      fs.writeFileSync(path.join(outDir, name), res.buffer);
      console.log(`${name}  ${Date.now() - t0}ms  ${res.fits ? res.spotLabel : 'NO ENTRA'}  logo ${res.logoMm.width.toFixed(0)}×${res.logoMm.height.toFixed(0)} mm  ${Math.round(res.buffer.length / 1024)}KB`);
      thumbs.push({ input: await sharp(res.buffer).resize(tw, th, { fit: 'cover' }).jpeg().toBuffer(), left: c * tw, top: r * th });
    }
  }
  const sheet = path.join(outDir, '_hoja.jpg');
  await sharp({ create: { width: tw * sizes.length, height: th * ids.length, channels: 3, background: '#222' } })
    .composite(thumbs)
    .jpeg({ quality: 85 })
    .toFile(sheet);
  console.log('Hoja:', sheet);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
