import type { AbecedarioFaq } from '@/data/abecedarioFaq';
import {
  ABECEDARIO_FONTS,
  ABECEDARIO_SOPORTE_UTIL_MM,
  ABECEDARIO_TAMANOS_MM,
  formatArs,
  getAbecedarioJuegos,
  letrasAproxPorSoporte,
} from '@/lib/abecedarioConfigurator';
import { INSTALLMENTS_WITHOUT_INTEREST, TRANSFER_DISCOUNT_PERCENT } from '@/lib/installments';
import { formatCatalogPriceFromLinkArs } from '@/lib/markets/pricing';
import type { MarketCode } from '@/lib/markets/types';

type AbecedarioGuiaProps = {
  market: MarketCode;
  faqs: AbecedarioFaq[];
};

const FONT_SAMPLE = 'Taller 2026';

/**
 * Contenido de /abecedarios que se renderiza en el servidor: precios por juego, tamaños,
 * tipografías y preguntas frecuentes. Los números salen de abecedarioConfigurator.
 */
export default function AbecedarioGuia({ market, faqs }: AbecedarioGuiaProps) {
  const isArgentina = market === 'ar';
  const juegos = getAbecedarioJuegos();
  const price = (linkArs: number) => formatCatalogPriceFromLinkArs(linkArs, market);
  const tamanoMin = ABECEDARIO_TAMANOS_MM[0];
  const tamanoMax = ABECEDARIO_TAMANOS_MM[ABECEDARIO_TAMANOS_MM.length - 1];

  return (
    <div className="mb-10 space-y-14 md:mb-20 md:space-y-20">
      <section aria-labelledby="abecedario-precios">
        <p className="craft-label mb-3">Precios</p>
        <h2 id="abecedario-precios" className="mb-6 text-2xl font-semibold tracking-tight text-neutral-950 md:text-3xl">
          Precio de cada juego de letras
        </h2>
        <div className="border-y border-[var(--alcohn-line)] text-sm">
          <div className="hidden grid-cols-[1.4fr_1fr_1fr] gap-4 py-3 text-xs uppercase tracking-wide text-neutral-500 md:grid">
            <span>Juego</span>
            <span>Letras de {tamanoMin} a 6 mm</span>
            <span>Letras de 7 a {tamanoMax} mm</span>
          </div>
          <ul className="divide-y divide-[var(--alcohn-line)] md:border-t md:border-[var(--alcohn-line)]">
            {juegos.map((juego) => (
              <li key={juego.id} className="grid grid-cols-2 gap-x-4 gap-y-3 py-4 md:grid-cols-[1.4fr_1fr_1fr]">
                <div className="col-span-2 md:col-span-1">
                  <h3 className="font-semibold text-neutral-950">{juego.nombre}</h3>
                  <p className="mt-0.5 text-xs text-neutral-500">{juego.detalle}</p>
                </div>
                {[
                  { rango: `${tamanoMin} a 6 mm`, link: juego.link, transferencia: juego.transferencia },
                  { rango: `7 a ${tamanoMax} mm`, link: juego.linkGrande, transferencia: juego.transferenciaGrande },
                ].map((tier) => (
                  <div key={tier.rango} className="text-neutral-700">
                    <span className="mb-0.5 block text-[11px] uppercase tracking-wide text-neutral-500 md:hidden">
                      Letras de {tier.rango}
                    </span>
                    <span className="font-semibold text-neutral-950">{price(tier.link)}</span>
                    {isArgentina ? (
                      <span className="mt-0.5 block text-xs text-neutral-500">
                        {formatArs(tier.transferencia)} por transferencia
                      </span>
                    ) : null}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-3 text-xs text-neutral-500">
          {isArgentina
            ? `Precio con tarjeta en ${INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés; ${TRANSFER_DISCOUNT_PERCENT}% off pagando por transferencia. `
            : ''}
          También podés armar tu abecedario por piezas en el configurador: juegos sueltos, caracteres extra y soportes.
        </p>
      </section>

      <section aria-labelledby="abecedario-tamanos">
        <p className="craft-label mb-3">Tamaños</p>
        <h2 id="abecedario-tamanos" className="mb-3 text-2xl font-semibold tracking-tight text-neutral-950 md:text-3xl">
          Qué tamaño de letra elegir
        </h2>
        <p className="mb-6 max-w-2xl text-sm leading-relaxed text-neutral-700">
          El soporte tiene {ABECEDARIO_SOPORTE_UTIL_MM / 10} cm útiles para alinear letras. Cuantas más chicas son,
          más largo puede ser el texto; las grandes se leen mejor y marcan con más presencia.
        </p>
        <div className="overflow-x-auto border-y border-[var(--alcohn-line)]">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">Alto de letra</th>
                <th scope="col" className="py-3 font-medium">
                  Mayúsculas por línea ({ABECEDARIO_SOPORTE_UTIL_MM / 10} cm), aprox.
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--alcohn-line)] text-neutral-700">
              {ABECEDARIO_TAMANOS_MM.map((tamano) => (
                <tr key={tamano}>
                  <th scope="row" className="py-3 pr-4 font-semibold text-neutral-950">
                    {tamano} mm
                  </th>
                  <td className="py-3">hasta {letrasAproxPorSoporte(tamano)} letras</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-neutral-500">
          Referencia con mayúsculas en Arial y sin espacios. Las letras angostas (I, J) ocupan menos y las anchas
          (M, W), más; los espacios y la tipografía también cambian la cantidad.
        </p>
      </section>

      <section aria-labelledby="abecedario-tipografias">
        <p className="craft-label mb-3">Tipografías</p>
        <h2 id="abecedario-tipografias" className="mb-6 text-2xl font-semibold tracking-tight text-neutral-950 md:text-3xl">
          {ABECEDARIO_FONTS.length} tipografías para elegir
        </h2>
        <ul className="grid grid-cols-1 gap-px border-y border-[var(--alcohn-line)] bg-[var(--alcohn-line)] sm:grid-cols-2 lg:grid-cols-5">
          {ABECEDARIO_FONTS.map((font) => (
            <li key={font.key} className="bg-[#f7f7f5] py-5 pr-4 sm:px-4">
              <p className="craft-label mb-2">{font.label}</p>
              <p className="text-2xl text-neutral-950" style={{ fontFamily: font.family }}>
                {FONT_SAMPLE}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-neutral-500">
          Vista de referencia en pantalla. En el configurador ves la muestra de tu texto marcado en cuero.
        </p>
      </section>

      <section aria-labelledby="abecedario-faq">
        <p className="craft-label mb-3">Preguntas frecuentes</p>
        <h2 id="abecedario-faq" className="mb-6 text-2xl font-semibold tracking-tight text-neutral-950 md:text-3xl">
          Preguntas sobre el abecedario de bronce
        </h2>
        <dl className="grid max-w-4xl gap-x-10 gap-y-6 text-sm leading-relaxed md:grid-cols-2">
          {faqs.map((faq) => (
            <div key={faq.question}>
              <dt className="font-semibold text-neutral-950">{faq.question}</dt>
              <dd className="mt-1 text-neutral-700">{faq.answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
