/**
 * Galería de marcas de la home ("En nosotros confían…").
 *
 * - `logo`: versión recortada (sin margen transparente) en /images/brands/galeria/, así todos los
 *   logos se pueden igualar por área óptica. `ar` es su proporción ancho / alto.
 * - `use`: para qué se usó el sello (aparece al pasar el cursor).
 * - `photo`: foto del uso, en /images/brands/usos/<slug>.webp (horizontal o cuadrada; se recorta
 *   para llenar la celda). Sin foto, al pasar el cursor el logo solo se enciende.
 */
export interface GalleryBrand {
  slug: string;
  name: string;
  logo: string;
  ar: number;
  use?: string;
  photo?: string;
}

const b = (slug: string, name: string, ar: number, extra: Partial<GalleryBrand> = {}): GalleryBrand => ({
  slug,
  name,
  logo: `/images/brands/galeria/${slug}.webp`,
  ar,
  ...extra,
});

export const galleryBrands: Record<string, GalleryBrand> = {
  cheval: b('cheval', 'Cheval des Andes', 4.186),
  dash: b('dash', 'Dash', 0.86),
  kevingstone: b('kevingstone', 'Kevingston', 10.11),
  lee: b('lee', 'Lee', 1.879),
  terrazas: b('terrazas-andes', 'Terrazas de los Andes', 3.078),
  msp: b('msp', 'Man Sin Plast', 0.974),
  tucci: b('tucci', 'Tucci', 5, { use: 'Badanas' }),
  brooksfield: b('brooksfield', 'Brooksfield', 2.633),
  estancias: b('estancias', 'Estancias', 11.095),
  unraf: b('unraf', 'UNRaf', 0.802),
  ribera: b('ribera', 'Ribera del Cuarzo', 1.615),
  cardon: b('cardon', 'Cardón', 7.573),
  jc: b('jc', 'John L. Cook', 2.228),
  pucheta: b('pucheta', 'Pucheta-Paz', 11.829),
  vit: b('vit', 'Vitamina', 9.183),
  en: b('en', 'EN Jeans', 1.182),
  kosiuko: b('kosiuko', 'Kosiuko', 7.038),
  mistral: b('mistral', 'Mistral', 4.007),
  patoPampa: b('pato-pampa', 'Pato Pampa', 7.202),
  flavia: b('flavia-palmiero', 'Flavia Palmiero', 3.308),
  superflag: b('superflag', 'Superflag', 4.8),
  leutthe: b('leutthe', 'Le Utthe', 7.595),
  ossira: b('ossira', 'Ossira', 7.643),
  narrow: b('narrow', 'Narrow', 10.256),
  bowen: b('bowen', 'Bowen', 5.874),
  dignos: b('dignos', 'Dignos', 2.268),
  goa: b('goa', 'GOA', 2.96),
};

/**
 * Orden de las celdas (8 × 4 en desktop, el centro 4 × 2 es del título: quedan 24 lugares).
 * Alterna logos anchos y compactos para que el ritmo sea parejo. Las marcas que pasan de 24 se
 * turnan con las primeras: la marca 25 comparte celda con la 1, la 26 con la 2, etc. (en celular,
 * con 12 lugares, la celda k rota entre las marcas k, k+12, k+24…).
 */
export const galleryOrder: string[] = [
  // fila 1
  'cheval', 'dash', 'kevingstone', 'lee', 'terrazas', 'msp', 'tucci', 'brooksfield',
  // fila 2 (columnas 1–2 y 7–8)
  'estancias', 'unraf', 'ribera', 'cardon',
  // fila 3 (columnas 1–2 y 7–8)
  'jc', 'pucheta', 'vit', 'en',
  // fila 4
  'narrow', 'mistral', 'leutthe', 'flavia', 'superflag', 'patoPampa', 'ossira', 'kosiuko',
  // se turnan con cheval, dash y kevingstone
  'bowen', 'dignos', 'goa',
];

/** En celular y tablet: cada marca una sola vez. */
export const galleryUnique: string[] = Array.from(new Set(galleryOrder));
