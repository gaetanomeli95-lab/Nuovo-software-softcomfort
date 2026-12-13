import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { euro } from '@/nuovo/dati';
import { ETICHETTA_METODO, dataBreve, useVendita } from '@/nuovo/vendite';

/**
 * Documento di vendita da consegnare al cliente (A4).
 * È un documento gestionale: NON è una fattura né un documento fiscale.
 */
export function StampaVenditaPage() {
  const { id } = useParams();
  const q = useVendita(id);
  const v = q.data?.vendita;

  useEffect(() => {
    if (v) document.title = `Documento di vendita ${v.numero}`;
    return () => {
      document.title = 'Gestionale Soft Comfort';
    };
  }, [v]);

  if (q.isLoading) return <p className="p-8">Caricamento…</p>;
  if (!v) return <p className="p-8">Vendita non trovata.</p>;

  const righe = q.data!.righe;
  const pagamenti = q.data!.acconti;
  const merce = righe.reduce((t, r) => t + r.quantita * Number(r.prezzo_unitario), 0);

  return (
    <div className="min-h-screen bg-zinc-200 py-6 print:bg-white print:py-0">
      <style>{'@page { size: A4; margin: 12mm; }'}</style>

      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-2 print:hidden">
        <Link to={`/vendite/${v.id}`} className="inline-flex items-center gap-1 text-sm text-zinc-700 hover:text-black">
          <ArrowLeft className="h-4 w-4" /> Torna alla vendita
        </Link>
        <Button onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" /> Stampa</Button>
      </div>

      <article className="mx-auto max-w-[210mm] bg-white p-[12mm] text-[11pt] leading-snug text-black shadow-lg print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-4">
          <div className="flex items-center gap-3">
            <img src="/softcomfort-logo.png" alt="" className="h-16 w-16 rounded-lg" />
            <div>
              <p className="text-[16pt] font-bold">Soft Comfort Arredamenti</p>
              <p className="text-[10pt]">Sede: {v.sede_nome}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[9pt] uppercase tracking-wide">Documento di vendita</p>
            <p className="text-[18pt] font-bold">N. {v.numero}</p>
            <p>del {dataBreve(v.data)}</p>
            <p className="text-[9pt]">Venditore: {v.venditore_nome ?? '—'}</p>
          </div>
        </header>

        <section className="mt-4 grid grid-cols-2 gap-4">
          <div className="rounded border border-zinc-400 p-3">
            <p className="text-[9pt] font-bold uppercase tracking-wide">Cliente</p>
            <p className="text-[12pt] font-semibold">{v.cliente_nome}</p>
            {v.cliente_telefono && <p>Tel. {v.cliente_telefono}</p>}
          </div>
          <div className="rounded border border-zinc-400 p-3">
            <p className="text-[9pt] font-bold uppercase tracking-wide">Consegna</p>
            <p>{[v.indirizzo_consegna, v.citta_consegna].filter(Boolean).join(', ') || '—'}</p>
            <p>Piano {v.piano || '—'} · Ascensore {v.ascensore === null ? '—' : v.ascensore ? 'sì' : 'no'}</p>
            <p>Data prevista: {v.data_consegna_prevista ? `${dataBreve(v.data_consegna_prevista)}${v.ora_consegna ? ` · ${v.ora_consegna}` : ''}` : 'da concordare'}</p>
          </div>
        </section>

        <table className="mt-5 w-full border-collapse text-[10pt]">
          <thead>
            <tr className="border-b-2 border-black text-left">
              <th className="py-1.5 pr-2">Articolo</th>
              <th className="py-1.5 pr-2">Azienda</th>
              <th className="py-1.5 pr-2">Disponibilità</th>
              <th className="py-1.5 pr-2 text-center">Q.tà</th>
              <th className="py-1.5 pr-2 text-right">Prezzo</th>
              <th className="py-1.5 text-right">Importo</th>
            </tr>
          </thead>
          <tbody>
            {righe.map((r) => (
              <tr key={r.id} className="border-b border-zinc-300 align-top">
                <td className="py-1.5 pr-2">{r.descrizione}{r.codice && <span className="block text-[8pt] text-zinc-600">Cod. {r.codice}</span>}</td>
                <td className="py-1.5 pr-2">{r.aziende?.nome ?? '—'}</td>
                <td className="py-1.5 pr-2">{r.origine === 'da_ordinare' ? 'Su ordinazione' : r.origine === 'expo' ? 'Pezzo esposto' : 'Disponibile'}</td>
                <td className="py-1.5 pr-2 text-center">{r.quantita}</td>
                <td className="py-1.5 pr-2 text-right">{euro(r.prezzo_unitario)}</td>
                <td className="py-1.5 text-right">{euro(r.quantita * Number(r.prezzo_unitario))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-4 flex justify-between gap-6">
          <div className="flex-1">
            <p className="text-[9pt] font-bold uppercase tracking-wide">Pagamenti ricevuti</p>
            {pagamenti.length === 0 ? (
              <p>Nessuno</p>
            ) : (
              <table className="w-full text-[10pt]">
                <tbody>
                  {pagamenti.map((p) => (
                    <tr key={p.id}>
                      <td className="py-0.5 pr-2">{dataBreve(p.data)}</td>
                      <td className="py-0.5 pr-2">{ETICHETTA_METODO[p.metodo] ?? p.metodo}</td>
                      <td className="py-0.5 text-right">{euro(p.importo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <table className="w-64 text-[10pt]">
            <tbody>
              <tr><td className="py-0.5">Merce</td><td className="py-0.5 text-right">{euro(merce)}</td></tr>
              {Number(v.trasporto) > 0 && <tr><td className="py-0.5">Trasporto e montaggio</td><td className="py-0.5 text-right">{euro(v.trasporto)}</td></tr>}
              {Number(v.sconto) > 0 && <tr><td className="py-0.5">Sconto</td><td className="py-0.5 text-right">− {euro(v.sconto)}</td></tr>}
              <tr className="border-t border-black font-bold"><td className="py-1">Totale</td><td className="py-1 text-right">{euro(v.totale)}</td></tr>
              <tr><td className="py-0.5">Versato</td><td className="py-0.5 text-right">{euro(v.acconti_versati)}</td></tr>
              <tr className="border-t-2 border-black text-[12pt] font-bold"><td className="py-1">Da saldare</td><td className="py-1 text-right">{euro(v.residuo)}</td></tr>
            </tbody>
          </table>
        </section>

        {v.note && (
          <section className="mt-4 rounded border border-zinc-400 p-3">
            <p className="text-[9pt] font-bold uppercase tracking-wide">Note</p>
            <p className="whitespace-pre-wrap">{v.note}</p>
          </section>
        )}

        <section className="mt-12 grid grid-cols-2 gap-10 text-[10pt]">
          <div className="border-t border-black pt-1 text-center">Firma del cliente</div>
          <div className="border-t border-black pt-1 text-center">Per Soft Comfort</div>
        </section>

        <footer className="mt-8 border-t border-zinc-300 pt-2 text-center text-[8pt] text-zinc-600">
          Documento di vendita gestionale. Non costituisce fattura né documento fiscale.
        </footer>
      </article>
    </div>
  );
}
