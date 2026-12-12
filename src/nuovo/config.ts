/** Configurazione del nuovo gestionale, separata dal client Supabase per non appesantire la demo. */
export const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
export const SUPABASE_CHIAVE_PUBBLICA = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
export const SUPABASE_ATTIVO = SUPABASE_URL.length > 0 && SUPABASE_CHIAVE_PUBBLICA.length > 0;
