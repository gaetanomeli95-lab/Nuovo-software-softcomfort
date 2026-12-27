import { describe, expect, it } from 'vitest';
import { TABELLE, inCsv } from './copiaRiserva';

describe('copia di riserva', () => {
  it('il CSV si apre in Excel italiano: punto e virgola, BOM, virgolette quando servono', () => {
    const csv = inCsv([{ nome: 'Rossi; Mario', note: 'disse "ok"', importo: 12.5, vuoto: null }]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿nome;note;importo;vuoto\r\n"Rossi; Mario";"disse ""ok""";12.5;');
  });

  it('comprende tutte le tabelle del database, anche quelle aggiunte in futuro', () => {
    // Avvisi interni: non servono per ripristinare il lavoro.
    const escluse = ['notifiche', 'notifiche_lette'];
    const sql = Object.values(
      import.meta.glob('../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>,
    ).join('\n');
    const nelDatabase = [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map((m) => m[1]);
    expect(nelDatabase.length).toBeGreaterThan(10);
    expect([...TABELLE].sort()).toEqual(nelDatabase.filter((t) => !escluse.includes(t)).sort());
  });
});
