import {
  FilePlus2,
  History,
  Home,
  Landmark,
  Package,
  PieChart,
  ReceiptText,
  Truck,
  UserCog,
  Users,
  Building2,
  type LucideIcon,
} from 'lucide-react';

export type Livello = 1 | 2 | 3;

export const NOME_LIVELLO: Record<Livello, string> = {
  1: 'Vendita',
  2: 'Logistica',
  3: 'Amministrazione',
};

export interface VoceMenu {
  to: string;
  label: string;
  descrizione: string;
  icona: LucideIcon;
  livelloMinimo: Livello;
}

export interface SezioneMenu {
  titolo: string;
  voci: VoceMenu[];
}

/**
 * Menu per livello. È solo comodità: la sicurezza vera la fanno le regole del
 * database (supabase/migrations). Un livello 1 che apre a mano un indirizzo del
 * livello 3 non riceve comunque dati.
 */
export const SEZIONI_MENU: SezioneMenu[] = [
  {
    titolo: 'Vendita',
    voci: [
      { to: '/', label: 'Inizio', descrizione: 'Le cose da fare oggi.', icona: Home, livelloMinimo: 1 },
      { to: '/vendite/nuova', label: 'Nuova vendita', descrizione: 'Magazzino, da ordinare o expo, con acconto.', icona: FilePlus2, livelloMinimo: 1 },
      { to: '/vendite', label: 'Vendite', descrizione: 'Cerca una vendita e vedi quanto resta da saldare.', icona: ReceiptText, livelloMinimo: 1 },
      { to: '/clienti', label: 'Clienti', descrizione: 'Anagrafica clienti.', icona: Users, livelloMinimo: 1 },
    ],
  },
  {
    titolo: 'Logistica',
    voci: [
      { to: '/logistica', label: 'Ordini e consegne', descrizione: 'Da ordinare, arrivi, venduto da consegnare.', icona: Truck, livelloMinimo: 2 },
      { to: '/magazzino', label: 'Magazzino ed expo', descrizione: 'Giacenze e pezzi in esposizione.', icona: Package, livelloMinimo: 2 },
      { to: '/aziende', label: 'Aziende', descrizione: 'Cataloghi e fornitori.', icona: Building2, livelloMinimo: 2 },
    ],
  },
  {
    titolo: 'Amministrazione',
    voci: [
      { to: '/incassi', label: 'Acconti da confermare', descrizione: 'Metti in verde gli acconti ricevuti.', icona: Landmark, livelloMinimo: 3 },
      { to: '/riepiloghi', label: 'Riepiloghi', descrizione: 'Fatturato, incassi e andamento.', icona: PieChart, livelloMinimo: 3 },
      { to: '/registro', label: 'Registro modifiche', descrizione: 'Chi ha cambiato cosa e quando.', icona: History, livelloMinimo: 3 },
      { to: '/utenti', label: 'Utenti e sedi', descrizione: 'Account, livelli e sedi.', icona: UserCog, livelloMinimo: 3 },
    ],
  },
];

export function sezioniPerLivello(livello: Livello): SezioneMenu[] {
  return SEZIONI_MENU
    .map((s) => ({ ...s, voci: s.voci.filter((v) => livello >= v.livelloMinimo) }))
    .filter((s) => s.voci.length > 0);
}

export function livelloMinimoPer(percorso: string): Livello {
  const voci = SEZIONI_MENU.flatMap((s) => s.voci);
  const esatta = voci.find((v) => v.to === percorso);
  if (esatta) return esatta.livelloMinimo;
  // Pagine di dettaglio: vale la voce con il prefisso più lungo (es. /vendite/123 → /vendite).
  const prefisso = voci
    .filter((v) => v.to !== '/' && percorso.startsWith(v.to + '/'))
    .sort((a, b) => b.to.length - a.to.length)[0];
  return prefisso?.livelloMinimo ?? 1;
}
