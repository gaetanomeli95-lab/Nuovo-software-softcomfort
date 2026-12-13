/** Il server manda l'SVG non codificato: un "#" nei colori lo spezzerebbe. Lo ricodifichiamo. */
export function qrSicuro(qr: string): string {
  const prefisso = /^data:image\/svg\+xml;(utf-8|utf8|charset=utf-8),/i;
  const svg = prefisso.test(qr) ? qr.replace(prefisso, '') : qr.trim().startsWith('<svg') ? qr : null;
  if (svg === null) return qr;
  const grezzo = /%3Csvg/i.test(svg) ? decodeURIComponent(svg) : svg;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(grezzo)}`;
}
