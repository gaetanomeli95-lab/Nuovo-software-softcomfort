import { strToU8, zipSync, type Zippable } from 'fflate';
import { db } from '@/nuovo/supabase';

/**
 * Copia di riserva completa, scaricata sul PC: tutte le tabelle (JSON, per poter
 * ripristinare) + le principali in CSV (apribili con Excel) + tutti gli allegati.
 * Non dipende da Supabase: se un giorno il server avesse un problema, i dati sono qui.
 */
export const TABELLE = [
  'sedi', 'profili', 'clienti', 'aziende', 'articoli', 'articoli_costi',
  'vendite', 'vendita_righe', 'acconti', 'vendita_note', 'vendita_allegati', 'impegni', 'registro_modifiche',
] as const;

const CSV: Record<string, string> = {
  vendite_riepilogo: 'Vendite (riepilogo)',
  clienti: 'Clienti',
  acconti: 'Acconti',
};

type Riga = Record<string, unknown>;

async function leggiTutto(tabella: string): Promise<Riga[]> {
  const pagina = 1000;
  const righe: Riga[] = [];
  // Ordine fisso: senza, leggendo a pagine oltre le 1000 righe qualcuna può saltare o ripetersi.
  const chiave = tabella === 'articoli_costi' ? 'articolo_id' : 'id';
  for (let da = 0; ; da += pagina) {
    const { data, error } = await db().from(tabella).select('*').order(chiave).range(da, da + pagina - 1);
    if (error) throw new Error(`Lettura di ${tabella} non riuscita`);
    righe.push(...((data ?? []) as Riga[]));
    if (!data || data.length < pagina) return righe;
  }
}

/** CSV con ";" e intestazione BOM: si apre direttamente in Excel italiano. */
export function inCsv(righe: Riga[]): string {
  if (righe.length === 0) return '﻿';
  const colonne = Object.keys(righe[0]);
  const cella = (v: unknown) => {
    if (v === null || v === undefined) return '';
    const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '﻿' + [colonne.join(';'), ...righe.map((r) => colonne.map((c) => cella(r[c])).join(';'))].join('\r\n');
}

export async function preparaCopiaRiserva(avanzamento: (testo: string) => void): Promise<{ file: Blob; nome: string; allegatiMancanti: number }> {
  const zip: Zippable = {};
  const oggi = new Date().toISOString().slice(0, 10);

  for (const t of TABELLE) {
    avanzamento(`Dati: ${t}…`);
    zip[`dati/${t}.json`] = strToU8(JSON.stringify(await leggiTutto(t), null, 1));
  }
  for (const [t, nome] of Object.entries(CSV)) {
    avanzamento(`Excel: ${nome}…`);
    zip[`excel/${nome}.csv`] = strToU8(inCsv(await leggiTutto(t)));
  }

  const allegati = (await leggiTutto('vendita_allegati')) as { percorso: string }[];
  let mancanti = 0;
  for (let i = 0; i < allegati.length; i++) {
    avanzamento(`Allegati: ${i + 1} di ${allegati.length}…`);
    const { data, error } = await db().storage.from('allegati').download(allegati[i].percorso);
    if (error || !data) {
      mancanti++;
      continue;
    }
    zip[`allegati/${allegati[i].percorso}`] = [new Uint8Array(await data.arrayBuffer()), { level: 0 }];
  }

  zip['LEGGIMI.txt'] = strToU8(
    [
      `Copia di riserva del gestionale Soft Comfort — ${new Date().toLocaleString('it-IT')}`,
      '',
      'excel/     tabelle principali da aprire con Excel',
      'dati/      tutte le tabelle complete (servono per ripristinare il gestionale)',
      'allegati/  i file caricati sulle vendite, divisi per vendita',
      '',
      'Contiene dati dei clienti: conservala su un PC o una chiavetta protetti, non mandarla via email o chat.',
      mancanti ? `ATTENZIONE: ${mancanti} allegati non si sono potuti scaricare.` : '',
    ].join('\r\n'),
  );

  avanzamento('Compressione…');
  const dati = zipSync(zip, { level: 6 });
  return { file: new Blob([dati], { type: 'application/zip' }), nome: `copia-softcomfort-${oggi}.zip`, allegatiMancanti: mancanti };
}
