/**
 * Genera una muestra de cada material (madera, cuero y las escenas) con un logo.
 *
 * Uso: npx tsx scripts/mockup-muestras.ts <logo.png> [carpetaSalida] [material,material]
 */
import fs from 'fs';
import path from 'path';
import { generateRealisticMockup } from '../src/lib/mockupGenerator';

const MATERIALES = ['madera', 'cuero', 'lacre', 'ceramica', 'pan', 'fruta', 'hielo', 'jabon', 'chocolate', 'cuerina', 'carton-kraft', 'carton-gris'];

async function main() {
  const logoPath = process.argv[2];
  if (!logoPath) throw new Error('Falta el logo');
  const outDir = process.argv[3] || path.join(process.env.TEMP || '.', 'mockup-muestras');
  const mats = process.argv[4] ? process.argv[4].split(',') : MATERIALES;
  fs.mkdirSync(outDir, { recursive: true });
  const b64 = fs.readFileSync(logoPath).toString('base64');
  for (const m of mats) {
    const t0 = Date.now();
    const res = await generateRealisticMockup(b64, m);
    const file = path.join(outDir, `${m}.jpg`);
    fs.writeFileSync(file, res.buffer);
    console.log(`${m}  ${Date.now() - t0}ms  ${res.method}  ${file}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
