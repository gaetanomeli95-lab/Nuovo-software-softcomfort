/** Calcoli dei riepiloghi economici (livello 3). Funzioni pure, provate in riepiloghi.test.ts. */

export interface IncassoPerRiepilogo {
  importo: number;
  metodo: string;
  data: string;
  stato: 'da_incassare' | 'incassato';
  sede: string;
}

export interface VenditaPerRiepilogo {
  data: string;
  stato: string;
  totale: number;
  residuo: number;
  sede_nome: string;
  venditore_nome: string | null;
}

export type Periodo = 'oggi' | 'settimana' | 'mese' | 'mese_scorso' | 'anno' | 'personalizzato';

function iso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Intervallo [dal, al] incluso, in date locali (yyyy-mm-dd). */
export function intervallo(periodo: Periodo, oggi = new Date(), personalizzato?: { dal: string; al: string }): { dal: string; al: string } {
  const g = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  switch (periodo) {
    case 'oggi':
      return { dal: iso(g), al: iso(g) };
    case 'settimana': {
      const lun = new Date(g);
      lun.setDate(g.getDate() - ((g.getDay() + 6) % 7));
      return { dal: iso(lun), al: iso(g) };
    }
    case 'mese':
      return { dal: iso(new Date(g.getFullYear(), g.getMonth(), 1)), al: iso(g) };
    case 'mese_scorso':
      return {
        dal: iso(new Date(g.getFullYear(), g.getMonth() - 1, 1)),
        al: iso(new Date(g.getFullYear(), g.getMonth(), 0)),
      };
    case 'anno':
      return { dal: iso(new Date(g.getFullYear(), 0, 1)), al: iso(g) };
    default:
      return personalizzato ?? { dal: iso(g), al: iso(g) };
  }
}

export function nelPeriodo(data: string, i: { dal: string; al: string }): boolean {
  const d = data.slice(0, 10);
  return d >= i.dal && d <= i.al;
}

function somma<T>(lista: T[], valore: (x: T) => number): number {
  return Math.round(lista.reduce((t, x) => t + valore(x), 0) * 100) / 100;
}

function raggruppa<T>(lista: T[], chiave: (x: T) => string, valore: (x: T) => number) {
  const m = new Map<string, { totale: number; numero: number }>();
  for (const x of lista) {
    const k = chiave(x);
    const v = m.get(k) ?? { totale: 0, numero: 0 };
    v.totale = Math.round((v.totale + valore(x)) * 100) / 100;
    v.numero += 1;
    m.set(k, v);
  }
  return [...m.entries()].map(([nome, v]) => ({ nome, ...v })).sort((a, b) => b.totale - a.totale);
}

export function calcolaRiepilogo(
  vendite: VenditaPerRiepilogo[],
  incassi: IncassoPerRiepilogo[],
  i: { dal: string; al: string },
) {
  const valide = vendite.filter((v) => v.stato !== 'annullata');
  const venditePeriodo = valide.filter((v) => nelPeriodo(v.data, i));
  const incassiPeriodo = incassi.filter((x) => nelPeriodo(x.data, i));
  const verdi = incassiPeriodo.filter((x) => x.stato === 'incassato');
  const rossi = incassiPeriodo.filter((x) => x.stato === 'da_incassare');

  return {
    venduto: somma(venditePeriodo, (v) => v.totale),
    numeroVendite: venditePeriodo.length,
    incassato: somma(verdi, (x) => x.importo),
    daVerificare: somma(rossi, (x) => x.importo),
    /** Quanto devono ancora i clienti su tutte le vendite non annullate (indipendente dal periodo). */
    creditiAperti: somma(valide, (v) => v.residuo),
    incassatoPerMetodo: raggruppa(verdi, (x) => x.metodo, (x) => x.importo),
    incassatoPerSede: raggruppa(verdi, (x) => x.sede, (x) => x.importo),
    vendutoPerSede: raggruppa(venditePeriodo, (v) => v.sede_nome, (v) => v.totale),
    vendutoPerVenditore: raggruppa(venditePeriodo, (v) => v.venditore_nome ?? '—', (v) => v.totale),
  };
}

/**
 * Il pagamento che porta il residuo a zero (in ordine di registrazione) è il "saldo".
 * Restituisce l'id di quel pagamento, oppure null se la vendita non è ancora saldata.
 */
export function idSaldo(totale: number, pagamenti: { id: string; importo: number }[]): string | null {
  let cumulato = 0;
  for (const p of pagamenti) {
    cumulato = Math.round((cumulato + Number(p.importo)) * 100) / 100;
    if (cumulato >= totale && totale > 0) return p.id;
  }
  return null;
}
