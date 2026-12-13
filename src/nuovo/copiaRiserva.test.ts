import { describe, expect, it } from 'vitest';
import { inCsv } from './copiaRiserva';

describe('copia di riserva', () => {
  it('il CSV si apre in Excel italiano: punto e virgola, BOM, virgolette quando servono', () => {
    const csv = inCsv([{ nome: 'Rossi; Mario', note: 'disse "ok"', importo: 12.5, vuoto: null }]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿nome;note;importo;vuoto\r\n"Rossi; Mario";"disse ""ok""";12.5;');
  });
});
