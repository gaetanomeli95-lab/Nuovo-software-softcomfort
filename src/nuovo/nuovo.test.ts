import { describe, expect, it } from 'vitest';
import {
  DOMINIO_UTENTI,
  emailDaIdentificativo,
  identificativoDaEmail,
  nomeUtenteValido,
  problemaPassword,
  proponiNomeUtente,
} from './identita';
import { livelloMinimoPer, sezioniPerLivello } from './livelli';

describe('nome utente', () => {
  it('trasforma il nome utente in email interna e viceversa', () => {
    expect(emailDaIdentificativo('  Marco.Rossi ')).toBe(`marco.rossi@${DOMINIO_UTENTI}`);
    expect(identificativoDaEmail(`marco.rossi@${DOMINIO_UTENTI}`)).toBe('marco.rossi');
  });

  it('lascia invariata un’email vera', () => {
    expect(emailDaIdentificativo('Ester@Esempio.it')).toBe('ester@esempio.it');
    expect(identificativoDaEmail('ester@esempio.it')).toBe('ester@esempio.it');
  });

  it('accetta solo nomi utente semplici', () => {
    expect(nomeUtenteValido('marco.rossi')).toBe(true);
    expect(nomeUtenteValido('ma')).toBe(false);
    expect(nomeUtenteValido('marco rossi')).toBe(false);
    expect(nomeUtenteValido('.marco')).toBe(false);
  });

  it('propone il nome utente dal nome e cognome', () => {
    expect(proponiNomeUtente('Niccolò D’Angelo')).toBe('niccolo.d.angelo');
    expect(proponiNomeUtente('  Ester  ')).toBe('ester');
  });
});

describe('password scelta dal dipendente', () => {
  it('rifiuta password deboli', () => {
    expect(problemaPassword('corta1')).not.toBeNull();
    expect(problemaPassword('solamentelettere')).not.toBeNull();
    expect(problemaPassword('marco.rossi2025', 'marco.rossi')).not.toBeNull();
    expect(problemaPassword('abc123456789')).not.toBeNull();
  });

  it('accetta una password ragionevole', () => {
    expect(problemaPassword('Divano-Blu-47', 'marco.rossi')).toBeNull();
  });
});

describe('menu per livello', () => {
  const percorsi = (l: 1 | 2 | 3) => sezioniPerLivello(l).flatMap((s) => s.voci.map((v) => v.to));

  it('il livello 1 vede solo vendita e clienti', () => {
    expect(percorsi(1)).toEqual(['/', '/vendite/nuova', '/vendite', '/clienti']);
  });

  it('il livello 2 aggiunge la logistica ma non l’amministrazione', () => {
    expect(percorsi(2)).toContain('/logistica');
    expect(percorsi(2)).toContain('/riepiloghi');
    expect(percorsi(2)).not.toContain('/incassi');
    expect(percorsi(2)).not.toContain('/utenti');
  });

  it('il livello 3 vede tutto', () => {
    expect(percorsi(3)).toEqual(expect.arrayContaining(['/incassi', '/registro', '/utenti', '/riepiloghi']));
  });

  it('le pagine di dettaglio ereditano il livello della sezione', () => {
    expect(livelloMinimoPer('/vendite/123')).toBe(1);
    expect(livelloMinimoPer('/vendite/nuova')).toBe(1);
    expect(livelloMinimoPer('/utenti')).toBe(3);
    expect(livelloMinimoPer('/registro/abc')).toBe(3);
  });
});

import { nomeFileSicuro, problemaFile } from './allegatiFile';
describe('allegati', () => {
  it('rende sicuro il nome del file per l’archivio', () => {
    expect(nomeFileSicuro('Planimetria cucina Rossi (v2).PDF')).toBe('Planimetria-cucina-Rossi-v2.pdf');
    expect(nomeFileSicuro('foto è già.jpeg')).toBe('foto-e-gia.jpeg');
  });
  it('rifiuta file troppo grandi o di tipo non accettato', () => {
    expect(problemaFile(new File(['x'], 'contratto.pdf'))).toBeNull();
    expect(problemaFile(new File(['x'], 'virus.exe'))).not.toBeNull();
    const grande = new File(['x'], 'grande.pdf');
    Object.defineProperty(grande, 'size', { value: 21 * 1024 * 1024 });
    expect(problemaFile(grande)).not.toBeNull();
  });
});

import { sembraLoStesso, soloCifreTelefono } from './clienti';
import { descriviModifica } from './registro';
describe('clienti doppioni', () => {
  it('riconosce lo stesso cliente scritto in modo diverso', () => {
    expect(sembraLoStesso({ nome: 'GAETANO MELI' }, { nome: 'gaetano  meli' })).toBe(true);
    expect(sembraLoStesso({ nome: 'Meli Gaetano' }, { nome: 'Gaetano Meli' })).toBe(true);
    expect(sembraLoStesso({ nome: 'Mario Rossi', telefono: '+39 345 049 4432' }, { nome: 'M. Rossi', telefono: '3450494432' })).toBe(true);
    expect(sembraLoStesso({ nome: 'Mario Rossi' }, { nome: 'Maria Rossi' })).toBe(false);
    expect(soloCifreTelefono('0039 345-049-4432')).toBe('3450494432');
  });
});
describe('registro', () => {
  it('descrive una correzione in modo leggibile', () => {
    const testo = descriviModifica({ azione: 'update', prima: { importo: 400, updated_at: 'x' }, dopo: { importo: 300 } }).map((r) => r.replace(/\s/g, ' '));
    expect(testo).toEqual(['Importo: 400,00 € → 300,00 €']);
    expect(descriviModifica({ azione: 'update', prima: { stato: 'da_incassare' }, dopo: { stato: 'incassato' } })).toEqual(['Stato: Da incassare (rosso) → Incassato (verde)']);
  });
});
