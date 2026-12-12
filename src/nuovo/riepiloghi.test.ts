import { describe, expect, it } from 'vitest';
import { calcolaRiepilogo, idSaldo, intervallo } from './riepiloghi';

describe('periodi', () => {
  const oggi = new Date(2027, 2, 17); // mercoledì 17 marzo 2027
  it('calcola gli intervalli', () => {
    expect(intervallo('oggi', oggi)).toEqual({ dal: '2027-03-17', al: '2027-03-17' });
    expect(intervallo('settimana', oggi)).toEqual({ dal: '2027-03-15', al: '2027-03-17' });
    expect(intervallo('mese', oggi)).toEqual({ dal: '2027-03-01', al: '2027-03-17' });
    expect(intervallo('mese_scorso', oggi)).toEqual({ dal: '2027-02-01', al: '2027-02-28' });
    expect(intervallo('anno', oggi)).toEqual({ dal: '2027-01-01', al: '2027-03-17' });
  });
});

describe('riepilogo', () => {
  const i = { dal: '2027-03-01', al: '2027-03-31' };
  const vendite = [
    { data: '2027-03-02', stato: 'pronta', totale: 1000, residuo: 700, sede_nome: 'Bagheria', venditore_nome: 'Virginia' },
    { data: '2027-03-10', stato: 'annullata', totale: 5000, residuo: 5000, sede_nome: 'Bagheria', venditore_nome: 'Virginia' },
    { data: '2027-02-20', stato: 'consegnata', totale: 2000, residuo: 500, sede_nome: 'Corso dei mille', venditore_nome: 'Tiziana' },
  ];
  const incassi = [
    { importo: 300, metodo: 'contanti', data: '2027-03-02', stato: 'incassato' as const, sede: 'Bagheria' },
    { importo: 200, metodo: 'pos', data: '2027-03-05', stato: 'da_incassare' as const, sede: 'Bagheria' },
    { importo: 1500, metodo: 'assegno', data: '2027-02-20', stato: 'incassato' as const, sede: 'Corso dei mille' },
  ];

  it('separa venduto, incassato (verde), da verificare (rosso) e crediti', () => {
    const r = calcolaRiepilogo(vendite, incassi, i);
    expect(r.venduto).toBe(1000); // l'annullata non conta, febbraio è fuori periodo
    expect(r.numeroVendite).toBe(1);
    expect(r.incassato).toBe(300);
    expect(r.daVerificare).toBe(200);
    expect(r.creditiAperti).toBe(1200); // 700 + 500, annullata esclusa
    expect(r.incassatoPerMetodo).toEqual([{ nome: 'contanti', totale: 300, numero: 1 }]);
  });
});

describe('saldo', () => {
  it('etichetta come saldo il pagamento che chiude il conto', () => {
    expect(idSaldo(1000, [{ id: 'a', importo: 300 }, { id: 'b', importo: 700 }])).toBe('b');
    expect(idSaldo(1000, [{ id: 'a', importo: 300 }])).toBeNull();
    expect(idSaldo(1000, [{ id: 'a', importo: 1000 }])).toBe('a');
  });
});
