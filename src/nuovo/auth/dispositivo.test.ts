import { describe, expect, it } from 'vitest';
import { chiaveSessione, nomeDispositivo } from './dispositivo';

const token = (dati: object) => `x.${btoa(JSON.stringify(dati)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.y`;

describe('dispositivi ricordati', () => {
  it('la chiave della sessione non cambia al rinnovo del token, ma cambia dopo il codice', () => {
    const prima = chiaveSessione(token({ session_id: 's1', aal: 'aal1', exp: 1 }));
    expect(chiaveSessione(token({ session_id: 's1', aal: 'aal1', exp: 2 }))).toBe(prima);
    expect(chiaveSessione(token({ session_id: 's1', aal: 'aal2', exp: 2 }))).not.toBe(prima);
    expect(chiaveSessione(undefined)).toBeNull();
  });
  it('dà un nome leggibile al dispositivo', () => {
    expect(nomeDispositivo('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36')).toBe('Chrome su Windows');
    expect(nomeDispositivo('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) AppleWebKit/605 Version/19.0 Mobile Safari/604')).toBe('Safari su iPhone');
  });
});
