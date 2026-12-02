/**
 * Revisa en Openpay las órdenes web sin pagar y guarda en cada una los intentos
 * rechazados (pago_error_codigo / pago_error_mensaje).
 *
 * Hace falta porque el cliente al que le rechazan la tarjeta suele quedarse en la
 * página de Openpay y cerrar: la web no se entera sola.
 *
 * Ejecutar: npm run openpay:rechazos            (últimos 60 días)
 *           npm run openpay:rechazos -- 120     (últimos 120 días)
 */
import fs from 'fs';
import { createClient } from '@supabase/supabase-js';
import { getOpenpayPaymentAttempts, summarizeOpenpayFailedAttempts } from '../src/lib/openpayArgentina';

for (const file of ['.env', '.env.local']) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const days = Number(process.argv[2]) > 0 ? Number(process.argv[2]) : 60;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
// El script no usa tiempo real; en Node 20 (sin WebSocket nativo) supabase-js
// falla al crear el cliente si no recibe un transporte, así que se le pasa uno vacío.
class NoWebSocket {}
const supabase = createClient(url, key, {
  auth: { persistSession: false },
  realtime: { transport: NoWebSocket as never },
});

async function main() {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('ordenes')
    .select('id, openpay_order_id, created_at')
    .eq('metodo_pago', 'Openpay')
    .neq('estado_pago_web', 'pagado')
    .not('openpay_order_id', 'is', null)
    .gte('created_at', since)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as { id: string; openpay_order_id: string; created_at: string }[];
  let conRechazo = 0;
  for (const row of rows) {
    const fecha = row.created_at.slice(0, 10);
    try {
      const summary = summarizeOpenpayFailedAttempts(
        await getOpenpayPaymentAttempts(row.openpay_order_id)
      );
      if (!summary) {
        console.log(`${fecha} ${row.id.slice(0, 8)}  sin intentos fallidos`);
        continue;
      }
      conRechazo++;
      const { error: upErr } = await supabase
        .from('ordenes')
        .update({ pago_error_codigo: summary.codigo, pago_error_mensaje: summary.mensaje })
        .eq('id', row.id)
        .neq('estado_pago_web', 'pagado');
      if (upErr) throw new Error(upErr.message);
      console.log(`${fecha} ${row.id.slice(0, 8)}  ${summary.mensaje}`);
    } catch (e) {
      console.error(`${fecha} ${row.id.slice(0, 8)}  ERROR: ${e instanceof Error ? e.message : e}`);
    }
  }
  console.log(`\n${rows.length} órdenes revisadas, ${conRechazo} con intentos rechazados (últimos ${days} días).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
