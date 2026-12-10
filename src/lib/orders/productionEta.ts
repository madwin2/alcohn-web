/**
 * Fecha estimada de mecanizado de un pedido, con lo que ya sabe la app interna. Cada sello
 * pendiente cae en uno de tres grupos y el pedido sale cuando está el ÚLTIMO (se despacha
 * todo junto: que un sello esté listo no quiere decir que el pedido lo esté):
 *
 *  1. En la máquina (Haciendo / Retocar / Verificar): hoy (o el próximo día hábil).
 *  2. En un programa de la máquina (`sellos.programa_id`): la fecha del programa.
 *  3. Sin programar: se cuenta la cola (sellos pagados sin programar que entraron antes o con
 *     prioridad) y se divide por lo que la máquina viene mecanizando por día hábil en los
 *     últimos 30 días (programas FINALIZADO). Si el diseño todavía no está vectorizado, se
 *     suma un día. Se muestra como rango.
 *
 * Si hay sellos con el diseño listo y otros que todavía no se vectorizaron, la fecha es solo la
 * de los listos (`waiting` lista los otros): no se puede prometer los demás.
 *
 * El rango va del primer día de máquina al último, y "listo para despachar" es un día hábil
 * después del último. `kind` lo marca el grupo más atrasado: `estimado` si queda alguno sin
 * programar, `programado` si están todos programados (o en la máquina), `en_maquina` si
 * están todos en la máquina.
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
  /**
   * Sellos del pedido que esperan el diseño mientras otros ya están listos: la fecha es la de
   * los listos; estos no tienen fecha todavía (depende de cuándo se vectoricen).
   */
  waiting?: string[];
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
  const workday = isBusinessDay(today) ? today : nextDay;

  const IN_MACHINE = ['Haciendo', 'Retocar', 'Verificar'];
  // Con el diseño listo: vectorizado, programado, en la máquina o un abecedario (no se vectoriza).
  const designReady = (s: EtaSello) =>
    IN_MACHINE.includes(s.estado_fabricacion || '') ||
    Boolean(s.programa_id) ||
    (s.item_type || 'SELLO').toUpperCase() !== 'SELLO' ||
    ['VECTORIZADO', 'DESCARGADO'].includes(s.estado_vectorizacion || '');
  const waiting = pending.filter((s) => !designReady(s));
  // Unos listos y otros esperando el diseño: la fecha es la de los listos.
  const dated = waiting.length > 0 && waiting.length < pending.length ? pending.filter(designReady) : pending;
  const waitingIds = dated === pending ? undefined : waiting.map((s) => s.id);

  const inMachine = dated.filter((s) => IN_MACHINE.includes(s.estado_fabricacion || ''));
  const rest = dated.filter((s) => !IN_MACHINE.includes(s.estado_fabricacion || ''));

  // Días de máquina de cada grupo; al final se toma el primero y el último.
  const days: Date[] = [];
  if (inMachine.length > 0) days.push(workday);

  // Programados: la fecha de su programa (si pasó y sigue sin terminar, está en la máquina ahora).
  const programIds = Array.from(new Set(rest.map((s) => s.programa_id).filter(Boolean))) as string[];
  const fechaByProgram = new Map<string, string>();
  if (programIds.length > 0) {
    const { data } = await supabase.from('programa').select('id, fecha').in('id', programIds);
    for (const p of (data ?? []) as { id: string; fecha: string | null }[]) {
      if (p.fecha) fechaByProgram.set(p.id, p.fecha);
    }
  }
  const unprogrammed = rest.filter((s) => !s.programa_id || !fechaByProgram.has(s.programa_id));
  for (const s of rest) {
    const fecha = s.programa_id ? fechaByProgram.get(s.programa_id) : undefined;
    if (!fecha) continue;
    const d = new Date(`${fecha}T00:00:00Z`);
    const day = d < today ? workday : d;
    days.push(isBusinessDay(day) ? day : addBusinessDays(day, 1));
  }

  let ahead = 0;
  if (unprogrammed.length > 0) {
    const est = await queueEstimate(supabase, sellos, unprogrammed, nextDay);
    ahead = est.ahead;
    days.push(est.from, est.to);
  }

  const sorted = days.sort((a, b) => a.getTime() - b.getTime());
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const kind: ProductionEta['kind'] =
    unprogrammed.length > 0 ? 'estimado' : rest.length > 0 ? 'programado' : 'en_maquina';
  return {
    kind,
    machiningFrom: iso(first),
    machiningTo: iso(last),
    readyBy: iso(addBusinessDays(last, 1)),
    ahead,
    ...(waitingIds ? { waiting: waitingIds } : {}),
  };
}

/** Cola de la máquina para los sellos del pedido que todavía no tienen programa. */
async function queueEstimate(
  supabase: SupabaseClient,
  sellos: EtaSello[],
  pending: EtaSello[],
  nextDay: Date
): Promise<{ from: Date; to: Date; ahead: number }> {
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
  return { from, to: addBusinessDays(from, 1), ahead };
}
