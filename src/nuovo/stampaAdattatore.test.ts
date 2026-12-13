import { describe, expect, it } from 'vitest';
import { getPaymentSummary } from '@/features/selling-bills/paymentStatus';
import { getSellingItemView } from '@/features/selling-bills/sellingItemView';
import { ddtPerStampa, nomeRigaStampa, venditaPerStampa } from './stampaAdattatore';
import type { Acconto, RigaVendita, VenditaRiepilogo } from './vendite';

const vendita = {
  id: 'v1', numero: '2027-0001', data: '2027-01-08', sede_nome: 'Bagheria', venditore_nome: 'Virginia',
  cliente_nome: 'Rossi', cliente_telefono: '333', indirizzo_consegna: 'Via Roma 1', citta_consegna: 'Bagheria',
  note: 'Citofono', trasporto: 80, sconto: 0, stato: 'da_ordinare', totale: 3170, residuo: 2370,
} as unknown as VenditaRiepilogo;
const righe = [
  { id: 'r1', codice: 'K-1', descrizione: 'Cucina ALP', quantita: 1, prezzo_unitario: 2400, aziende: { nome: 'ALP' }, ordinato: false, arrivato: false, consegnato: false },
  { id: 'r2', codice: null, descrizione: 'Sedia', quantita: 2, prezzo_unitario: 345, aziende: { nome: 'Frappi' }, ordinato: false, arrivato: false, consegnato: false },
] as unknown as RigaVendita[];
const acconti = [
  { id: 'a1', importo: 500, metodo: 'contanti', data: '2027-01-08', stato: 'incassato' },
  { id: 'a2', importo: 300, metodo: 'pos', data: '2027-01-10', stato: 'da_incassare' },
] as unknown as Acconto[];

describe('stampa con il modello scelto', () => {
  it('“A saldo” sul foglio coincide con il residuo (contano anche gli acconti rossi)', () => {
    const bill = venditaPerStampa(vendita, righe, acconti);
    expect(getPaymentSummary(bill).balance).toBe(2370);
    expect(getPaymentSummary(bill).paidTotal).toBe(800);
    expect(bill.itemsPrice).toBe(3090);
  });

  it('le righe si leggono con codice, quantità e prezzo unitario giusti', () => {
    const bill = venditaPerStampa(vendita, righe, acconti);
    expect(getSellingItemView(bill.items[0])).toMatchObject({ code: 'K-1', description: 'Cucina ALP', quantity: 1, unitPrice: 2400 });
    expect(getSellingItemView(bill.items[1])).toMatchObject({ code: '', description: 'Sedia', quantity: 2, unitPrice: 345, lineTotal: 690 });
    expect(bill.items[1].company).toBe('Frappi');
  });

  it('una descrizione con il punto centrale non rompe la riga', () => {
    expect(nomeRigaStampa({ codice: null, descrizione: 'Divano · 3 posti', quantita: 1 })).toBe('Divano - 3 posti');
  });
});

describe('documento di trasporto (DDT)', () => {
  it('non contiene prezzi, totali o acconti: solo beni, quantità e destinazione', () => {
    const d = ddtPerStampa(vendita, righe);
    const testo = JSON.stringify(d);
    expect(testo).not.toMatch(/2400|345|3170|2370|prezzo|totale|residuo/i);
    expect(d.righe).toEqual([
      { id: 'r1', codice: 'K-1', descrizione: 'Cucina ALP', azienda: 'ALP', quantita: 1 },
      { id: 'r2', codice: null, descrizione: 'Sedia', azienda: 'Frappi', quantita: 2 },
    ]);
    expect(d).toMatchObject({ numero: '2027-0001', cliente: 'Rossi', indirizzo: 'Via Roma 1', sedePartenza: 'Bagheria', trasportoMittente: true });
  });
});
