import type { SupabaseClient } from '@supabase/supabase-js';
import { getOpenpayPaymentAttempts, summarizeOpenpayFailedAttempts } from '@/lib/openpayArgentina';

/**
 * Consulta en Openpay los intentos de pago de la orden y, si hubo rechazos,
 * los guarda en `pago_error_codigo` / `pago_error_mensaje`. No cambia
 * `estado_pago_web`: el cliente puede reintentar con el mismo link.
 * Nunca tira: si Openpay no responde, solo lo loguea.
 */
export async function recordOpenpayFailedAttempts(
  supabase: SupabaseClient,
  ordenId: string,
  openpayOrderId: string
): Promise<{ codigo: string; mensaje: string } | null> {
  try {
    const summary = summarizeOpenpayFailedAttempts(await getOpenpayPaymentAttempts(openpayOrderId));
    if (!summary) return null;
    const { error } = await supabase
      .from('ordenes')
      .update({
        pago_error_codigo: summary.codigo,
        pago_error_mensaje: summary.mensaje,
      })
      .eq('id', ordenId)
      .neq('estado_pago_web', 'pagado');
    if (error) console.error('[openpay intentos] guardar', error.message);
    return summary;
  } catch (e) {
    console.error('[openpay intentos] consultar', e instanceof Error ? e.message : e);
    return null;
  }
}
