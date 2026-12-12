import { useEffect, useRef } from 'react';

const EVENTI = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * Esce da solo dopo `minuti` senza nessuna attività su questo PC, così un
 * computer lasciato acceso in negozio non resta aperto sul gestionale.
 */
export function useUscitaAutomatica(minuti: number, esci: () => void, attivo = true) {
  const esciRef = useRef(esci);
  useEffect(() => {
    esciRef.current = esci;
  }, [esci]);

  useEffect(() => {
    if (!attivo) return;
    let timer: ReturnType<typeof setTimeout>;
    const riavvia = () => {
      clearTimeout(timer);
      timer = setTimeout(() => esciRef.current(), minuti * 60_000);
    };
    riavvia();
    EVENTI.forEach((e) => window.addEventListener(e, riavvia, { passive: true }));
    return () => {
      clearTimeout(timer);
      EVENTI.forEach((e) => window.removeEventListener(e, riavvia));
    };
  }, [minuti, attivo]);
}
