/**
 * Cliente Supabase con service role — SOLO para uso server-side (API routes,
 * route handlers, Server Components/Actions). Nunca importar desde código que
 * corra en el navegador.
 *
 * Bypassa RLS, así que las API deben validar inputs y autorización propias.
 *
 * Variables requeridas:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      '[supabase/admin] Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el entorno.'
    );
  }

  cachedClient = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'X-Client-Info': 'alcohn-web-admin',
      },
    },
  });

  return cachedClient;
}

let noStoreClient: SupabaseClient | null = null;

/**
 * Igual que `getSupabaseAdmin`, pero sus lecturas nunca quedan en la caché de datos de Next
 * (que guarda los `fetch` GET de las rutas GET y de las páginas aunque sean dinámicas). Para lo
 * que tiene que estar al día siempre, como el estado de un pedido.
 */
export function getSupabaseAdminNoStore(): SupabaseClient {
  if (noStoreClient) return noStoreClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('[supabase/admin] Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el entorno.');
  }
  noStoreClient = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      headers: { 'X-Client-Info': 'alcohn-web-admin' },
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  });
  return noStoreClient;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}
