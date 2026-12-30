import { euro } from '@/nuovo/dati';
import { ETICHETTA_METODO, ETICHETTA_STATO } from '@/nuovo/vendite';

export const CAMPI: Record<string, string> = {
  importo: 'Importo', metodo: 'Modalità', data: 'Data', stato: 'Stato', note: 'Note', quantita: 'Quantità',
  prezzo_unitario: 'Prezzo', prezzo_vendita: 'Prezzo vendita', descrizione: 'Descrizione', codice: 'Codice',
  trasporto: 'Trasporto', sconto: 'Sconto', indirizzo_consegna: 'Indirizzo consegna', citta_consegna: 'Città consegna',
  piano: 'Piano', ascensore: 'Ascensore', autoscala: 'Autoscala', ordinato: 'Ordinato', arrivato: 'Arrivato',
  consegnato: 'Consegnato', data_consegna_prevista: 'Consegna prevista', ora_consegna: 'Ora consegna',
  note_logistica: 'Note logistica', nome: 'Nome', telefono: 'Telefono', indirizzo: 'Indirizzo', citta: 'Città',
  livello: 'Livello', attivo: 'Attivo', sede_id: 'Sede', numero: 'Numero', posizione: 'Posizione',
};
const NASCOSTI = new Set(['id', 'created_at', 'updated_at', 'registrato_il', 'incassato_il', 'incassato_da', 'registrato_da',
  'vendita_id', 'articolo_id', 'azienda_id', 'cliente_id', 'venditore_id', 'creato_da', 'caricato_da', 'percorso',
  'ordinato_il', 'arrivato_il', 'consegnato_il', 'chiuso_il']);
const IMPORTI = new Set(['importo', 'prezzo_unitario', 'prezzo_vendita', 'trasporto', 'sconto']);

function valore(campo: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'sì' : 'no';
  if (IMPORTI.has(campo)) return euro(Number(v));
  if (campo === 'metodo') return ETICHETTA_METODO[String(v)] ?? String(v);
  if (campo === 'stato') return (ETICHETTA_STATO as Record<string, string>)[String(v)] ?? (v === 'incassato' ? 'Incassato (verde)' : v === 'da_incassare' ? 'Da incassare (rosso)' : v === 'liberato' ? 'Impegno tolto' : v === 'venduto' ? 'Venduto' : v === 'attivo' ? 'Impegnato' : String(v));
  return String(v);
}

/** Descrizione leggibile della modifica: "Importo: 400,00 € → 300,00 €". */
export function descriviModifica(v: { azione: 'insert' | 'update' | 'delete'; prima: Record<string, unknown> | null; dopo: Record<string, unknown> | null }): string[] {
  const righe: string[] = [];
  if (v.azione === 'update' && v.prima && v.dopo) {
    for (const campo of Object.keys(v.dopo)) {
      if (NASCOSTI.has(campo)) continue;
      righe.push(`${CAMPI[campo] ?? campo}: ${valore(campo, v.prima[campo])} → ${valore(campo, v.dopo[campo])}`);
    }
  } else {
    const d = (v.azione === 'delete' ? v.prima : v.dopo) ?? {};
    for (const campo of ['numero', 'descrizione', 'nome', 'importo', 'metodo', 'quantita', 'prezzo_unitario', 'stato']) {
      if (campo in d && d[campo] !== null) righe.push(`${CAMPI[campo] ?? campo}: ${valore(campo, d[campo])}`);
    }
  }
  return righe;
}

