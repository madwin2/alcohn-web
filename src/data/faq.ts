import { config } from '@/lib/config';
import { getMarketConfig } from '@/lib/markets/config';
import { formatMarketMoney } from '@/lib/markets/money';
import type { MarketCode } from '@/lib/markets/types';

export interface FAQ {
  question: string;
  answer: string;
  /** Solo Argentina (compra directa por tamaño, envío gratis): no se muestra afuera. */
  arOnly?: boolean;
}

export const faqs: FAQ[] = [
  {
    question: '¿Hacen sellos chicos, de menos de 1cm?',
    answer:
      'Sí, podemos hacer sellos de hasta medio centímetro. Lo importante es que sea un diseño sencillo para que pueda marcarse con definición.',
  },
  {
    question: '¿Solo hacen sellos?',
    answer:
      'Fabricamos sellos de bronce personalizados y abecedarios. También vendemos accesorios para el marcado, como calentador eléctrico, mango de golpe y base para remachadora.',
  },
  {
    question: '¿No tengo logo, ustedes me lo diseñan?',
    answer:
      'Podemos armarte un diseño sencillo acorde a tus necesidades. Te enviaríamos muestra y presupuesto del diseño. Para eso podés escribirnos por WhatsApp y te asesoramos.',
  },
  {
    question: '¿Puedo marcar metales?',
    answer:
      'Los sellos no funcionan para metales, ya que el bronce no soporta ese esfuerzo. Para madera, cuero y cuerina funcionan perfectamente.',
  },
  {
    question: '¿Funcionan con tinta?',
    answer:
      'Nuestros sellos no están pensados para usar con tinta. Funcionan con calor o presión, según el material.',
  },
  {
    question: '¿Sirve mi logo si lo tengo como una foto o imagen?',
    answer:
      'Sí. Podés subir foto, captura, dibujo, PDF, PNG, JPG o vector. El diseñador online analiza el archivo y, si hace falta, usamos esa base para armar una muestra antes de fabricar.',
  },
  {
    question: '¿Para qué materiales sirve el sello?',
    answer:
      'Fabricamos sellos de bronce para cuero, madera, alimentos, packaging, cerámica, jabón, lacre y otros materiales.',
  },
  {
    question: '¿Cómo sé qué medida elegir?',
    answer:
      'En cada producto elegís sello chico, mediano o grande; tocando "¿Qué medidas entran?" ves las medidas de cada tamaño. La medida exacta la ajustamos a tu logo sin cambiar el precio. Si subís el logo en el generador, te mostramos medidas sugeridas según la proporción del diseño.',
  },
  {
    question: '¿Puedo comprar sin tener el logo listo?',
    answer:
      'Sí. En cada producto elegís el tamaño y la cantidad y lo agregás al carrito. Después de pagar nos mandás el logo por WhatsApp con tu número de pedido y nosotros lo sumamos al pedido. Antes de fabricar te enviamos la muestra.',
    arOnly: true,
  },
  {
    question: '¿Puedo pedir varios sellos en un mismo pedido?',
    answer:
      'Sí. Podés sumar la cantidad que quieras del mismo sello o tocar "+ Agregar otro sello" para sumar otro logo o tamaño. Llevando 3 sellos o más, el envío es gratis.',
    arOnly: true,
  },
  {
    question: '¿Veo una muestra antes de fabricar?',
    answer:
      'Sí. La web intenta generar una muestra digital con tu logo y el material elegido. Si el logo es muy complejo y necesita revisión manual, nuestro equipo va a ver el diseño especifico y contactarse con vos para enviarte una muestra.',
  },
  {
    question: '¿Cómo caliento el sello?',
    answer:
      'Para madera y muchos cueros se usa caliente, con hornalla, soplete o máquina de calor. Para cuero también puede usarse en frío con prensa o remachadora, según el acabado que busques.',
  },
  {
    question: '¿Cuánto tarda la fabricación?',
    answer:
      'El plazo habitual de producción es de 72 horas hábiles desde que la muestra y el pago quedan confirmados. El envío se suma según destino y forma de despacho.',
  },
  {
    question: '¿Cuánto sale el envío?',
    answer:
      'Llevando 3 sellos o más, el envío es gratis. Si no, el envío por Correo Argentino a sucursal sale $6000 y a domicilio $9000. En caso de preferir otra empresa, el costo del envío puede variar dependiendo la empresa.',
  },
  {
    question: '¿Cómo pago?',
    answer:
      `Podés pagar online con tarjeta en el checkout de tu pedido, o por transferencia bancaria con 15% de descuento (seña de $${config.seña.amount.toLocaleString('es-AR')} y el resto cuando el sello está listo, antes del envío).`,
  },
  {
    question: '¿Hacen factura?',
    answer: 'Sí, hacemos Factura C. Podés dejar la indicación en el checkout o pedirla al confirmar el pedido.',
  },
  {
    question: '¿Puedo comprar un diseño estándar?',
    answer:
      'Sí. Los diseños estándar están listos para usar: elegís el diseño, seleccionás la medida, lo agregás al carrito y completás el checkout.',
  },
  {
    question: '¿Qué pasa si el mockup no sale bien?',
    answer:
      'Podés escribirnos por WhatsApp y te hacemos la muestra o correcciones de la muestra que necesites.',
  },
  {
    question: '¿Qué garantía tienen los sellos?',
    answer:
      'Garantía de por vida. Si tu sello tiene un problema de fabricación, grabado o material, lo rehacemos y te lo enviamos sin costo, sin límite de tiempo. Si se dañó por un golpe o mal uso, lo rehacemos igual y solo pagás el envío. Lo que más nos importa es que puedas usar tu sello en tu trabajo, no solo vendértelo.',
  },
  {
    question: '¿Qué pasa si el correo pierde mi sello?',
    answer:
      'Lo fabricamos de nuevo y te lo enviamos sin costo. El reclamo con el correo lo hacemos nosotros, así no tenés que esperar a que se resuelva. Nos hacemos cargo aunque la pérdida no haya sido culpa nuestra.',
  },
  {
    question: '¿Y si me equivoqué en el diseño o perdí el sello?',
    answer:
      'Escribinos igual. No es un defecto de fabricación, pero no te dejamos solo: buscamos la forma de ayudarte a tener tu sello de nuevo. Para nosotros cada cliente es una relación a largo plazo, no una venta.',
  },
  {
    question: '¿Sirve para marcar cuchillos o fundas?',
    answer:
      'Sí. En cuchillería suele usarse sobre cuero, madera o packaging vinculado al producto. Si necesitás marcar metal directamente, el sello de bronce no es lo recomendado.',
  },
  {
    question: '¿Puedo comprar sin hablar por WhatsApp?',
    answer:
      'Ese es el objetivo de la web. Podés elegir diseño estándar o subir tu logo, cargar datos, ver precio y avanzar al pago. WhatsApp queda como ayuda para casos puntuales o pedidos fuera del flujo.',
  },
];

/** FAQ adaptado por mercado. Para 'ar' devuelve el array original sin cambios. */
export function getFaqs(market: MarketCode): FAQ[] {
  if (market === 'ar') return faqs;

  const marketConfig = getMarketConfig(market);
  const country = marketConfig.countryName;
  const shippingPrice = formatMarketMoney(marketConfig.dhlShippingAmount, market);

  const overrides: Record<string, string> = {
    '¿Cuánto sale el envío?': `El envío internacional a ${country} se hace por DHL Express y cuesta ${shippingPrice}. Se muestra en el checkout antes de pagar y queda incluido en el total. No incluye impuestos ni aranceles de importación: si corresponden, DHL te contacta y los pagas directamente a DHL.`,
    '¿Cómo pago?': `Pagas online en el checkout, en moneda local (${marketConfig.currency}), con tarjeta de crédito o débito a través de nuestro procesador de pagos internacional. El total incluye el producto y el envío DHL a ${country}.`,
    '¿Cuánto tarda la fabricación?': `El plazo habitual de producción es de 72 horas hábiles desde que la muestra y el pago quedan confirmados. Después despachamos por DHL Express a ${country}, con seguimiento que te enviamos por email o WhatsApp.`,
    '¿Puedo comprar un diseño estándar?': `Para envíos a ${country} trabajamos con sellos personalizados: subes tu logo o texto, eliges medida y ves la muestra antes de fabricar. Puedes ver todos los usos disponibles en el catálogo.`,
    '¿Hacen factura?': `Sí. En compras internacionales emitimos el comprobante fiscal argentino de la operación. Puedes dejar la indicación en el checkout o pedirla al confirmar el pedido.`,
    '¿Solo hacen sellos?': `Fabricamos sellos de bronce personalizados y abecedarios. En envíos a ${country} el accesorio disponible es el mango de golpe.`,
    '¿Puedo comprar sin hablar por WhatsApp?': `Ese es el objetivo de la web. Puedes subir tu logo, cargar datos, ver precio y avanzar al pago. WhatsApp queda como ayuda para casos puntuales o pedidos fuera del flujo.`,
    '¿Sirve mi logo si lo tengo como una foto o imagen?':
      'Sí. Puedes subir foto, captura, dibujo, PDF, PNG, JPG o vector. El diseñador online analiza el archivo y, si hace falta, usamos esa base para armar una muestra antes de fabricar.',
    '¿Cómo sé qué medida elegir?':
      'Después de subir tu logo te mostramos medidas sugeridas según la proporción del diseño. También puedes cargar una medida personalizada en milímetros. Si dudas, elige la recomendada: suele equilibrar legibilidad, precio y uso real.',
    '¿Veo una muestra antes de fabricar?':
      'Sí. La web intenta generar una muestra digital con tu logo y el material elegido. Si el logo es muy complejo y necesita revisión manual, nuestro equipo va a ver el diseño especifico y contactarse contigo para enviarte una muestra.',
    '¿Qué pasa si el mockup no sale bien?':
      'Puedes contactarnos por WhatsApp y te hacemos la muestra o correcciones de la muestra que necesites.',
    '¿Sirve para marcar cuchillos o fundas?':
      'Sí. En cuchillería suele usarse sobre cuero, madera o packaging vinculado al producto. Si necesitás marcar metal directamente, el sello de bronce no es lo recomendado.',
    '¿Qué garantía tienen los sellos?':
      'Garantía de por vida. Si tu sello tiene un problema de fabricación, grabado o material, lo rehacemos y te lo enviamos por DHL sin costo, sin límite de tiempo. Si se dañó por un golpe o mal uso, lo rehacemos igual y solo pagas el envío. Lo que más nos importa es que puedas usar tu sello en tu trabajo, no solo vendértelo.',
    '¿Qué pasa si el correo pierde mi sello?':
      'Si DHL pierde tu paquete, fabricamos el sello de nuevo y te lo enviamos sin costo. El reclamo con DHL lo hacemos nosotros, así no tienes que esperar a que se resuelva. Nos hacemos cargo aunque la pérdida no haya sido culpa nuestra.',
    '¿Y si me equivoqué en el diseño o perdí el sello?':
      'Escríbenos igual. No es un defecto de fabricación, pero no te dejamos solo: buscamos la forma de ayudarte a tener tu sello de nuevo. Para nosotros cada cliente es una relación a largo plazo, no una venta.',
    '¿No tengo logo, ustedes me lo diseñan?':
      'Podemos armarte un diseño sencillo acorde a tus necesidades. Te enviaríamos muestra y presupuesto del diseño. Para eso puedes contactarnos por WhatsApp y te asesoramos.',
  };

  return faqs
    .filter((item) => !item.arOnly)
    .map((item) =>
      overrides[item.question] ? { ...item, answer: overrides[item.question] } : item
    );
}
