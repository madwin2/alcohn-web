/**
 * Cierre de la historia del proceso: el mismo sello sobre distintos materiales.
 * El primero es la foto real del cuero marcado (la que presiona el sello 3D). Los demás son mockups
 * recortados (fondo transparente) centrados en un lienzo de la proporción del cuero (1200 × 785)
 * con 6 % de margen. Solo hielo sigue siendo una muestra provisoria del generador (foto a sangre).
 * `note`: cómo se usa, en una o dos oraciones simples.
 * `buy`: la ficha de producto de ese material (/sellos/para-…) y cómo se nombra en el botón.
 * `fit`: qué parte del ancho del lienzo ocupa lo que se ve (medido sobre la transparencia): la tira
 *   separa los materiales por su ancho real, no por el del lienzo (el lacre o el pan son angostos).
 */
export type ProcessMaterial = {
  id: string;
  name: string;
  technique: string;
  note: string;
  buy: { slug: string; label: string };
  fit: number;
  src: string;
};

/** Fichas de producto por material. */
const BUY = {
  cuero: { slug: 'para-cuero', label: 'cuero' },
  madera: { slug: 'para-madera', label: 'madera' },
  packaging: { slug: 'para-packaging', label: 'packaging' },
  ceramica: { slug: 'para-ceramica', label: 'cerámica' },
  jabon: { slug: 'para-jabon', label: 'jabón' },
  lacre: { slug: 'para-lacre', label: 'lacre' },
  pan: { slug: 'para-pan', label: 'pan' },
  hielo: { slug: 'para-hielo', label: 'hielo' },
};

/** Ancho visible de cada foto (fracción del lienzo), medido con sharp sobre el canal alfa. */
const FIT: Record<string, number> = {
  'cuero-frio': 1,
  'cuero-fuego': 0.921,
  madera: 0.935,
  'papel-debossing': 0.915,
  'papel-embossing': 0.928,
  cuerina: 0.901,
  carton: 0.938,
  ceramica: 0.603,
  jabon: 0.937,
  lacre: 0.581,
  pan: 0.589,
  hielo: 1,
};

const M = (
  id: string,
  name: string,
  technique: string,
  note: string,
  buy: { slug: string; label: string },
  src = `/images/proceso/materiales/${id}.webp`
) => ({ id, name, technique, note, buy, fit: FIT[id] ?? 1, src });

export const PROCESS_MATERIALS: ProcessMaterial[] = [
  M('cuero-frio', 'Cuero', 'A presión en frío', 'Humedecé apenas el cuero y presioná el sello con una prensa. La marca queda hundida, del color del cuero.', BUY.cuero, '/images/proceso/cuero-marcado.webp'),
  M('cuero-fuego', 'Cuero', 'Con calor', 'Calentá el sello y apoyalo unos segundos sobre el cuero. La marca queda tostada y más oscura.', BUY.cuero),
  M('madera', 'Madera', 'A fuego', 'Calentá el sello y apoyalo firme sobre la madera. Queda pirograbada para siempre.', BUY.madera),
  M('papel-debossing', 'Papel', 'Debossing', 'Presioná el sello sobre papel grueso o cartulina: la marca queda hundida y limpia, sin tinta.', BUY.packaging),
  M('papel-embossing', 'Papel', 'Embossing', 'Con el sello y su contraparte, la marca sale en relieve sobre el papel. Para tarjetas, etiquetas y papelería.', BUY.packaging),
  M('cuerina', 'Cuerina y PU', 'Con calor', 'Con el sello tibio y presión pareja, la superficie se funde apenas y la marca queda en bajorrelieve.', BUY.cuero),
  M('carton', 'Cartón y packaging', 'A fuego', 'Calentá el sello y apoyalo sobre cajas, bolsas o etiquetas kraft. La marca queda tostada.', BUY.packaging),
  M('ceramica', 'Cerámica', 'En crudo', 'Presioná el sello sobre la arcilla en crudo, antes de hornear. La marca sale del horno con la pieza.', BUY.ceramica),
  M('jabon', 'Jabón artesanal', 'A presión', 'Presioná el sello sobre el jabón firme, recién desmoldado. No necesita calor.', BUY.jabon),
  M('lacre', 'Lacre', 'Sobre lacre caliente', 'Derretí el lacre, esperá unos segundos y apoyá el sello. Ideal para sobres, invitaciones y botellas.', BUY.lacre),
  M('pan', 'Pan y alimentos', 'A fuego', 'Calentá el sello y apoyalo unos segundos sobre panes, carnes o masas.', BUY.pan),
  M('hielo', 'Hielo', 'Por fusión', 'Apoyá el sello sobre el cubo: el bronce lo derrite y la marca queda en el trago.', BUY.hielo),
];
