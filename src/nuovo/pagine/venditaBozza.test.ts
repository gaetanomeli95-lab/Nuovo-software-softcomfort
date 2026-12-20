import { describe, expect, it } from 'vitest';
import { payloadVendita, problemiBozza, totaliBozza, type RigaBozza } from './venditaBozza';

const riga = (p: Partial<RigaBozza>): RigaBozza => ({
  chiave: Math.random().toString(),
  origine: 'da_ordinare',
  articoloId: null,
  codice: '',
  descrizione: 'Cucina',
  aziendaId: 'az1',
  quantita: '1',
  prezzo: '1000',
  disponibili: null,
  ...p,
});

describe('bozza nuova vendita', () => {
  it('calcola totale, acconto e residuo', () => {
    const t = totaliBozza([riga({ prezzo: '1000' }), riga({ origine: 'magazzino', articoloId: 'a', quantita: '2', prezzo: '250,50' })], '50', '300');
    expect(t.merce).toBe(1501);
    expect(t.totale).toBe(1551);
    expect(t.residuo).toBe(1251);
    expect(t.pronti).toBe(1);
    expect(t.daOrdinare).toBe(1);
  });

  it('non accetta un acconto più alto del totale', () => {
    expect(totaliBozza([riga({ prezzo: '100' })], '0', '500').residuo).toBe(0);
  });

  it('segnala cosa manca prima di salvare', () => {
    const p = problemiBozza(null, [riga({ aziendaId: '' }), riga({ origine: 'expo', articoloId: null }), riga({ origine: 'magazzino', articoloId: 'a', quantita: '3', disponibili: 1 })]);
    expect(p).toContain('Scegli o crea il cliente');
    expect(p).toContain('Articolo 1: manca l’azienda');
    expect(p).toContain('Articolo 2: scegli la merce');
    expect(p).toContain('Articolo 3: disponibili solo 1');
    expect(problemiBozza('c1', [riga({})])).toEqual([]);
    expect(problemiBozza('c1', [riga({})], true)).toEqual(['Scegli la sede della vendita']);
  });

  it('richiede piano e autoscala prima di salvare', () => {
    expect(problemiBozza('c1', [riga({})], false, { piano: ' ', autoscala: null })).toHaveLength(2);
    expect(problemiBozza('c1', [riga({})], false, { piano: 'Terra', autoscala: false })).toEqual([]);
  });

  it('prepara i dati per il database senza acconto se è zero', () => {
    const d = payloadVendita({
      clienteId: 'c1',
      righe: [riga({ quantita: '0', prezzo: '99.9' })],
      consegna: { indirizzo: 'Via Roma 1', citta: 'Bagheria', piano: '2', ascensore: true, note: '' },
      trasporto: '',
      acconto: { importo: '', metodo: 'contanti', note: '' },
    });
    expect(d.righe[0]).toMatchObject({ quantita: 1, prezzo_unitario: 99.9, azienda_id: 'az1' });
    expect(d.acconto).toBeNull();
    expect(d.trasporto).toBe(0);
  });
});
