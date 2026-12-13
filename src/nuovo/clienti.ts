import { db } from '@/nuovo/supabase';

export interface Cliente {
  id: string;
  nome: string;
  telefono: string | null;
  telefono2: string | null;
  email: string | null;
  indirizzo: string | null;
  citta: string | null;
  cap: string | null;
  piano: string | null;
  ascensore: boolean | null;
  note: string | null;
  created_at: string;
}

export const CAMPI_CLIENTE = 'id, nome, telefono, telefono2, email, indirizzo, citta, cap, piano, ascensore, note, created_at';

/** Solo le cifre, senza prefisso +39/0039: "+39 345 049 4432" → "3450494432". */
export function soloCifreTelefono(t: string | null | undefined): string {
  const cifre = (t ?? '').replace(/\D/g, '');
  if (cifre.startsWith('0039')) return cifre.slice(4);
  if (cifre.startsWith('39') && cifre.length === 12) return cifre.slice(2);
  return cifre;
}

/** "  gaetano   MELI " → "gaetano meli" (per confrontare i nomi). */
export function normalizzaNome(n: string): string {
  return n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Lo stesso cliente scritto in modo diverso? Stesso telefono, oppure stesse parole nel nome (in qualsiasi ordine). */
export function sembraLoStesso(a: { nome: string; telefono?: string | null }, b: { nome: string; telefono?: string | null }): boolean {
  const ta = soloCifreTelefono(a.telefono);
  const tb = soloCifreTelefono(b.telefono);
  if (ta.length >= 6 && ta === tb) return true;
  const pa = normalizzaNome(a.nome).split(' ').filter(Boolean).sort().join(' ');
  const pb = normalizzaNome(b.nome).split(' ').filter(Boolean).sort().join(' ');
  return pa.length > 0 && pa === pb;
}

/** Clienti già presenti che potrebbero essere la stessa persona. */
export async function cercaClientiSimili(nome: string, telefono: string): Promise<Cliente[]> {
  const parole = normalizzaNome(nome).split(' ').filter((p) => p.length >= 3);
  const cifre = soloCifreTelefono(telefono);
  const filtri: string[] = [];
  if (parole[0]) filtri.push(`nome.ilike.%${parole[0]}%`);
  if (cifre.length >= 6) filtri.push(`telefono.ilike.%${cifre.slice(-6)}%`);
  if (!filtri.length) return [];
  const { data, error } = await db().from('clienti').select(CAMPI_CLIENTE).or(filtri.join(',')).limit(30);
  if (error) throw error;
  return ((data ?? []) as Cliente[]).filter((c) => sembraLoStesso({ nome, telefono }, c));
}
