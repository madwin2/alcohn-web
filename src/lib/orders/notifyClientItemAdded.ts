/**
 * WhatsApp al cliente cuando suma algo desde la página de su pedido (link del 3D).
 *
 * Reusa el mensaje `pedido_actualizado` de la app (BR-WA-002): la Edge Function `webhook-bot`
 * lee el pedido y sus sellos de la base y el bot manda la plantilla "actualizamos tu pedido…
 * Tu pedido incluye: …" con todos los ítems, el nuevo incluido. Así el cliente ve por WhatsApp
 * lo que sumó y, si fue sin querer, lo avisa.
 *
 * Mismas reglas que la app: no a pedidos «sin mensajes automáticos», ni a clientes internos,
 * ni sin teléfono. Nunca rompe el agregado: si falla, queda en el log.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

const WEBHOOK_FN = 'webhook-bot';
/** El bot puede tardar; no hacemos esperar al cliente más que esto (la función sigue sola). */
const WAIT_MS = 10_000;

export async function notifyClientItemAdded(supabase: SupabaseClient, ordenId: string): Promise<void> {
  try {
    const { data: orden } = await supabase
      .from('ordenes')
      .select('id, tipo_pedido, sin_mensajes_automaticos, clientes ( nombre, apellido, telefono, es_interno )')
      .eq('id', ordenId)
      .maybeSingle();
    if (!orden) return;

    type Cliente = { nombre: string | null; apellido: string | null; telefono: string | null; es_interno: boolean | null };
    const o = orden as unknown as {
      tipo_pedido: string | null;
      sin_mensajes_automaticos: boolean | null;
      clientes: Cliente | Cliente[] | null;
    };
    const cliente = Array.isArray(o.clientes) ? o.clientes[0] ?? null : o.clientes;
    const telefono = (cliente?.telefono || '').trim();
    if (!telefono || cliente?.es_interno === true || o.sin_mensajes_automaticos === true) return;
    if (o.tipo_pedido && o.tipo_pedido !== 'Venta') return;

    const nombre = `${cliente?.nombre || ''} ${cliente?.apellido || ''}`.trim() || 'Cliente';
    const invoke = supabase.functions.invoke(WEBHOOK_FN, {
      body: {
        numero_telefono: telefono,
        tipo_actualizacion: 'pedido_actualizado',
        nombre,
        // La función completa ítems, seña y saldo desde la base con `numero_pedido`.
        datos: { numero_pedido: ordenId, tipo_pedido: 'Venta', es_actualizacion: true, items: [] },
      },
    });
    const result = await Promise.race([
      invoke,
      new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), WAIT_MS)),
    ]);
    if (result === 'timeout') {
      console.warn('[pedido/sumar] WhatsApp pedido_actualizado: el bot tarda, sigue en segundo plano');
    } else if (result.error) {
      console.error('[pedido/sumar] WhatsApp pedido_actualizado', result.error);
    }
  } catch (err) {
    console.error('[pedido/sumar] WhatsApp pedido_actualizado', err);
  }
}
