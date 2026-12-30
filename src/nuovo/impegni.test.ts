import { describe, expect, it } from 'vitest';
import { articoliPerCliente, type Articolo, type Impegno } from './dati';

const articolo = (id: string, quantita: number) => ({ id, quantita, descrizione: id }) as Articolo;
const impegno = (articolo_id: string, cliente_id: string, quantita: number) => ({ articolo_id, cliente_id, quantita }) as Impegno;

describe('merce impegnata nella nuova vendita', () => {
  const articoli = [articolo('divano', 0), articolo('sedia', 2)];
  const impegni = [impegno('divano', 'rossi', 1), impegno('sedia', 'rossi', 2), impegno('sedia', 'rossi', 1), impegno('sedia', 'verdi', 4)];
  it('al cliente si sommano solo i pezzi impegnati per lui', () => {
    expect(articoliPerCliente(articoli, impegni, 'rossi').map((a) => a.quantita)).toEqual([1, 5]);
  });
  it('per gli altri contano solo i pezzi liberi', () => {
    expect(articoliPerCliente(articoli, impegni, 'bianchi').map((a) => a.quantita)).toEqual([0, 2]);
    expect(articoliPerCliente(articoli, impegni, null)).toBe(articoli);
  });
});
