/**
 * Fecha estimada de mecanizado de un pedido, con lo que ya sabe la app interna:
 *
 *  1. Si algún sello del pedido ya está en un programa de la máquina (`sellos.programa_id`),
 *     la fecha es la del programa (`programa.fecha`): "programado".
 *  2. Si no, se cuenta la cola: sellos pagados sin programar que entraron antes (o con
 *     prioridad) y se divide por lo que la máquina viene mecanizando por día hábil en los
 *     últimos 30 días (programas FINALIZADO). Si el diseño todavía no está vectorizado, se
 *     suma un día. Es "estimado" y se muestra como rango.
 *
 * Días hábiles: lunes a viernes (sin feriados). Fechas en hora de Argentina.
 */

import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

export type ProductionEta = {
  /** `en_maquina`: ya se está mecanizando (estado Haciendo / Retocar / Verificar en la app). */
  kind: 'en_maquina' | 'programado' | 'estimado';
  /** Día (YYYY-MM-DD) en que entra a la máquina; en "estimado", el más temprano del rango. */
  machiningFrom: string;
  machiningTo: string;
  /** Listo para despachar o retirar: un día hábil después del mecanizado. */
  readyBy: string;
  /** Sellos de otros pedidos delante en la cola (solo "estimado"). */
  ahead: number;
};

const TZ = 'America/Argentina/Buenos_Aires';
const MAKEABLE = new Set(['SELLO', 'ABECEDARIO']);
const PENDING_QUEUE = ['Sin Hacer', 'Prioridad', 'Rehacer', 'Retocar', 'Verificar'];
/** Si no hay historial suficiente, se asume un programa por día con esta cantidad. */
const DEFAULT_PER_DAY = 8;

/** Hoy en Argentina, como fecha "pura" (UTC a medianoche). */
function todayAr(): Date {
  const s = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date()
  );
  return new Date(`${s}T00:00:00Z`);
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function isBusinessDay(d: Date): boolean {
  const w = d.getUTCDay();
  return w !== 0 && w !== 6;
}

export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isBusinessDay(d)) left -= 1;
  }
  // Si arrancó un fin de semana y no se sumó nada, se va al lunes.
  while (!isBusinessDay(d)) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

type EtaSello = {
  id: string;
  item_type: string | null;
  estado_fabricacion: string | null;
  estado_vectorizacion: string | null;
  programa_id: string | null;
  es_prioritario: boolean | null;
  created_at: string | null;
};

/** Sellos que la máquina mecaniza por día hábil (promedio de los últimos 30 días). */
async function machinePerBusinessDay(supabase: SupabaseClient): Promise<number> {
  const since = new Date(todayAr());
  since.setUTCDate(since.getUTCDate() - 30);
  const { data } = await supabase
    .from('programa')
    .select('fecha, cantidad_sellos')
    .eq('estado_programa', 'FINALIZADO')
    .gte('fecha', iso(since))
    .lte('fecha', iso(todayAr()));
  const rows = (data ?? []) as { fecha: string | null; cantidad_sellos: number | null }[];
  const total = rows.reduce((acc, r) => acc + (r.cantidad_sellos ?? 0), 0);
  // Días hábiles del período (~22): lo que se hizo en promedio por día, haya habido programa o no.
  let days = 0;
  for (let d = new Date(since); d <= todayAr(); d.setUTCDate(d.getUTCDate() + 1)) if (isBusinessDay(d)) days += 1;
  if (total < 10 || days === 0) return DEFAULT_PER_DAY;
  return Math.max(2, total / days);
}

export async function estimateProductionEta(
  supabase: SupabaseClient,
  sellos: EtaSello[],
  opts: { paid: boolean; dispatched: boolean }
): Promise<ProductionEta | null> {
  if (!opts.paid || opts.dispatched) return null;
  const pending = sellos.filter(
    (s) => MAKEABLE.has((s.item_type || 'SELLO').toUpperCase()) && s.estado_fabricacion !== 'Hecho'
  );
  if (pending.length === 0) return null;

  const today = todayAr();
  const nextDay = addBusinessDays(today, 1);

  // 0) Ya arrancó en la máquina: listo el próximo día hábil.
  if (pending.some((s) => ['Haciendo', 'Retocar', 'Verificar'].includes(s.estado_fabricacion || ''))) {
    const day = isBusinessDay(today) ? today : nextDay;
    return { kind: 'en_maquina', machiningFrom: iso(day), machiningTo: iso(day), readyBy: iso(addBusinessDays(day, 1)), ahead: 0 };
  }

  // 1) Programado: la fecha del programa (la más tardía si hay varios).
  const programIds = Array.from(new Set(pending.map((s) => s.programa_id).filter(Boolean))) as string[];
  if (programIds.length > 0) {
    const { data } = await supabase.from('programa').select('id, fecha').in('id', programIds);
    const fechas = ((data ?? []) as { fecha: string | null }[])
      .map((p) => p.fecha)
      .filter((f): f is string => Boolean(f))
      .sort();
    const last = fechas[fechas.length - 1];
    if (last) {
      // Programa de un día que ya pasó y el sello sigue sin terminar: está en la máquina ahora.
      const day = new Date(`${last}T00:00:00Z`) < today ? today : new Date(`${last}T00:00:00Z`);
      const machining = isBusinessDay(day) ? day : addBusinessDays(day, 1);
      // Si hay sellos del pedido todavía sin programar, el rango se estira un día.
      const allProgrammed = pending.every((s) => s.programa_id);
      return {
        kind: 'programado',
        machiningFrom: iso(machining),
        machiningTo: iso(allProgrammed ? machining : addBusinessDays(machining, 1)),
        readyBy: iso(addBusinessDays(machining, allProgrammed ? 1 : 2)),
        ahead: 0,
      };
    }
  }

  // 2) Estimado por la cola.
  const ownIds = new Set(sellos.map((s) => s.id));
  const ownSince = pending
    .map((s) => s.created_at)
    .filter((c): c is string => Boolean(c))
    .sort()[0];
  const ownPriority = pending.some((s) => s.es_prioritario);

  const [{ data: queue }, perDay] = await Promise.all([
    supabase
      .from('sellos')
      .select('id, created_at, es_prioritario, ordenes!inner(estado_pago_web, origen, tipo_pedido, estado_envio)')
      .in('item_type', ['SELLO', 'ABECEDARIO'])
      .in('estado_fabricacion', PENDING_QUEUE)
      .is('programa_id', null)
      .gte('created_at', new Date(Date.now() - 60 * 86400000).toISOString())
      .limit(500),
    machinePerBusinessDay(supabase),
  ]);

  type QueueRow = {
    id: string;
    created_at: string | null;
    es_prioritario: boolean | null;
    ordenes: { estado_pago_web: string | null; origen: string | null; tipo_pedido: string | null } | null;
  };
  const ahead = ((queue ?? []) as unknown as QueueRow[]).filter((r) => {
    if (ownIds.has(r.id)) return false;
    const o = r.ordenes;
    if (o?.origen === 'Web' && o.estado_pago_web !== 'pagado') return false;
    if (r.es_prioritario && !ownPriority) return true;
    if (ownPriority && !r.es_prioritario) return false;
    return Boolean(ownSince && r.created_at && r.created_at < ownSince);
  }).length;

  const notVectorized = pending.some(
    (s) => (s.item_type || 'SELLO').toUpperCase() === 'SELLO' && !['VECTORIZADO', 'DESCARGADO'].includes(s.estado_vectorizacion || '')
  );
  // Días de cola: la máquina hace `perDay` por día; el pedido entra cuando le toca a su último sello.
  const queueDays = Math.floor((ahead + pending.length - 1) / perDay);
  // Lo más temprano: el próximo día hábil (la máquina se programa de un día para el otro).
  const from = addBusinessDays(nextDay, queueDays + (notVectorized ? 1 : 0));
  const to = addBusinessDays(from, 1);
  return {
    kind: 'estimado',
    machiningFrom: iso(from),
    machiningTo: iso(to),
    readyBy: iso(addBusinessDays(to, 1)),
    ahead,
  };
}
