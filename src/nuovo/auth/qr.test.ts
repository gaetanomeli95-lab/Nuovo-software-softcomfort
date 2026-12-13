import { describe, expect, it } from 'vitest';
import { qrSicuro } from './qr';

describe('codice QR della verifica in due passaggi', () => {
  it('ricodifica l’SVG del server, così un "#" nei colori non lo spezza', () => {
    const r = qrSicuro('data:image/svg+xml;utf-8,<svg fill="#000"></svg>');
    expect(r).toBe('data:image/svg+xml;charset=utf-8,%3Csvg%20fill%3D%22%23000%22%3E%3C%2Fsvg%3E');
  });
  it('accetta anche l’SVG senza prefisso e lascia stare le immagini PNG', () => {
    expect(qrSicuro('<svg></svg>')).toBe('data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E');
    expect(qrSicuro('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  });
});
