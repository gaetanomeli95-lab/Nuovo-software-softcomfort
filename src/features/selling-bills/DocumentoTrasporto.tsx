import type { ReactNode } from 'react';
import { SOFT_COMFORT_COMPANY } from '@/config/company';
import { formatDate } from '@/lib/format';
import { EtichettaSezione, IntestazioneCompatta } from './stampaParti';

/**
 * Documento di trasporto (D.D.T., D.P.R. 472/1996).
 * Contiene solo cosa viene trasportato e per chi: niente prezzi, acconti o saldo.
 * Elementi di legge: numero progressivo, data, mittente (cedente), destinatario (cessionario),
 * eventuale incaricato del trasporto, natura/qualità/quantità dei beni.
 * Colli, aspetto dei beni, data/ora di inizio trasporto e firme si compilano a mano al momento del carico.
 */
export interface DatiDDT {
  numero: string;
  data: string;
  sedePartenza: string;
  cliente: string;
  telefono: string;
  indirizzo: string;
  citta: string;
  piano: string | null;
  ascensore: boolean | null;
  autoscala: boolean | null;
  dataConsegna: string | null;
  oraConsegna: string | null;
  /** true se il trasporto lo fa Soft Comfort (c'è un costo di trasporto/montaggio). */
  trasportoMittente: boolean;
  note: string;
  righe: { id: string; codice: string | null; descrizione: string; azienda: string; quantita: number }[];
}

function Casella({ spuntata, children }: { spuntata?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="grid h-[15px] w-[15px] place-items-center border-2 border-[#333] text-[12px] font-black leading-none">{spuntata ? '✕' : ''}</span>
      {children}
    </span>
  );
}

function SiNo(v: boolean | null) {
  if (v === null) return '—';
  return v ? 'SÌ' : 'NO';
}

function Blocco({ titolo, children, className = '' }: { titolo: string; children: ReactNode; className?: string }) {
  return (
    <div className={`border-2 border-[#404040] bg-white ${className}`}>
      <div className="border-b-2 border-[#404040] bg-[#f3ece4] px-3 py-1 text-[12px] font-extrabold uppercase tracking-[0.06em] text-[#9f1018]">{titolo}</div>
      <div className="px-3 py-2 text-[14px] leading-[1.5]">{children}</div>
    </div>
  );
}

function DaCompilare({ etichetta }: { etichetta: string }) {
  return (
    <div className="flex items-end gap-2">
      <span className="shrink-0 font-bold">{etichetta}:</span>
      <span className="mb-[3px] inline-block flex-1 border-b-2 border-dotted border-[#666]" />
    </div>
  );
}

export function DocumentoTrasporto({ d }: { d: DatiDDT }) {
  const righeVuote = Math.max(0, 4 - d.righe.length);
  const consegna = d.dataConsegna
    ? `${formatDate(d.dataConsegna)}${d.oraConsegna ? ` ore ${d.oraConsegna.slice(0, 5)}` : ''}`
    : '';

  return (
    <main className="legacy-bolla print-sheet mx-auto my-6 min-h-[297mm] w-[210mm] bg-white px-[12mm] py-[10mm] text-[#202020] shadow-[0_24px_70px_rgba(50,37,31,0.14)]">
      <IntestazioneCompatta />

      <section className="mt-3 flex items-center justify-between border-2 border-[#404040] bg-[#f3ece4] px-4 py-1.5">
        <span className="text-[15px] font-black uppercase tracking-[0.1em] text-[#1e1e1e]">
          <span className="border-b-[3px] border-[#9f1018]">Documento di trasporto</span>{' '}
          <span className="text-[12px] font-bold normal-case tracking-normal text-[#555]">(D.D.T. – D.P.R. 472/1996)</span>
        </span>
        <span className="text-[14px] font-black">N. {d.numero} · del {formatDate(d.data)}</span>
      </section>

      <section className="mt-3 grid grid-cols-3 gap-3">
        <Blocco titolo="Mittente">
          <p className="font-extrabold">{SOFT_COMFORT_COMPANY.legalName}</p>
          <p>{SOFT_COMFORT_COMPANY.name}</p>
          {SOFT_COMFORT_COMPANY.vatNumber && <p>P.IVA {SOFT_COMFORT_COMPANY.vatNumber}</p>}
          <p>Partenza: sede di {d.sedePartenza || '—'}</p>
        </Blocco>
        <Blocco titolo="Destinatario">
          <p className="font-extrabold uppercase">{d.cliente || '—'}</p>
          <p>Tel. {d.telefono || '—'}</p>
        </Blocco>
        <Blocco titolo="Luogo di destinazione">
          <p className="font-bold">{d.indirizzo || '—'}</p>
          {d.citta && <p>{d.citta}</p>}
          <p>Piano: <b>{d.piano || '—'}</b> · Ascensore: <b>{SiNo(d.ascensore)}</b> · Autoscala: <b>{SiNo(d.autoscala)}</b></p>
        </Blocco>
      </section>

      <section className="mt-3 grid grid-cols-[1fr_1.4fr_1fr] border-2 border-[#404040] text-[13px]">
        <div className="border-r-2 border-[#404040] px-3 py-2">
          <p className="text-[11px] font-extrabold uppercase text-[#9f1018]">Causale del trasporto</p>
          <p className="text-[15px] font-black">VENDITA</p>
        </div>
        <div className="border-r-2 border-[#404040] px-3 py-2">
          <p className="text-[11px] font-extrabold uppercase text-[#9f1018]">Trasporto a cura del</p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-bold">
            <Casella spuntata={d.trasportoMittente}>Mittente</Casella>
            <Casella>Destinatario</Casella>
            <Casella>Vettore</Casella>
          </p>
        </div>
        <div className="px-3 py-2">
          <p className="text-[11px] font-extrabold uppercase text-[#9f1018]">Consegna prevista</p>
          <p className="text-[15px] font-black">{consegna || '—'}</p>
        </div>
      </section>

      <section className="mt-3">
        <EtichettaSezione>BENI TRASPORTATI</EtichettaSezione>
        <div className="border-[3px] border-[#3f3f3f]">
          <table className="w-full border-collapse text-[14px]">
            <thead>
              <tr className="border-b-2 border-[#555] bg-[#f3ece4] text-left text-[#161616]">
                <th className="w-[7%] px-2 py-1 text-center font-extrabold">N.</th>
                <th className="px-3 py-1 font-extrabold">Descrizione dei beni</th>
                <th className="w-[17%] px-3 py-1 font-extrabold">Ditta</th>
                <th className="w-[9%] px-2 py-1 text-center font-extrabold">Q.tà</th>
                <th className="w-[13%] px-2 py-1 text-center font-extrabold">Consegnato</th>
              </tr>
            </thead>
            <tbody>
              {d.righe.map((r, i) => (
                <tr key={r.id} className="border-b border-[#777] last:border-b-0">
                  <td className="px-2 py-1 text-center font-bold">{i + 1}</td>
                  <td className="px-3 py-1 font-medium uppercase">{r.codice ? `${r.codice} · ` : ''}{r.descrizione}</td>
                  <td className="px-3 py-1">{r.azienda || '—'}</td>
                  <td className="px-2 py-1 text-center text-[15px] font-black">{r.quantita}</td>
                  <td className="px-2 py-1 text-center"><span className="inline-block h-[15px] w-[15px] border-2 border-[#333] align-middle" /></td>
                </tr>
              ))}
              {Array.from({ length: righeVuote }).map((_, i) => (
                <tr key={`vuota-${i}`} className="border-b border-[#777] last:border-b-0">
                  <td className="h-[30px]" colSpan={5}>&nbsp;</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 border-2 border-[#404040] px-3 py-2.5 text-[13px]">
        <DaCompilare etichetta="Numero colli" />
        <DaCompilare etichetta="Aspetto esteriore dei beni" />
        <DaCompilare etichetta="Data e ora inizio trasporto" />
        <DaCompilare etichetta="Incaricato del trasporto" />
      </section>

      <section className="mt-3 flex items-stretch border-2 border-[#555]">
        <div className="grid min-w-[110px] place-items-center border-r-2 border-[#555] bg-[#f3ece4] px-2 py-1.5 text-[13px] font-extrabold">ANNOTAZIONI</div>
        <div className="min-h-[34px] flex-1 bg-white px-3 py-1.5 text-[13px] font-medium uppercase">{d.note || '—'}</div>
      </section>

      <p className="mt-3 text-[11.5px] font-medium text-[#333]">
        Il destinatario, firmando, dichiara di aver ricevuto i beni sopra elencati. Eventuali danni o mancanze vanno
        segnalati nelle annotazioni al momento della consegna.
      </p>

      <section className="stampa-firma mt-7 grid grid-cols-2 gap-10 text-[13px]">
        <div className="flex items-end gap-2">
          <span className="shrink-0 font-bold">Firma conducente:</span>
          <span className="inline-block flex-1 border-b-2 border-[#555]" />
        </div>
        <div className="flex items-end gap-2">
          <span className="shrink-0 font-bold">Firma destinatario:</span>
          <span className="inline-block flex-1 border-b-2 border-[#555]" />
        </div>
      </section>
    </main>
  );
}
