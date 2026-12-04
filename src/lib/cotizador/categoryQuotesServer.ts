import { isSupabaseConfigured } from '@/lib/supabase/admin';
import { getCotizadorCatalog } from '@/lib/cotizador';
import { cotizarGrupo } from '@/lib/cotizador/quote';
import { catalogMeasuresByGrupo } from '@/lib/cotizador/suggestedTierSizes';
import { STAMP_SIZE_CATEGORIES } from '@/lib/stampSizeCategories';
import { FALLBACK_QUOTES, type CategoryQuote } from '@/lib/stampCategoryQuotes';

/**
 * Precio y medidas de chico / mediano / grande, leídos en el servidor del mismo catálogo que
 * usa `/api/cotizador/categorias`. Sirve para mostrar la tabla de precios en el HTML inicial
 * (la ven buscadores e IA sin ejecutar JavaScript). Si el catálogo no responde, usa el respaldo.
 */
export async function getStampCategoryQuotes(): Promise<CategoryQuote[]> {
  const fallback = STAMP_SIZE_CATEGORIES.map((cat) => FALLBACK_QUOTES[cat.key]);
  if (!isSupabaseConfigured()) return fallback;

  try {
    const catalog = await getCotizadorCatalog();
    if (!catalog) return fallback;

    const measures = catalogMeasuresByGrupo(catalog.medidaGrupoFilas);
    return STAMP_SIZE_CATEGORIES.map((cat) => {
      const price = cotizarGrupo(catalog, cat.grupo);
      const catMeasures = [...(measures[cat.grupo] ?? [])].sort(
        (a, b) => a.ancho * a.largo - b.ancho * b.largo || a.largo - b.largo
      );
      if (!price?.link || !price?.transferencia || catMeasures.length === 0) {
        return FALLBACK_QUOTES[cat.key];
      }
      return {
        key: cat.key,
        price: price.link,
        transferPrice: price.transferencia,
        measures: catMeasures,
      };
    });
  } catch {
    return fallback;
  }
}
