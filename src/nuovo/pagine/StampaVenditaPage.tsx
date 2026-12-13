import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, Info, Printer, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LegacyDeliveryNote } from '@/features/selling-bills/LegacyDeliveryNote';
import { FamiliarSalesDocument } from '@/features/selling-bills/FamiliarSalesDocument';
import { useVendita } from '@/nuovo/vendite';
import { venditaPerStampa } from '@/nuovo/stampaAdattatore';

type TipoStampa = 'documento' | 'bolla';

/** Stesse regole di stampa del modello scelto (SellingBillPrintPage). */
const STILE_STAMPA = `
  @page { size: A4; margin: 8mm; }
  .print-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  @media print {
    html, body, #root { background: white !important; }
    .print-toolbar { display: none !important; }
    .print-sheet { zoom: 0.93; width: auto !important; min-height: auto !important; margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; color: #111 !important; }
    tr { break-inside: avoid; }
    .print-sheet td, .print-sheet th { padding-top: 5px !important; padding-bottom: 5px !important; }
    .print-sheet td[class*='h-['] { height: 22px !important; }
    .print-sheet > section:last-of-type { margin-top: 12px !important; }
    .print-sheet > section:first-of-type > div > div { padding-top: 12px !important; padding-bottom: 12px !important; }
    .print-brand-logo-wrap { min-height: 25mm; align-items: center; }
    .print-brand-logo { width: 158mm !important; max-width: 158mm !important; height: 25mm !important; filter: none !important; opacity: 1 !important; }
    .print-brand-rule { height: 3px !important; background: #9f1018 !important; }
    .print-brand-company { border-color: #303030 !important; color: #111 !important; font-size: 12px !important; font-weight: 700 !important; }
    .print-sheet table, .print-sheet section, .print-sheet header { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  }
`;

export function StampaVenditaPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const tipo: TipoStampa = params.get('tipo') === 'bolla' ? 'bolla' : 'documento';
  const q = useVendita(id);
  const v = q.data?.vendita;

  useEffect(() => {
    if (v) document.title = `${tipo === 'bolla' ? 'Bolla' : 'Documento di vendita'} ${v.numero}`;
    return () => {
      document.title = 'Gestionale Soft Comfort';
    };
  }, [v, tipo]);

  if (q.isLoading) {
    return <div className="grid min-h-screen place-items-center bg-[#f3efe9] text-sm text-muted-foreground">Preparazione documento…</div>;
  }
  if (!v || !id) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f3efe9] p-6 text-center">
        <div>
          <p className="font-display text-2xl font-bold">Documento non disponibile</p>
          <Button className="mt-5" asChild><Link to="/vendite">Torna alle vendite</Link></Button>
        </div>
      </div>
    );
  }

  const bill = venditaPerStampa(v, q.data!.righe, q.data!.acconti);

  return (
    <div className="min-h-screen bg-[#ece7e1] text-[#251f1d] print:min-h-0 print:bg-white">
      <style>{STILE_STAMPA}</style>
      <div className="print-toolbar sticky top-0 z-20 border-b border-[#ded6cf] bg-[#f7f3ee]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link to={`/vendite/${id}`}><ArrowLeft className="h-4 w-4" /> Torna alla vendita</Link>
          </Button>
          <div className="flex items-center gap-2 rounded-xl border border-[#eadfcf] bg-[#fffaf1] px-3 py-2 text-[11px] text-[#735728]">
            <Info className="h-4 w-4 shrink-0" />
            <span>Per un PDF pulito, nella finestra di stampa disattiva <strong>Intestazioni e piè di pagina</strong>.</span>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button variant={tipo === 'documento' ? 'default' : 'outline'} asChild>
              <Link to={`/vendite/${id}/stampa?tipo=documento`}><FileText className="h-4 w-4" /> Documento vendita</Link>
            </Button>
            <Button variant={tipo === 'bolla' ? 'default' : 'outline'} asChild>
              <Link to={`/vendite/${id}/stampa?tipo=bolla`}><Truck className="h-4 w-4" /> Bolla</Link>
            </Button>
            <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Stampa / Salva PDF</Button>
          </div>
        </div>
      </div>
      {tipo === 'bolla' ? <LegacyDeliveryNote bill={bill} riferimento={v.numero} /> : <FamiliarSalesDocument bill={bill} riferimento={v.numero} />}
    </div>
  );
}
