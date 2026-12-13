import type { ReactNode } from 'react';
import { SOFT_COMFORT_COMPANY } from '@/config/company';
import { formatCurrency, formatDate } from '@/lib/format';

/** Parti comuni di "Documento vendita" e "Bolla" (modello Soft Comfort, versione compatta e più leggibile). */

export function EtichettaSezione({ children }: { children: string }) {
  return (
    <div className="mb-1 inline-flex items-center gap-2 border-2 border-[#4a4a4a] bg-[#f3ece4] px-3 py-1 text-[13px] font-extrabold tracking-[0.04em] text-[#9f1018]">
      <span className="inline-block h-4 w-[5px] bg-[#9f1018]" />
      {children}
    </div>
  );
}

/** Intestazione su una riga: logo a sinistra, sedi e ragione sociale a destra. */
export function IntestazioneCompatta() {
  return (
    <header className="stampa-intestazione">
      <div className="flex items-center gap-5">
        <img src="/softcomfort-logo.png" alt="Soft Comfort Arredamenti" className="stampa-logo h-[30mm] w-[30mm] shrink-0 object-contain" />
        <div className="flex-1 border-2 border-[#303030] bg-white px-4 py-2.5 text-[13px] font-semibold leading-[1.6] text-[#171717]">
          <p className="text-[16px] font-black tracking-[0.02em]">{SOFT_COMFORT_COMPANY.name}</p>
          <p>{SOFT_COMFORT_COMPANY.locations[0]}</p>
          <p>{SOFT_COMFORT_COMPANY.locations[1]}</p>
          <p>Tel. {SOFT_COMFORT_COMPANY.phone} · {SOFT_COMFORT_COMPANY.website} · <span className="font-black">{SOFT_COMFORT_COMPANY.legalName}</span></p>
        </div>
      </div>
      <div className="mt-2.5 h-[3px] w-full bg-[#9f1018]" />
    </header>
  );
}

function Riga({ etichetta, children, forte }: { etichetta: string; children: ReactNode; forte?: boolean }) {
  return (
    <div className="flex gap-1.5">
      <dt className="shrink-0 font-bold">{etichetta}:</dt>
      <dd className={forte ? 'font-extrabold' : ''}>{children}</dd>
    </div>
  );
}

/**
 * Rettangolo largo quanto il foglio: cliente a sinistra, totali al centro, QR recensione a destra.
 * Occupa molto meno spazio in altezza del vecchio riquadro centrato.
 */
export function RiquadroCliente({
  titolo,
  data,
  cliente,
  indirizzo,
  telefono,
  venditore,
  totaleMerce,
  trasporto,
  totale,
  versato,
  saldo,
  riferimento,
  extra,
}: {
  titolo: string;
  data: string;
  cliente: string;
  indirizzo: string;
  telefono: string;
  venditore?: string;
  totaleMerce: number;
  trasporto: number;
  totale: number;
  versato: number;
  saldo: number;
  riferimento: string;
  extra?: ReactNode;
}) {
  return (
    <section className="mt-3 border-2 border-[#404040] bg-white">
      <div className="flex items-center justify-between border-b-2 border-[#404040] bg-[#f3ece4] px-4 py-1.5">
        <span className="border-b-[3px] border-[#9f1018] text-[15px] font-black uppercase tracking-[0.12em] text-[#1e1e1e]">{titolo}</span>
        <span className="text-[13px] font-bold">N. {riferimento} · del {formatDate(data)}</span>
      </div>
      <div className="grid grid-cols-[1.35fr_1fr_auto] gap-4 px-4 py-3 text-[14px] leading-[1.55]">
        <dl>
          <Riga etichetta="Cliente" forte>{cliente || '—'}</Riga>
          <Riga etichetta="Indirizzo">{indirizzo || '—'}</Riga>
          <Riga etichetta="Recapito">{telefono || '—'}</Riga>
          {venditore !== undefined && <Riga etichetta="Venditore">{venditore || '—'}</Riga>}
        </dl>
        <dl className="border-l-2 border-[#d9cfc4] pl-4">
          <Riga etichetta="Totale merce">{formatCurrency(totaleMerce)}</Riga>
          <Riga etichetta="Trasporto e montaggio">{formatCurrency(trasporto)}</Riga>
          <Riga etichetta="Totale fornitura" forte>{formatCurrency(totale)}</Riga>
          <Riga etichetta="Totale acconti">{formatCurrency(versato)}</Riga>
          <div className="mt-1 flex items-baseline gap-1.5">
            <dt className="font-extrabold uppercase underline">A saldo:</dt>
            <dd className="text-[22px] font-black leading-none text-[#9f1018]">{formatCurrency(saldo)}</dd>
          </div>
          {extra}
        </dl>
        <div className="flex flex-col items-center justify-center">
          <img src={SOFT_COMFORT_COMPANY.reviewQrPath} alt="QR recensione Soft Comfort" className="h-[24mm] w-[24mm] object-contain" />
          <div className="mt-1 border-2 border-[#3f3f3f] bg-[#3f3f3f] px-2 py-0.5 text-center text-[10px] font-extrabold leading-tight text-white">
            LASCIACI UNA<br />RECENSIONE
          </div>
        </div>
      </div>
    </section>
  );
}

export function RiquadroNote({ testo }: { testo: string }) {
  return (
    <section className="mt-3 flex items-stretch border-2 border-[#555]">
      <div className="grid min-w-[70px] place-items-center border-r-2 border-[#555] bg-[#f3ece4] px-2 py-1.5 text-[13px] font-extrabold">NOTE:</div>
      <div className="min-h-[30px] flex-1 bg-white px-3 py-1.5 text-[13px] font-medium uppercase">{testo || '—'}</div>
    </section>
  );
}

export function FirmaCliente({ destra }: { destra?: ReactNode }) {
  return (
    <section className="stampa-firma mt-6 flex items-end justify-between text-[13px]">
      <div className="flex items-end gap-2">
        <span className="font-bold">Firma cliente:</span>
        <span className="inline-block w-[220px] border-b-2 border-[#555]" />
      </div>
      {destra}
    </section>
  );
}
