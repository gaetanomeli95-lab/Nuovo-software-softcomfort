import type { DatiDDT } from '@/features/selling-bills/DocumentoTrasporto';
import type { Deposit, SellingBill, SellingBillItem, SellingBillStatus } from '@/types/domain';
import { ETICHETTA_METODO, type Acconto, type RigaVendita, type StatoVendita, type VenditaRiepilogo } from '@/nuovo/vendite';

/**
 * Le stampe "Documento vendita" e "Bolla" sono quelle già scelte da Soft Comfort
 * (src/features/selling-bills). Qui convertiamo i dati del nuovo gestionale nel
 * formato che quelle stampe si aspettano, così il foglio resta identico.
 */
const STATO_LEGACY: Record<StatoVendita, string> = {
  da_ordinare: 'Da Ordinare',
  ordinato: 'Ordinato',
  pronta: 'Pronta',
  consegnata: 'Consegnata',
  chiusa: 'Chiusa',
  annullata: 'Annullata',
};

/** Formato riga compatibile con getSellingItemView: "Art. CODICE · Descrizione · Q.tà N". */
export function nomeRigaStampa(r: Pick<RigaVendita, 'codice' | 'descrizione' | 'quantita'>): string {
  const parti: string[] = [];
  if (r.codice) parti.push(`Art. ${r.codice}`);
  parti.push(r.descrizione.replace(/·/g, '-'));
  if (r.quantita > 1) parti.push(`Q.tà ${r.quantita}`);
  return parti.join(' · ');
}

export function venditaPerStampa(v: VenditaRiepilogo, righe: RigaVendita[], acconti: Acconto[]): SellingBill {
  const items: SellingBillItem[] = righe.map((r) => ({
    uuid: r.id,
    name: nomeRigaStampa(r),
    price: Math.round(r.quantita * Number(r.prezzo_unitario) * 100) / 100,
    company: r.aziende?.nome ?? '',
    ordered: r.ordinato,
    arrived: r.arrivato,
    delivered: r.consegnato,
  }));

  // Sul foglio del cliente ogni pagamento registrato è un pagamento ricevuto:
  // il rosso/verde è un controllo interno di Ester, non riguarda il cliente.
  const deposits: Deposit[] = acconti.map((a) => ({
    uuid: a.id,
    date: a.data,
    seller: '',
    method: ETICHETTA_METODO[a.metodo] ?? a.metodo,
    amount: Number(a.importo),
    collected: true,
  }));

  const itemsPrice = items.reduce((t, i) => t + i.price, 0);

  return {
    uuid: v.id,
    date: v.data,
    seller: v.venditore_nome ?? '',
    client: v.cliente_nome,
    address: [v.indirizzo_consegna, v.citta_consegna].filter(Boolean).join(', '),
    phone: v.cliente_telefono ?? '',
    status: STATO_LEGACY[v.stato] as SellingBillStatus,
    delivered: v.stato === 'consegnata' || v.stato === 'chiusa',
    items,
    transport: Number(v.trasporto),
    itemsPrice: Math.round(itemsPrice * 100) / 100,
    totalPrice: Number(v.totale),
    settlement: 0,
    assistance: false,
    notes: v.note ?? '',
    deposits,
    provision: null,
  };
}

/** Dati per il Documento di trasporto: nessun prezzo, solo cosa si consegna e dove. */
export function ddtPerStampa(v: VenditaRiepilogo, righe: RigaVendita[]): DatiDDT {
  return {
    numero: v.numero,
    data: v.data,
    sedePartenza: v.sede_nome,
    cliente: v.cliente_nome,
    telefono: v.cliente_telefono ?? '',
    indirizzo: v.indirizzo_consegna ?? '',
    citta: v.citta_consegna ?? '',
    piano: v.piano,
    ascensore: v.ascensore,
    autoscala: v.autoscala,
    dataConsegna: v.data_consegna_prevista,
    oraConsegna: v.ora_consegna,
    trasportoMittente: Number(v.trasporto) > 0,
    note: [v.note, v.note_logistica].filter((t) => t && t.trim()).join(' · '),
    righe: righe.map((r) => ({
      id: r.id,
      codice: r.codice,
      descrizione: r.descrizione,
      azienda: r.aziende?.nome ?? '',
      quantita: r.quantita,
    })),
  };
}
