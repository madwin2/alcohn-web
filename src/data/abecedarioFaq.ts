import {
  ABECEDARIO_FONTS,
  ABECEDARIO_PROFUNDIDAD_MM,
  ABECEDARIO_QTY_LIMITS,
  ABECEDARIO_SOPORTE_UTIL_MM,
  ABECEDARIO_TAMANOS_MM,
  letrasAproxPorSoporte,
} from '@/lib/abecedarioConfigurator';

export type AbecedarioFaq = { question: string; answer: string };

const tamanoMin = ABECEDARIO_TAMANOS_MM[0];
const tamanoMax = ABECEDARIO_TAMANOS_MM[ABECEDARIO_TAMANOS_MM.length - 1];
const fuentes = ABECEDARIO_FONTS.map((font) => font.label);
const fuentesTexto = `${fuentes.slice(0, -1).join(', ')} y ${fuentes[fuentes.length - 1]}`;

/**
 * Preguntas frecuentes de /abecedarios. Solo datos verificables (configurador, ficha y taller).
 * `envio` cambia según el país.
 */
export function getAbecedarioFaqs(envio: string): AbecedarioFaq[] {
  return [
    {
      question: '¿Para qué sirve un abecedario de bronce?',
      answer:
        'Para marcar textos que cambian en cada pieza: nombres, iniciales, fechas, códigos o números de serie. Armás la palabra en el soporte y la marcás de una vez, como un sello, en cuero o madera.',
    },
    {
      question: '¿Cuántas letras entran en el soporte?',
      answer: `El soporte tiene ${ABECEDARIO_SOPORTE_UTIL_MM / 10} cm útiles, así que depende del alto de la letra: con letras de ${tamanoMin} mm entran unas ${letrasAproxPorSoporte(tamanoMin)} mayúsculas y con letras de ${tamanoMax} mm, unas ${letrasAproxPorSoporte(tamanoMax)}. Las letras angostas (I, J) ocupan menos y las anchas (M, W), más.`,
    },
    {
      question: '¿Qué tamaño de letra conviene elegir?',
      answer: `Hay ${ABECEDARIO_TAMANOS_MM.length} tamaños, de ${tamanoMin} a ${tamanoMax} mm de alto. Las letras chicas permiten textos más largos en poco espacio; las grandes se leen mejor y marcan con más presencia, pero entran menos por línea.`,
    },
    {
      question: '¿Qué profundidad tiene el grabado?',
      answer: `Cada letra tiene ${ABECEDARIO_PROFUNDIDAD_MM} mm de profundidad de grabado, mecanizada por CNC.`,
    },
    {
      question: '¿Se usa con calor o con presión?',
      answer:
        'Con las dos. Sirve para marcar con calor (por ejemplo, cuero y madera) o con presión. Con la compra viene una guía rápida de uso.',
    },
    {
      question: '¿En qué materiales funciona?',
      answer: 'En cuero, madera, cerámica y packaging.',
    },
    {
      question: '¿Qué tipografías hay?',
      answer: `${fuentesTexto}. La elegís en el configurador y ves una muestra del texto antes de comprar.`,
    },
    {
      question: '¿Puedo pedir letras repetidas o caracteres sueltos?',
      answer: `Sí. En el abecedario personalizado elegís cuántos juegos de mayúsculas, minúsculas y números querés (hasta ${ABECEDARIO_QTY_LIMITS.mayuscula.max} de cada uno), hasta ${ABECEDARIO_QTY_LIMITS.extra.max} caracteres extra (letras repetidas o signos) y hasta ${ABECEDARIO_QTY_LIMITS.soporte.max} soportes.`,
    },
    {
      question: '¿Qué diferencia hay con los kits de punzones de acero?',
      answer:
        'Los kits de punzones de acero se usan a golpe, letra por letra, con un tamaño y una tipografía fijos. El abecedario de Alcohn es de bronce, se arma en un soporte para marcar la palabra entera de una vez, se puede usar con calor y elegís el tamaño y la tipografía.',
    },
    {
      question: '¿Cuánto tarda?',
      answer: `Se fabrica en 10 a 14 días hábiles. ${envio}`,
    },
  ];
}
