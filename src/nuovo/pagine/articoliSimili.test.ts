import { describe, expect, it } from 'vitest';
import { cercaArticoliSimili, somiglianzaArticolo } from './articoliSimili';
import type { Articolo } from '@/nuovo/dati';
import type { RigaBozza } from './venditaBozza';
const articolo: Articolo = { id: 'a', codice: 'DIV-01', descrizione: 'Divano Atlanta grigio', azienda_id: 'az', ubicazione: 'magazzino', sede_id: null, posizione: 'A1', quantita: 2, prezzo_vendita: 300, attivo: true };
const r: RigaBozza = { chiave: '1', origine: 'da_ordinare', articoloId: null, codice: '', descrizione: 'Divano Atlanta', aziendaId: 'az', quantita: '2', prezzo: '', disponibili: null };
describe('articoli simili in magazzino', () => {
  it('riconosce una descrizione simile e un codice con formattazione diversa', () => {
    expect(somiglianzaArticolo(r, articolo)).toBeGreaterThan(0);
    expect(somiglianzaArticolo({ descrizione: 'Altro', codice: 'div01' }, articolo)).toBe(100);
    expect(somiglianzaArticolo({ descrizione: 'Poltrona verde', codice: '' }, articolo)).toBe(0);
  });
  it('esclude merce non disponibile o già scelta', () => {
    expect(cercaArticoliSimili(r, [articolo], new Set())).toEqual([articolo]);
    expect(cercaArticoliSimili(r, [{ ...articolo, quantita: 0 }], new Set())).toEqual([]);
    expect(cercaArticoliSimili(r, [articolo], new Set(['a']))).toEqual([]);
  });
});
