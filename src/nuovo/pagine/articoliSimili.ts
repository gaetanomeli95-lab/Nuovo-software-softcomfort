import type { Articolo } from '@/nuovo/dati';
import type { RigaBozza } from './venditaBozza';

export function normalizzaArticolo(t: string | null | undefined) {
  return (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function distanza(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) next.push(Math.min(next[j] + 1, prev[j + 1] + 1, prev[j] + (a[i] === b[j] ? 0 : 1)));
    prev = next;
  }
  return prev[b.length];
}

export function somiglianzaArticolo(r: Pick<RigaBozza, 'descrizione' | 'codice'>, a: Articolo): number {
  const x = normalizzaArticolo(r.descrizione), y = normalizzaArticolo(a.descrizione);
  const codice = normalizzaArticolo(r.codice).replace(/ /g, ''), codiceA = normalizzaArticolo(a.codice).replace(/ /g, '');
  if (codice && codiceA && codice === codiceA) return 100;
  if (x.length < 3 || y.length < 3) return 0;
  if (x === y) return 95;
  if (x.length >= 5 && (y.includes(x) || (y.length >= 5 && x.includes(y)))) return 80;
  const parole = new Set(x.split(' ').filter(p => p.length >= 3)), altre = new Set(y.split(' ').filter(p => p.length >= 3));
  const comuni = [...parole].filter(p => altre.has(p)).length;
  if (comuni >= 2 && comuni / Math.max(parole.size, altre.size) >= 0.6) return 65;
  if (Math.min(x.length, y.length) >= 5 && Math.abs(x.length - y.length) <= 2 && distanza(x, y) <= (x.length >= 10 ? 2 : 1)) return 60;
  return 0;
}
export function cercaArticoliSimili(r: RigaBozza, articoli: Articolo[], scelti: Set<string>) {
  if (r.origine !== 'da_ordinare') return [];
  return articoli.filter(a => a.attivo && a.ubicazione === 'magazzino' && a.quantita > 0 && !scelti.has(a.id))
    .map(a => ({ a, punteggio: somiglianzaArticolo(r, a) }))
    .filter(x => x.punteggio > 0)
    .sort((x, y) => y.punteggio - x.punteggio || Number(y.a.azienda_id === r.aziendaId) - Number(x.a.azienda_id === r.aziendaId))
    .slice(0, 5).map(x => x.a);
}
export function chiaveVerificaArticolo(r: RigaBozza) {
  return JSON.stringify([r.descrizione, r.codice, r.aziendaId, r.quantita]);
}
