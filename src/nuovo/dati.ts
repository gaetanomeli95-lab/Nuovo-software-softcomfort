import { useQuery } from '@tanstack/react-query';
import { db } from '@/nuovo/supabase';

export interface Sede {
  id: string;
  nome: string;
}

export interface Azienda {
  id: string;
  nome: string;
  telefono: string | null;
  email: string | null;
  referente: string | null;
  note: string | null;
  attivo: boolean;
}

export type Ubicazione = 'magazzino' | 'expo';

export interface Articolo {
  id: string;
  codice: string | null;
  descrizione: string;
  azienda_id: string | null;
  ubicazione: Ubicazione;
  sede_id: string | null;
  posizione: string | null;
  quantita: number;
  prezzo_vendita: number | null;
  attivo: boolean;
}

export function useSedi() {
  return useQuery({
    queryKey: ['sedi'],
    queryFn: async () => {
      const { data, error } = await db().from('sedi').select('id, nome').order('nome');
      if (error) throw error;
      return data as Sede[];
    },
  });
}

export function useAziende() {
  return useQuery({
    queryKey: ['aziende'],
    queryFn: async () => {
      const { data, error } = await db()
        .from('aziende')
        .select('id, nome, telefono, email, referente, note, attivo')
        .order('nome');
      if (error) throw error;
      return data as Azienda[];
    },
  });
}

export function useArticoli() {
  return useQuery({
    queryKey: ['articoli'],
    queryFn: async () => {
      const { data, error } = await db()
        .from('articoli')
        .select('id, codice, descrizione, azienda_id, ubicazione, sede_id, posizione, quantita, prezzo_vendita, attivo')
        .eq('attivo', true)
        .order('descrizione');
      if (error) throw error;
      return data as Articolo[];
    },
  });
}

/** Messaggio leggibile per gli errori del database (doppioni, permessi, controlli). */
export function messaggioErrore(e: unknown, predefinito = 'Operazione non riuscita'): string {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return predefinito;
  if (err.code === '23505') return 'Esiste già un elemento con questo nome';
  if (err.code === '42501') return 'Il tuo livello di accesso non permette questa operazione';
  if (err.code === '23514' || err.code === 'P0002' || err.code === '22023') return err.message ?? predefinito;
  return predefinito;
}

export const SELECT_CLASSE =
  'h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

export function euro(valore: number | null | undefined): string {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(valore ?? 0);
}
