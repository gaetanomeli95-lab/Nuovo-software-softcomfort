import type { Ubicazione } from '@/nuovo/dati';

export type Origine = 'magazzino' | 'da_ordinare' | 'expo';

export interface RigaBozza {
  chiave: string;
  origine: Origine;
  articoloId: string | null;
  codice: string;
  descrizione: string;
  aziendaId: string;
  quantita: string;
  prezzo: string;
  /** Pezzi disponibili al momento della scelta (solo magazzino/expo). */
  disponibili: number | null;
}

export const ETICHETTA_ORIGINE: Record<Origine, string> = {
  magazzino: 'Dal magazzino',
  da_ordinare: 'Da ordinare',
  expo: 'Expo',
};

export function ubicazioneDi(origine: Origine): Ubicazione | null {
  return origine === 'da_ordinare' ? null : origine;
}

export function numero(v: string): number {
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function quantitaRiga(r: RigaBozza): number {
  return Math.max(1, Math.floor(numero(r.quantita) || 1));
}

export function totaliBozza(righe: RigaBozza[], trasporto: string, acconto: string) {
  const merce = righe.reduce((t, r) => t + quantitaRiga(r) * Math.max(0, numero(r.prezzo)), 0);
  const totale = merce + Math.max(0, numero(trasporto));
  const anticipo = Math.min(Math.max(0, numero(acconto)), totale);
  return {
    merce,
    totale,
    acconto: anticipo,
    residuo: Math.max(0, totale - anticipo),
    pronti: righe.filter((r) => r.origine !== 'da_ordinare').length,
    daOrdinare: righe.filter((r) => r.origine === 'da_ordinare').length,
  };
}

/** Cosa manca per poter salvare; lista vuota = si può salvare. */
export function problemiBozza(clienteId: string | null, righe: RigaBozza[], sedeMancante = false, consegna?: { piano: string; autoscala: boolean | null }): string[] {
  const problemi: string[] = [];
  if (sedeMancante) problemi.push('Scegli la sede della vendita');
  if (consegna && !consegna.piano.trim()) problemi.push('Indica il piano (es. Piano terra)');
  if (consegna && consegna.autoscala === null) problemi.push('Indica se serve l’autoscala (Sì/No)');
  if (!clienteId) problemi.push('Scegli o crea il cliente');
  if (righe.length === 0) problemi.push('Aggiungi almeno un articolo');
  righe.forEach((r, i) => {
    const n = `Articolo ${i + 1}`;
    if (!r.descrizione.trim()) problemi.push(`${n}: manca la descrizione`);
    if (!r.aziendaId) problemi.push(`${n}: manca l’azienda`);
    if (r.origine !== 'da_ordinare' && !r.articoloId) problemi.push(`${n}: scegli la merce`);
    if (r.disponibili !== null && quantitaRiga(r) > r.disponibili) {
      problemi.push(`${n}: disponibili solo ${r.disponibili}`);
    }
    if (numero(r.prezzo) < 0) problemi.push(`${n}: prezzo non valido`);
  });
  return problemi;
}

export function payloadVendita(dati: {
  clienteId: string;
  sedeId?: string | null;
  righe: RigaBozza[];
  consegna: { indirizzo: string; citta: string; piano: string; ascensore: boolean | null; autoscala?: boolean | null; note: string };
  trasporto: string;
  acconto: { importo: string; metodo: string; note: string };
}) {
  const importo = numero(dati.acconto.importo);
  return {
    cliente_id: dati.clienteId,
    sede_id: dati.sedeId || null,
    indirizzo_consegna: dati.consegna.indirizzo,
    citta_consegna: dati.consegna.citta,
    piano: dati.consegna.piano,
    ascensore: dati.consegna.ascensore,
    autoscala: dati.consegna.autoscala ?? null,
    note: dati.consegna.note,
    trasporto: Math.max(0, numero(dati.trasporto)),
    righe: dati.righe.map((r) => ({
      origine: r.origine,
      articolo_id: r.articoloId,
      codice: r.codice.trim() || null,
      descrizione: r.descrizione.trim(),
      azienda_id: r.aziendaId,
      quantita: quantitaRiga(r),
      prezzo_unitario: Math.max(0, numero(r.prezzo)),
    })),
    acconto: importo > 0 ? { importo, metodo: dati.acconto.metodo, note: dati.acconto.note } : null,
  };
}
