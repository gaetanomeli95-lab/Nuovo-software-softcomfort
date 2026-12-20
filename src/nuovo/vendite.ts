import { useQuery } from '@tanstack/react-query';
import { db } from '@/nuovo/supabase';

export type StatoVendita = 'da_ordinare' | 'ordinato' | 'pronta' | 'consegnata' | 'chiusa' | 'annullata';
export type StatoAcconto = 'da_incassare' | 'incassato';

export interface VenditaRiepilogo {
  id: string;
  numero: string;
  data: string;
  sede_id: string;
  sede_nome: string;
  venditore_id: string;
  venditore_nome: string | null;
  cliente_id: string;
  cliente_nome: string;
  cliente_telefono: string | null;
  indirizzo_consegna: string | null;
  citta_consegna: string | null;
  piano: string | null;
  ascensore: boolean | null;
  autoscala: boolean | null;
  note: string | null;
  trasporto: number;
  sconto: number;
  stato: StatoVendita;
  data_consegna_prevista: string | null;
  ora_consegna: string | null;
  note_logistica: string | null;
  totale: number;
  acconti_versati: number;
  acconti_incassati: number;
  acconti_da_incassare: number;
  residuo: number;
  righe_da_ordinare: number;
  righe_totali: number;
  created_at: string;
}

export interface RigaVendita {
  id: string;
  posizione: number;
  origine: 'magazzino' | 'da_ordinare' | 'expo';
  codice: string | null;
  descrizione: string;
  azienda_id: string | null;
  quantita: number;
  prezzo_unitario: number;
  ordinato: boolean;
  ordinato_il: string | null;
  arrivato: boolean;
  arrivato_il: string | null;
  consegnato: boolean;
  consegnato_il: string | null;
  note_logistica: string | null;
  aziende: { nome: string } | null;
}

export interface Acconto {
  id: string;
  importo: number;
  metodo: string;
  data: string;
  stato: StatoAcconto;
  note: string | null;
  registrato_da: string | null;
  incassato_da: string | null;
  incassato_il: string | null;
}

export const ETICHETTA_STATO: Record<StatoVendita, string> = {
  da_ordinare: 'Da ordinare',
  ordinato: 'Ordinata',
  pronta: 'Pronta da consegnare',
  consegnata: 'Consegnata',
  chiusa: 'Chiusa',
  annullata: 'Annullata',
};

export const COLORE_STATO: Record<StatoVendita, string> = {
  da_ordinare: 'bg-amber-100 text-amber-900 border-amber-300',
  ordinato: 'bg-blue-100 text-blue-900 border-blue-300',
  pronta: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  consegnata: 'bg-zinc-100 text-zinc-800 border-zinc-300',
  chiusa: 'bg-zinc-200 text-zinc-700 border-zinc-300',
  annullata: 'bg-red-100 text-red-900 border-red-300',
};

export const ETICHETTA_METODO: Record<string, string> = {
  contanti: 'Contanti',
  pos: 'POS / carta',
  assegno: 'Assegno',
  bonifico: 'Bonifico',
  finanziamento: 'Finanziamento',
  altro: 'Altro',
};

export function dataBreve(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [a, m, g] = iso.slice(0, 10).split('-');
  return `${g}/${m}/${a}`;
}

export function useVendite() {
  return useQuery({
    queryKey: ['vendite'],
    queryFn: async () => {
      const elenco: VenditaRiepilogo[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await db().from('vendite_riepilogo').select('*').order('created_at', { ascending: false }).order('id').range(offset, offset + 499);
        if (error) throw error;
        elenco.push(...(data as VenditaRiepilogo[]));
        if (data.length < 500) break;
      }
      return elenco;
    },
  });
}

/** Indice di descrizioni/codici per la ricerca nella pagina vendite. */
export function useArticoliVendite() {
  return useQuery({
    queryKey: ['articoli-vendite'],
    queryFn: async () => {
      const elenco: { vendita_id: string; descrizione: string; codice: string | null }[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await db().from('vendita_righe').select('vendita_id, descrizione, codice').order('id').range(offset, offset + 499);
        if (error) throw error;
        elenco.push(...data);
        if (data.length < 500) break;
      }
      return elenco;
    },
  });
}
export function useVendita(id: string | undefined) {
  return useQuery({
    queryKey: ['vendita', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const [v, r, a] = await Promise.all([
        db().from('vendite_riepilogo').select('*').eq('id', id!).maybeSingle(),
        db().from('vendita_righe').select('*, aziende(nome)').eq('vendita_id', id!).order('posizione'),
        db().from('acconti').select('id, importo, metodo, data, stato, note, registrato_da, incassato_da, incassato_il').eq('vendita_id', id!).order('registrato_il'),
      ]);
      if (v.error) throw v.error;
      if (r.error) throw r.error;
      if (a.error) throw a.error;
      return {
        vendita: v.data as VenditaRiepilogo | null,
        righe: (r.data ?? []) as RigaVendita[],
        acconti: (a.data ?? []) as Acconto[],
      };
    },
  });
}
