import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Collegamento al backend Supabase del nuovo gestionale.
 *
 * URL e chiave "publishable" sono pubblici per natura (finiscono comunque nel
 * programma che gira nel browser): la sicurezza la fanno le regole del database.
 * Le chiavi segrete (service role, token Telegram) non vanno MAI qui.
 */
import { SUPABASE_ATTIVO, SUPABASE_CHIAVE_PUBBLICA, SUPABASE_URL } from './config';

export const supabase: SupabaseClient | null = SUPABASE_ATTIVO
  ? createClient(SUPABASE_URL, SUPABASE_CHIAVE_PUBBLICA, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function db(): SupabaseClient {
  if (!supabase) throw new Error('Supabase non è configurato (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).');
  return supabase;
}
