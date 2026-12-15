import type { MarketCode } from '@/lib/markets/types';
import { marketBuyPath } from '@/lib/markets/paths';

export type WizardMaterial = 'cuero' | 'madera' | 'ambos' | 'ceramica' | 'alimentos' | 'otros';

export interface StampUseCase {
  slug: string;
  oficio: string;
  material: string;
  title: string;
  seoTitle: string;
  seoDescription?: string;
  description: string;
  intro: string;
  buyMaterial: WizardMaterial;
  heroImage: string;
  heroAlt: string;
  productImage: string;
  productAlt: string;
  searchIntent: string;
  applications: string[];
  recommendedSizes: Array<{
    label: string;
    size: string;
    copy: string;
  }>;
  gallery: Array<{
    src: string;
    alt: string;
    caption?: string;
  }>;
  proofPoints: string[];
  faqs: Array<{
    question: string;
    answer: string;
  }>;
  /**
   * Landing de un uso que se fabrica igual que otro (ej. chocolate = lacre, colmenas = madera).
   * El botón de compra lleva al generador con ese uso, así el taller lo fabrica como corresponde.
   */
  buyUsoSlug?: string;
  /** Guía de uso a mostrar si no tiene una propia (ej. colmenas usa la de madera). */
  usageGuideSlug?: string;
  /** false: landing solo para búsquedas; no aparece en la grilla de materiales ni en el generador. */
  listed?: boolean;
  /** Ficha de producto: qué es el sello y cómo se usa en este material (2-3 líneas). */
  productSummary?: string;
}

const STAMP_PRICE_FROM_ARS: Record<WizardMaterial, number> = {
  cuero: 76000,
  madera: 76000,
  ambos: 76000,
  ceramica: 76000,
  alimentos: 76000,
  otros: 76000,
};

/**
 * Material para usar dentro de una frase ("Sello de bronce para cuero y PU"): solo baja la
 * inicial, así las siglas (PU) quedan en mayúscula.
 */
export function materialInSentence(material: string): string {
  return material.charAt(0).toLowerCase() + material.slice(1);
}

export function getStampPriceFrom(material: WizardMaterial): number {
  return STAMP_PRICE_FROM_ARS[material];
}

export const stampUseCases: StampUseCase[] = [
  {
    slug: 'para-madera',
    oficio: 'Carpintería',
    material: 'Madera',
    title: 'Sellos para madera personalizados',
    seoTitle: 'Sello para quemar madera con tu logo | Bronce a fuego | Alcohn',
    seoDescription:
      'Sello de bronce para quemar madera con tu logo: se calienta a fuego y marca tablas, cajas y muebles. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Envío a todo el país.',
    description:
      'Marcá tablas, cajas, muebles y piezas de carpintería con un sello de bronce personalizado.',
    intro:
      'Un gran aporte de valor para tus trabajos: aumenta la percepción de tu marca. Recomendamos diseños limpios y claros, para que la marca se vea y se lea bien.',
    buyMaterial: 'madera',
    heroImage: '/images/carousel/madera.webp',
    heroAlt: 'Marca Alcohn aplicada sobre madera',
    productImage: '/images/clientes/cliente-elpicahueso-02.webp',
    productAlt: 'Producto de madera marcado con sello personalizado',
    searchIntent: 'Sello de Bronce',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo. Se calienta a fuego directo y quema en la madera una marca oscura, nítida e imborrable. Para tablas, cajas, muebles y piezas de carpintería.',
    applications: ['Tablas de asado', 'Cajas de madera', 'Mangos de cuchillo', 'Muebles', 'Objetos torneados'],
    recommendedSizes: [
      { label: 'Piezas chicas', size: '25x25mm a 35x35mm', copy: 'Para mangos, etiquetas pequeñas y objetos con poca superficie plana.' },
      { label: 'Producto visible', size: '40x40mm a 60x60mm', copy: 'La medida más versátil para tablas, cajas y piezas de autor.' },
      { label: 'Marca protagonista', size: '70x70mm o más', copy: 'Para marcas grandes, tapas, packaging rígido o señalética de taller.' },
    ],
    gallery: [
      { src: '/images/madera/sello-madera-aplicado-01.webp', alt: 'Sello aplicado sobre madera' },
      { src: '/images/madera/sello-madera-carpinteria-02.webp', alt: 'Marca en pieza de carpintería' },
      { src: '/images/madera/sello-madera-detalle-03.webp', alt: 'Detalle de sello en madera' },
      { src: '/images/madera/sello-madera-trabajo-04.webp', alt: 'Trabajo real sobre madera' },
    ],
    proofPoints: ['Marca repetible en series chicas', 'Marca a fuego imborrable', 'Ayuda a vender piezas como producto de marca'],
    faqs: [
      {
        question: '¿Cómo se quema la madera con el sello?',
        answer:
          'Se calienta el sello a fuego directo, entre 5 y 15 minutos según su tamaño y la dureza de la madera, y se apoya de 1 a 2 segundos sobre la superficie. Queda una marca oscura e imborrable.',
      },
      {
        question: '¿Sirve para maderas duras?',
        answer:
          'Sí, funciona. Solo precisa más tiempo de calentado (entre 10 y 15 minutos, aprox.). Lo ideal es un diseño sencillo, con trazos de buen grosor.',
      },
      {
        question: '¿Viene eléctrico?',
        answer:
          'El sello viene por defecto con un mango a rosca. También vendemos calentadores eléctricos, una alternativa muy práctica al calentado por fuego directo.',
      },
      {
        question: '¿Cómo se coloca el sello en la hornalla?',
        answer: 'El sello va apoyado sobre la llama, a fuego medio o alto.',
      },
      {
        question: '¿Funciona en melamina?',
        answer:
          'En melamina no funciona, porque el calor derrite la capa externa de la superficie.',
      },
    ],
  },
  {
    slug: 'para-cuero',
    oficio: 'Marroquinería',
    material: 'Cuero y PU',
    title: 'Sellos personalizados para cuero y PU',
    seoTitle: 'Sellos para cuero personalizados de bronce | Alcohn',
    seoDescription:
      'Sellos personalizados de bronce para cuero y PU, con tu logo. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Para billeteras, carteras, materas y etiquetas. Envío a todo Argentina.',
    description:
      'Convertí billeteras, carteras, vainas, materas y etiquetas de cuero en piezas con marca propia.',
    intro:
      'En cuero la marca tiene que sentirse precisa, limpia y proporcional. El cuero admite una gran variedad de medidas y detalles, así que el diseño y la medida pueden variar mucho.',
    buyMaterial: 'cuero',
    heroImage: '/images/carousel/cuero.webp',
    heroAlt: 'Marca Alcohn aplicada sobre cuero',
    productImage: '/images/clientes/cliente-gorila-02.webp',
    productAlt: 'Producto de cuero marcado con sello personalizado',
    searchIntent: 'Sello para cuero',
    productSummary:
      'Sello de bronce macizo, personalizado con tu logo y mecanizado en CNC. Se usa en frío con remachadora o caliente a fuego directo, y deja en el cuero y el PU una marca precisa en bajorrelieve. Para billeteras, carteras, vainas, materas y etiquetas.',
    applications: ['Billeteras', 'Carteras', 'Vainas de cuchillo', 'Materas', 'Etiquetas', 'Accesorios de cuero'],
    recommendedSizes: [
      { label: 'Etiquetas y billeteras', size: '20x20mm a 35x35mm', copy: 'Ideal para piezas chicas o marcas discretas.' },
      { label: 'Carteras y materas', size: '40x40mm a 60x60mm', copy: 'Buena presencia sin ocupar demasiado producto.' },
      { label: 'Piezas grandes', size: '70x70mm o más', copy: 'Para bolsos, tapas amplias o marcas de alto impacto.' },
    ],
    gallery: [
      { src: '/images/cuero/sello-cuero-aplicado-01.webp', alt: 'Sello aplicado sobre cuero' },
      { src: '/images/cuero/sello-cuero-marroquineria-02.webp', alt: 'Pieza de marroquinería en cuero marcada' },
      { src: '/images/cuero/sello-cuero-detalle-03.webp', alt: 'Detalle de marca en cuero' },
      { src: '/images/cuero/sello-cuero-trabajo-04.webp', alt: 'Trabajo real sobre cuero' },
    ],
    proofPoints: ['Ideal para emprendedores de marroquinería', 'Funciona en cuero natural y PU', 'Aporta percepción premium sin cambiar el producto'],
    faqs: [
      {
        question: '¿Sirve para todo tipo de cuero?',
        answer:
          'Sí: vaqueta, gamuzado, curtido al cromo o vegetal, etc. Solo no recomendamos marcar cueros con texturas muy complejas, como los que simulan piel de cocodrilo.',
      },
      {
        question: '¿Puedo marcar productos ya armados?',
        answer:
          'Es posible, pero lo recomendable es marcar el cuero antes de armar el producto.',
      },
      {
        question: '¿El uso para cuero y PU es el mismo?',
        answer:
          'No. Son procesos distintos, porque cada material reacciona de forma diferente a la presión y al calor.',
      },
      {
        question: '¿Qué medida suele pedirse para billeteras y cinturones?',
        answer:
          'Lo más común es un sello chico, de 2 o 3 cm, con un diseño sencillo: un dibujo simple o iniciales.',
      },
    ],
  },
  {
    slug: 'para-ceramica',
    oficio: 'Manualidades',
    material: 'Cerámica',
    title: 'Sellos de bronce para cerámica',
    seoTitle: 'Sello de bronce para cerámica personalizado | Alcohn Argentina',
    seoDescription:
      'Sellos CNC para cerámica en crudo, placas y piezas de autor. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Marcá antes de la cocción con precisión.',
    description:
      'Marcá piezas de cerámica en crudo, placas, objetos decorativos y trabajos de autor con tu logo.',
    intro:
      'La cerámica necesita una marca legible antes de la cocción, con líneas que no se pierdan en la textura. Se suelen usar medidas chicas, por lo que el diseño debe ser simple.',
    buyMaterial: 'ceramica',
    heroImage: '/images/carousel/ceramica.webp',
    heroAlt: 'Marca aplicada sobre cerámica en crudo',
    productImage: '/images/ceramica/sello-ceramica-aplicado-01.webp',
    productAlt: 'Cerámica marcada con sello personalizado',
    searchIntent: 'Sello para cerámica',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo. Se presiona sobre la pieza en crudo, antes de la cocción, y deja una marca precisa en bajorrelieve. Para piezas de autor, placas y objetos decorativos.',
    applications: ['Piezas en crudo', 'Placas', 'Objetos decorativos', 'Cerámica de autor', 'Souvenirs'],
    recommendedSizes: [
      { label: 'Firma chica', size: '20x20mm a 30x30mm', copy: 'Para bases, laterales y piezas pequeñas.' },
      { label: 'Marca visible', size: '35x35mm a 50x50mm', copy: 'Para placas, piezas medianas y objetos decorativos.' },
      { label: 'Composición grande', size: '60x60mm o más', copy: 'Para logos con texto o piezas de mayor superficie.' },
    ],
    gallery: [
      { src: '/images/ceramica/sello-ceramica-aplicado-01.webp', alt: 'Sello aplicado en cerámica' },
      { src: '/images/ceramica/sello-ceramica-pieza-02.webp', alt: 'Pieza de cerámica marcada' },
      { src: '/images/ceramica/sello-ceramica-detalle-03.webp', alt: 'Detalle de marca en cerámica' },
      { src: '/images/ceramica/sello-ceramica-trabajo-04.webp', alt: 'Trabajo real en cerámica' },
    ],
    proofPoints: ['Útil para ceramistas y talleres', 'Marca el origen de cada pieza', 'Mejora la percepción de producto de autor'],
    faqs: [
      {
        question: '¿Qué diseños son convenientes?',
        answer:
          'En un sello de cerámica conviene que el diseño tenga trazos finos para una mejor penetración en el material.',
      },
      {
        question: '¿Qué medidas son las más comunes?',
        answer: 'Sellos chicos, de 3 cm o menos, son los más pedidos.',
      },
      {
        question: '¿Qué tipo de superficies puedo marcar?',
        answer:
          'Conviene marcar superficies planas: las zonas curvas son difíciles de marcar, aun con sellos pequeños.',
      },
    ],
  },
  {
    slug: 'para-jabon',
    oficio: 'Artesanías',
    material: 'Jabón',
    title: 'Sellos de bronce para jabón artesanal',
    seoTitle: 'Sello de bronce para jabón artesanal | Alcohn Argentina',
    seoDescription:
      'Sello personalizado para jabones, velas y cosmética natural. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Bronce CNC, ideal para ferias y regalos.',
    description:
      'Dale identidad a jabones artesanales, velas blandas y productos de cosmética natural con un sello personalizado.',
    intro:
      'En jabón artesanal el sello cumple una función comercial inmediata: hace que un producto simple se vea terminado, cuidado y reconocible.',
    buyMaterial: 'otros',
    heroImage: '/images/carousel/jabon.webp',
    heroAlt: 'Marca aplicada sobre jabón artesanal',
    productImage: '/images/jabon/sello-jabon-aplicado-01.webp',
    productAlt: 'Jabón artesanal marcado con sello personalizado',
    searchIntent: 'Sello para jabón artesanal',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo. Se presiona a mano con el mango y deja una marca limpia en bajorrelieve. Para jabones artesanales, velas blandas y cosmética natural.',
    applications: ['Jabones artesanales', 'Cosmética natural', 'Velas blandas', 'Souvenirs', 'Regalos corporativos'],
    recommendedSizes: [
      { label: 'Jabón chico', size: '20x20mm a 30x30mm', copy: 'Para piezas pequeñas o logos simples.' },
      { label: 'Jabón estándar', size: '35x35mm a 45x45mm', copy: 'Buena presencia sin deformar la superficie.' },
      { label: 'Etiqueta visual', size: '50x50mm o más', copy: 'Para jabones grandes o marcas con más texto.' },
    ],
    gallery: [
      { src: '/images/jabon/sello-jabon-aplicado-01.webp', alt: 'Sello aplicado sobre jabón artesanal' },
      { src: '/images/jabon/sello-jabon-pieza-02.webp', alt: 'Jabón artesanal marcado' },
      { src: '/images/jabon/sello-jabon-detalle-03.webp', alt: 'Detalle de marca en jabón' },
      { src: '/images/jabon/sello-jabon-trabajo-04.webp', alt: 'Trabajo real en jabón artesanal' },
    ],
    proofPoints: ['Aumenta la percepción de producto terminado', 'Ideal para ferias y packs de regalo', 'Ayuda a diferenciar piezas similares'],
    faqs: [
      {
        question: '¿Qué diseños son convenientes?',
        answer:
          'Convienen los trazos finos, que penetran mejor en el jabón, y un diseño sencillo, que logra mejor definición.',
      },
    ],
  },
  {
    slug: 'para-packaging',
    oficio: 'Packaging',
    material: 'Cartón',
    title: 'Sellos para cajas de cartón y packaging',
    seoTitle: 'Sello para cajas de cartón y packaging | Bronce CNC | Alcohn',
    seoDescription:
      'Sello de bronce CNC para marcar cajas de cartón, etiquetas y bolsas de papel. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Ideal para packaging artesanal y series cortas. Envío a todo Argentina.',
    description:
      'Marcá cajas de cartón, etiquetas, bolsas, papel grueso y packaging artesanal con una identidad consistente.',
    intro:
      'El packaging es el primer contacto con tu marca. Un sello bien aplicado hace que una caja de cartón o etiqueta genérica parezca parte real del producto.',
    buyMaterial: 'otros',
    heroImage: '/images/clientes/cliente-monk-03.webp',
    heroAlt: 'Packaging artesanal con marca aplicada',
    productImage: '/images/clientes/cliente-monk-02.webp',
    productAlt: 'Packaging marcado con sello personalizado',
    searchIntent: 'Sello para packaging',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo. En frío con una prensa deja un bajorrelieve limpio; caliente a fuego directo, una marca oscura. Para cajas de cartón, etiquetas, bolsas y papel grueso.',
    applications: ['Cajas de cartón', 'Etiquetas', 'Bolsas de papel', 'Cartón', 'Papel grueso', 'Envoltorios'],
    recommendedSizes: [
      { label: 'Etiqueta chica', size: '25x25mm a 35x35mm', copy: 'Para tags, cierres y sellos secundarios.' },
      { label: 'Caja estándar', size: '40x40mm a 60x60mm', copy: 'Para frente de caja, bolsas y packaging de venta.' },
      { label: 'Marca grande', size: '70x70mm o más', copy: 'Para tapas, bolsas grandes o composición protagonista.' },
    ],
    gallery: [
      { src: '/images/clientes/cliente-monk-03.webp', alt: 'Marca aplicada en packaging' },
      { src: '/images/clientes/cliente-monk-02.webp', alt: 'Producto con packaging marcado' },
    ],
    proofPoints: ['Baja costo frente a tiradas impresas', 'Útil para series cortas y cambios de temporada', 'Aumenta consistencia visual en entregas'],
    faqs: [
      {
        question: '¿Sirve para cajas de cartón corrugado?',
        answer:
          'Sí, con marcado en caliente. El cartón corrugado sin forrar tiene superficie irregular: la presión en frío no transfiere bien el relieve. Con calor (prensa o plancha) el bronce marca limpio en el papel exterior. Funciona mejor en cartón kraft o cajas forradas con papel de encuadernación, donde también podés marcar a presión.',
      },
      {
        question: '¿Puedo marcarlo a presión?',
        answer:
          'Solo si el cartón está forrado con papel de encuadernación. Si no, podés marcarlo en caliente.',
      },
      {
        question: '¿Qué tipo de papel es conveniente marcar?',
        answer: 'Lo ideal es un papel grueso, de 300 g o más.',
      },
      {
        question: '¿Necesito alguna máquina en especial?',
        answer:
          'Lo mejor es usar una prensa. Para facilitar el marcado, se coloca un trozo extra de papel entre la pieza a marcar y la base de la prensa.',
      },
      {
        question: '¿Puedo marcar en sobrerrelieve?',
        answer:
          'Sí. Se necesitan dos matrices: una va debajo del papel y la otra, encima.',
      },
      {
        question: '¿Puedo marcar papel kraft o papel madera?',
        answer:
          'Sí, nuestros sellos funcionan perfecto en papel kraft. En este caso, el marcado es con calor.',
      },
    ],
  },
  {
    slug: 'para-lacre',
    oficio: 'Decoración',
    material: 'Lacre',
    title: 'Sellos de bronce para lacre',
    seoTitle: 'Sello de bronce para lacre personalizado | Alcohn Argentina',
    seoDescription:
      'Sellos para lacre en invitaciones, sobres y packaging boutique. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Bronce CNC, diseño elegante.',
    description:
      'Creá cierres, invitaciones, packaging y detalles de marca con lacre personalizado.',
    intro:
      'El lacre funciona como detalle de terminación: pequeño, táctil y memorable.',
    buyMaterial: 'otros',
    heroImage: '/images/carousel/lacre.webp',
    heroAlt: 'Sello aplicado sobre lacre',
    productImage: '/images/lacre/sello-lacre-aplicado-01.webp',
    productAlt: 'Lacre marcado con sello personalizado',
    searchIntent: 'Sello para lacre',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo. Se apoya sobre la cera recién volcada y, al secar, deja tu marca en relieve. Para cierres, invitaciones, packaging y regalos.',
    applications: ['Invitaciones', 'Cierres de packaging', 'Sobres', 'Regalos', 'Ediciones especiales'],
    recommendedSizes: [
      { label: 'Detalle fino', size: '20x20mm a 25x25mm', copy: 'Para sobres chicos o cierres discretos.' },
      { label: 'Lacre clásico', size: '30x30mm a 40x40mm', copy: 'La medida más habitual para lograr presencia y detalle.' },
      { label: 'Sello protagonista', size: '45x45mm o más', copy: 'Para packaging o piezas donde el lacre es parte central del diseño.' },
    ],
    gallery: [
      { src: '/images/lacre/sello-lacre-aplicado-01.webp', alt: 'Sello aplicado en lacre' },
      { src: '/images/lacre/sello-lacre-cierre-02.webp', alt: 'Cierre de lacre marcado' },
      { src: '/images/lacre/sello-lacre-detalle-03.webp', alt: 'Detalle de marca en lacre' },
      { src: '/images/lacre/sello-lacre-trabajo-04.webp', alt: 'Trabajo real en lacre' },
      { src: '/images/mail/g-cocteleria-botella.jpg', alt: 'Botella sellada con lacre y monograma' },
    ],
    proofPoints: ['Aporta ritual y terminación premium', 'Ideal para packaging boutique', 'Buena opción para ediciones especiales'],
    faqs: [
      {
        question: '¿El mismo sello de lacre sirve para chocolates?',
        answer:
          'Sí, el mismo formato de sello de lacre sirve para marcar chocolates y darles un toque extra a tus creaciones.',
      },
    ],
  },
  {
    slug: 'para-hielo',
    oficio: 'Coctelería',
    material: 'Hielo',
    title: 'Sellos de bronce para hielo',
    seoTitle: 'Sello para hielo y coctelería | Bronce CNC | Alcohn',
    seoDescription:
      'Sello de bronce para hielo en bares y eventos. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Marcá cubos y roca con tu logo. Envío a todo el país.',
    description:
      'Marcá hielos para bares, coctelería, eventos y experiencias gastronómicas con identidad propia.',
    intro:
      'En hielo el impacto es visual e inmediato. La marca tiene que leerse rápido y funcionar como detalle de experiencia, por lo que recomendamos medidas medianas o grandes y diseños simples y claros.',
    buyMaterial: 'alimentos',
    heroImage: '/images/carousel/hielo.webp',
    heroAlt: 'Marca aplicada sobre hielo',
    productImage: '/images/carousel/hielo.webp',
    productAlt: 'Hielo marcado con sello personalizado',
    searchIntent: 'Sello para hielo',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo y corte de contorno. Se calienta con agua caliente, se apoya unos segundos y deja la marca grabada en el hielo. Para bares, coctelería y eventos.',
    applications: ['Bares', 'Coctelería', 'Eventos', 'Hoteles', 'Experiencias gastronómicas'],
    recommendedSizes: [
      { label: 'Hielo chico', size: '20x20mm a 30x30mm', copy: 'Para cubos y marcas simples.' },
      { label: 'Roca estándar', size: '35x35mm a 45x45mm', copy: 'Para hielos grandes de coctelería.' },
      { label: 'Evento o branding', size: '50x50mm o más', copy: 'Para bloques grandes o usos escénicos.' },
    ],
    gallery: [
      { src: '/images/carousel/hielo.webp', alt: 'Sello aplicado sobre hielo' },
      { src: '/images/mail/cocteleria-hielo.jpg', alt: 'Cubo de hielo marcado con sello de bronce' },
    ],
    proofPoints: ['Diferencia la experiencia de consumo', 'Muy visual para redes sociales', 'Útil para bares, eventos y marcas premium'],
    faqs: [
      {
        question: '¿Qué profundidad tiene el marcado?',
        answer:
          'Los sellos para hielo tienen una profundidad de 3 mm, que funciona perfecto para estas aplicaciones.',
      },
      {
        question: '¿Cómo manipular el sello en alimentos?',
        answer:
          'Recomendamos mantener el sello limpio, manipularlo con guantes o pinza y evitar contacto prolongado con la piel por los cambios de temperatura durante el uso.',
      },
    ],
  },
  {
    slug: 'para-pan',
    oficio: 'Gastronomía',
    material: 'Pan',
    title: 'Sellos para pan de hamburguesa y alimentos',
    seoTitle: 'Sello para pan de hamburguesa con tu logo | Bronce | Alcohn',
    seoDescription:
      'Sello de bronce para marcar pan de hamburguesa con tu logo: se calienta a fuego y deja una marca oscura. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Envío a todo el país.',
    description:
      'Marcá panes, tapas y productos gastronómicos para que tu marca aparezca en la experiencia de consumo.',
    intro:
      'En gastronomía el sello ayuda a que el producto sea recordable y fotografiable. La marca debe ser simple, legible y adecuada al tamaño de la pieza.',
    buyMaterial: 'alimentos',
    heroImage: '/images/carousel/pan.webp',
    heroAlt: 'Marca aplicada sobre pan',
    productImage: '/images/pan/sello-pan-hamburguesa-01.webp',
    productAlt: 'Pan marcado con sello personalizado',
    searchIntent: 'Sello para pan',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo y corte de contorno. Se calienta a fuego directo y deja una marca oscura y legible. Para pan de hamburguesa, tapas y productos gastronómicos.',
    applications: ['Pan de hamburguesa', 'Panes', 'Tapas', 'Masas', 'Eventos gastronómicos'],
    recommendedSizes: [
      { label: 'Producto chico', size: '25x25mm a 35x35mm', copy: 'Para panes chicos, tapas o piezas individuales.' },
      { label: 'Pan de burger', size: '40x40mm a 55x55mm', copy: 'Buena presencia sobre superficie curva.' },
      { label: 'Pieza grande', size: '60x60mm o más', copy: 'Para panes grandes o marcas protagonistas.' },
    ],
    gallery: [
      { src: '/images/pan/sello-pan-hamburguesa-01.webp', alt: 'Sello aplicado sobre pan' },
      { src: '/images/pan/sello-pan-hamburguesa-02.webp', alt: 'Pan marcado con sello' },
      { src: '/images/pan/sello-pan-hamburguesa-03.webp', alt: 'Detalle de marca en pan' },
      { src: '/images/pan/sello-pan-hamburguesa-04.webp', alt: 'Trabajo real en pan' },
      { src: '/images/mail/g-alimentos-hamburguesa.jpg', alt: 'Pan de hamburguesa marcado con logo' },
      { src: '/images/mail/g-alimentos-empanadas.jpg', alt: 'Empanadas marcadas a fuego con sello de bronce' },
    ],
    proofPoints: ['Mejora el recuerdo de marca', 'Muy útil para hamburgueserías y eventos', 'Aporta diferenciación sin cambiar receta'],
    faqs: [
      {
        question: '¿Cómo se marca el pan de hamburguesa?',
        answer:
          'Se calienta el sello a fuego directo, entre 5 y 7 minutos, y se apoya sobre la tapa acompañando la curvatura del pan con la mano. Para pan de burger recomendamos entre 40x40 y 55x55 mm, con un diseño sencillo.',
      },
      {
        question: '¿Se puede hacer un logo complejo para panes?',
        answer:
          'Recomendamos diseños bien sencillos, por ejemplo, solo el logo o el nombre de la marca. Cuanto más simple es el diseño, mejor va a marcarse.',
      },
      {
        question: '¿Qué medida se recomienda para empanadas o pizzas?',
        answer:
          'No más de 1 cm de alto y aproximadamente 4 cm de ancho, con un diseño bien sencillo.',
      },
      {
        question: '¿Viene eléctrico?',
        answer:
          'El sello viene por defecto con un mango a rosca. También vendemos calentadores eléctricos, una alternativa muy práctica al calentado por fuego directo.',
      },
    ],
  },
  {
    slug: 'para-fruta',
    oficio: 'Decoración de cocktails',
    material: 'Fruta',
    title: 'Sellos de bronce para fruta y decoración de cocktails',
    seoTitle: 'Sello para fruta y decoración de cocktails | Bronce CNC | Alcohn',
    seoDescription:
      'Sellos para fruta y cítricos en bares y eventos. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Bronce CNC, marca visible en cada servicio.',
    description:
      'Marcá frutas, cítricos y decoraciones de cocktail para bares, eventos y experiencias de marca.',
    intro:
      'La fruta marcada funciona como gesto de diseño: aparece en la foto, en la mesa y en la memoria del cliente. El logo debe ser claro y de lectura rápida.',
    buyMaterial: 'alimentos',
    heroImage: '/images/carousel/fruta.webp',
    heroAlt: 'Marca aplicada sobre fruta',
    productImage: '/images/carousel/fruta.webp',
    productAlt: 'Fruta marcada con sello personalizado',
    searchIntent: 'Sello para fruta',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo y corte de contorno. Se calienta con agua caliente o fuego suave y marca cítricos y frutas en segundos. Para bares, cocktails y eventos.',
    applications: ['Cítricos', 'Decoración de cocktails', 'Bares', 'Eventos', 'Activaciones de marca'],
    recommendedSizes: [
      { label: 'Rodajas chicas', size: '15x15mm a 25x25mm', copy: 'Para cítricos pequeños y detalles discretos.' },
      { label: 'Decoración visible', size: '25x25mm a 35x35mm', copy: 'Para lectura clara en cocktails y fotos.' },
      { label: 'Evento', size: '40x40mm o más', copy: 'Para piezas grandes o branding de activaciones.' },
    ],
    gallery: [
      { src: '/images/carousel/fruta.webp', alt: 'Sello aplicado sobre fruta' },
      { src: '/images/mail/g-cocteleria-fruta.jpg', alt: 'Fruta marcada con sello para coctelería' },
    ],
    proofPoints: ['Diseñado para experiencias visuales', 'Ayuda a generar contenido para redes', 'Ideal para bares, eventos y marcas de bebida'],
    faqs: [
      {
        question: '¿Qué frutas funcionan mejor?',
        answer: 'Funcionan mejor las superficies firmes y relativamente planas, como los cítricos o las frutas cortadas con buena estructura.',
      },
      {
        question: '¿Puede ser el mismo sello que uso en hielo?',
        answer: 'Sí, muchas marcas usan el mismo sello para hielo y frutas si el tamaño del logo funciona en ambos soportes.',
      },
    ],
  },
  {
    slug: 'para-chocolate',
    oficio: 'Repostería',
    material: 'Chocolate',
    title: 'Sellos de bronce para chocolate y alfajores',
    seoTitle: 'Sello para chocolate y alfajores personalizado | Alcohn Argentina',
    seoDescription:
      'Sello de bronce para marcar chocolates y alfajores con tu logo. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Es el mismo sello que fabricamos para lacre.',
    description:
      'Marcá chocolates, bombones, alfajores y tabletas con tu logo para que tu marca se reconozca en cada pieza.',
    intro:
      'En repostería la marca tiene que verse limpia y prolija: es lo primero que ve el cliente al abrir la caja.',
    buyMaterial: 'otros',
    buyUsoSlug: 'para-lacre',
    listed: false,
    heroImage: '/images/mail/bronce-sobre-negro.jpg',
    heroAlt: 'Sello de bronce personalizado para chocolate y alfajores',
    productImage: '/images/lacre/sello-lacre-detalle-03.webp',
    productAlt: 'Sello de bronce para chocolate, el mismo que se usa para lacre',
    searchIntent: 'Sello para chocolate y alfajores',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo. Es el mismo sello que fabricamos para lacre. Para chocolates, bombones, alfajores y tabletas.',
    applications: ['Bombones', 'Tabletas', 'Alfajores', 'Cajas de regalo', 'Ediciones especiales'],
    recommendedSizes: [
      { label: 'Bombón', size: '20x20mm a 25x25mm', copy: 'Para piezas chicas o un detalle discreto.' },
      { label: 'Alfajor', size: '30x30mm a 40x40mm', copy: 'La medida más elegida para que la marca se lea bien en la tapa.' },
      { label: 'Tableta', size: '40x40mm o más', copy: 'Para tabletas o piezas grandes donde la marca es protagonista.' },
    ],
    gallery: [
      { src: '/images/lacre/sello-lacre-detalle-03.webp', alt: 'Sello de bronce para chocolate y lacre', caption: 'El mismo sello, aplicado en lacre' },
      { src: '/images/lacre/sello-lacre-aplicado-01.webp', alt: 'Marca aplicada con sello de bronce', caption: 'El mismo sello, aplicado en lacre' },
      { src: '/images/mail/bronce-sobre-negro.jpg', alt: 'Sello de bronce mecanizado en CNC' },
    ],
    proofPoints: ['Es el mismo sello que el de lacre', 'Ideal para repostería y regalos empresariales', 'Marca prolija en cada pieza'],
    faqs: [
      {
        question: '¿Es el mismo sello que el de lacre?',
        answer: 'Sí. El sello para chocolate y alfajores es el mismo que fabricamos para lacre.',
      },
      {
        question: '¿Qué medida conviene para alfajores?',
        answer:
          'Depende del tamaño del alfajor. La mayoría elige entre 30 y 40 mm para que la marca se lea bien en la tapa.',
      },
    ],
  },
  {
    slug: 'para-colmenas',
    oficio: 'Apicultura',
    material: 'Colmenas',
    title: 'Sellos de bronce para colmenas (RENAPA)',
    seoTitle: 'Sello para colmenas RENAPA | Marcado apícola en bronce | Alcohn Argentina',
    seoDescription:
      'Sello de bronce para marcar colmenas con el diseño de RENAPA. Mirá tu sello antes de pagar. Listo en 72 hs hábiles. Es el mismo sello que fabricamos para madera.',
    description:
      'Marcá cajones y alzas de tus colmenas con el diseño que se usa para RENAPA, a fuego y con lectura clara.',
    intro: 'Un sello de bronce para identificar tus colmenas en el campo, marca tras marca.',
    buyMaterial: 'madera',
    buyUsoSlug: 'para-madera',
    usageGuideSlug: 'para-madera',
    listed: false,
    heroImage: '/images/madera/sello-madera-aplicado-01.webp',
    heroAlt: 'Sello de bronce marcando madera, como se marcan las colmenas',
    productImage: '/images/mail/madera-sello-redondo.jpg',
    productAlt: 'Sello de bronce para marcar colmenas',
    searchIntent: 'Sello para colmenas RENAPA',
    productSummary:
      'Sello de bronce macizo, mecanizado en CNC con tu logo. Se calienta a fuego directo y deja en cajones y alzas una marca oscura y legible, con el diseño que se usa para RENAPA.',
    applications: ['Cajones de colmena', 'Alzas', 'Tapas', 'Núcleos'],
    recommendedSizes: [
      {
        label: 'Diseño RENAPA',
        size: 'Según tu diseño',
        copy: 'Te ayudamos a llevar el diseño de RENAPA a una medida que se lea bien en la madera.',
      },
    ],
    gallery: [
      { src: '/images/madera/sello-madera-aplicado-01.webp', alt: 'Sello de bronce aplicado en madera', caption: 'El mismo sello, aplicado en madera' },
      { src: '/images/madera/sello-madera-detalle-03.webp', alt: 'Detalle de marca a fuego en madera', caption: 'El mismo sello, aplicado en madera' },
      { src: '/images/mail/madera-sello-redondo.jpg', alt: 'Sello de bronce redondo para marcar a fuego' },
    ],
    proofPoints: ['Es el mismo sello que el de madera', 'Marca a fuego que se lee en el campo', 'Bronce que aguanta el uso diario'],
    faqs: [
      {
        question: '¿Es el mismo sello que el de madera?',
        answer: 'Sí. El sello para colmenas es el mismo que fabricamos para marcar madera a fuego.',
      },
      {
        question: '¿Lo hacen con el diseño de RENAPA?',
        answer:
          'Sí, lo fabricamos con el diseño preestablecido que se usa para RENAPA. Subí tu diseño o escribinos y te ayudamos a armarlo.',
      },
      {
        question: '¿Cómo se marca la colmena?',
        answer: 'A fuego, igual que la madera: calentá el sello y apoyalo de 1 a 2 segundos sobre la superficie.',
      },
    ],
  },
];

export type WizardUsoSlug = (typeof stampUseCases)[number]['slug'];

/** Texto corto para el wizard de compra (no el párrafo SEO de cada landing). */
const WIZARD_OPTION_SHORT_COPY: Record<WizardUsoSlug, string> = {
  'para-madera': 'Tablas, cajas y muebles.',
  'para-cuero': 'Billeteras, carteras y etiquetas.',
  'para-ceramica': 'Piezas en crudo y placas.',
  'para-jabon': 'Jabones y cosmética artesanal.',
  'para-packaging': 'Cajas, etiquetas y cartón.',
  'para-lacre': 'Cierres e invitaciones.',
  'para-hielo': 'Hielo para bares y eventos.',
  'para-pan': 'Panes, tapas y masas.',
  'para-fruta': 'Frutas y decoración de cocktails.',
  'para-chocolate': 'Chocolates y alfajores.',
  'para-colmenas': 'Colmenas con diseño RENAPA.',
};

/** Opciones del paso «Qué querés marcar» (misma grilla que la home). */
export type WizardMaterialOption = {
  slug: WizardUsoSlug;
  oficio: string;
  materialLabel: string;
  buyMaterial: WizardMaterial;
  shortDescription: string;
  image: string;
};

export const wizardMaterialOptions: WizardMaterialOption[] = listedStampUseCases().map((useCase) => ({
  slug: useCase.slug,
  oficio: useCase.oficio,
  materialLabel: useCase.material,
  buyMaterial: useCase.buyMaterial,
  shortDescription: WIZARD_OPTION_SHORT_COPY[useCase.slug],
  image: useCase.heroImage,
}));

/** Primer paso del generador: cuero y madera (la mayoría de los pedidos) van solos y con foto. */
export const WIZARD_MAIN_USO_SLUGS: readonly WizardUsoSlug[] = ['para-cuero', 'para-madera'];

/**
 * `process` del ítem del carrito según el uso: el taller fabrica distinto los sellos para
 * alimentos y para lacre (`resolveTipo` en sellosFromCart lo pasa a `sellos.tipo`).
 */
export function wizardStampProcess(
  usoSlug: string | null | undefined,
  material: WizardMaterial | null | undefined
): 'Alimento' | 'Lacre' | 'CNC' {
  if (usoSlug === 'para-lacre') return 'Lacre';
  if (usoSlug === 'para-pan' || usoSlug === 'para-fruta' || usoSlug === 'para-hielo') {
    return 'Alimento';
  }
  if (!usoSlug && material === 'alimentos') return 'Alimento';
  return 'CNC';
}

/** Usos que aparecen en la grilla de materiales y en el generador. */
export function listedStampUseCases(): StampUseCase[] {
  return stampUseCases.filter((useCase) => useCase.listed !== false);
}

export function getStampUseCaseBySlug(slug: string) {
  return stampUseCases.find((useCase) => useCase.slug === slug);
}

export function getWizardOptionBySlug(slug: string): WizardMaterialOption | undefined {
  return wizardMaterialOptions.find((o) => o.slug === slug);
}

export function getStampUseCaseBuyHref(
  useCase: Pick<StampUseCase, 'slug' | 'buyMaterial' | 'buyUsoSlug'>,
  market: MarketCode = 'ar'
) {
  return marketBuyPath(
    market,
    `mode=custom&material=${useCase.buyMaterial}&uso=${useCase.buyUsoSlug ?? useCase.slug}`
  );
}
