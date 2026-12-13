import { formatCurrency, formatDate } from '@/lib/format';
import { getPaymentSummary } from './paymentStatus';
import type { SellingBill } from '@/types/domain';
import { parseCommissionNotes } from './commissionMetadata';
import { getSellingItemView } from './sellingItemView';
import { EtichettaSezione, FirmaCliente, IntestazioneCompatta, RiquadroCliente, RiquadroNote } from './stampaParti';

export function FamiliarSalesDocument({ bill, riferimento }: { bill: SellingBill; /** Numero da mostrare come riferimento (nuovo gestionale). */ riferimento?: string }) {
  const payment = getPaymentSummary(bill);
  const deposits = bill.deposits ?? [];
  const ref = riferimento ?? bill.uuid.slice(0, 8).toUpperCase();
  const commissionNotes = parseCommissionNotes(bill.notes);
  const righe = bill.items ?? [];

  return (
    <main className="print-sheet mx-auto my-6 min-h-[297mm] w-[210mm] bg-white px-[12mm] py-[10mm] text-[#202020] shadow-[0_24px_70px_rgba(50,37,31,0.14)]">
      <IntestazioneCompatta />

      <RiquadroCliente
        titolo="Documento di vendita"
        riferimento={ref}
        data={bill.date}
        cliente={bill.client}
        indirizzo={bill.address}
        telefono={bill.phone}
        venditore={bill.seller}
        totaleMerce={bill.itemsPrice}
        trasporto={bill.transport}
        totale={bill.totalPrice}
        versato={payment.paidTotal}
        saldo={payment.balance}
        extra={
          <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.05em] text-[#444]">
            Pagamento: {payment.status} · Vendita: {bill.status}
          </p>
        }
      />

      <RiquadroNote testo={commissionNotes.visibleNotes} />

      <section className="mt-3">
        <EtichettaSezione>ARTICOLI</EtichettaSezione>
        <div className="border-[3px] border-[#3f3f3f]">
          <table className="w-full border-collapse text-[14px]">
            <thead>
              <tr className="border-b-2 border-[#555] bg-[#f3ece4] text-left text-[#161616]">
                <th className="px-3 py-1 font-extrabold">Articolo</th>
                <th className="w-[8%] px-2 py-1 text-center font-extrabold">Q.tà</th>
                <th className="w-[16%] px-3 py-1 text-right font-extrabold">Unitario</th>
                <th className="w-[17%] px-3 py-1 font-extrabold">Ditta</th>
                <th className="w-[17%] px-3 py-1 text-right font-extrabold">Totale</th>
              </tr>
            </thead>
            <tbody>
              {righe.map((item) => {
                const view = getSellingItemView(item);
                return (
                  <tr key={item.uuid} className="border-b border-[#777] last:border-b-0">
                    <td className="px-3 py-1 font-medium uppercase">{view.code ? `${view.code} · ` : ''}{view.description}</td>
                    <td className="px-2 py-1 text-center font-bold">{view.quantity}</td>
                    <td className="px-3 py-1 text-right">{formatCurrency(view.unitPrice)}</td>
                    <td className="px-3 py-1 font-medium text-[#343434]">{item.company || '—'}</td>
                    <td className="px-3 py-1 text-right font-bold">{formatCurrency(view.lineTotal)}</td>
                  </tr>
                );
              })}
              {righe.length < 3 &&
                Array.from({ length: 3 - righe.length }).map((_, index) => (
                  <tr key={`vuota-${index}`} className="border-b border-[#777] last:border-b-0">
                    <td className="h-[30px] px-3" colSpan={5}>&nbsp;</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-3">
        <EtichettaSezione>PAGAMENTI</EtichettaSezione>
        <div className="border-[3px] border-[#3f3f3f]">
          <table className="w-full border-collapse text-[14px]">
            <thead>
              <tr className="border-b-2 border-[#555] bg-[#f3ece4] text-left text-[#161616]">
                <th className="w-[28%] px-4 py-1 font-extrabold">Data</th>
                <th className="w-[24%] px-4 py-1 font-extrabold">Importo</th>
                <th className="w-[26%] px-4 py-1 font-extrabold">Metodo</th>
                <th className="px-4 py-1 font-extrabold">Stato</th>
              </tr>
            </thead>
            <tbody>
              {deposits.length > 0 ? (
                deposits.map((deposit) => (
                  <tr key={deposit.uuid} className="border-b border-[#777] last:border-b-0">
                    <td className="px-4 py-1">{formatDate(deposit.date)}</td>
                    <td className="px-4 py-1 font-bold">{formatCurrency(deposit.amount)}</td>
                    <td className="px-4 py-1 font-medium">{deposit.method}</td>
                    <td className="px-4 py-1 font-extrabold">{deposit.collected ? 'INCASSATO' : 'DA INCASSARE'}</td>
                  </tr>
                ))
              ) : (
                <tr><td className="h-[30px] px-4" colSpan={4}>&nbsp;</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-3 border-2 border-[#555] bg-white px-3 py-2 text-[10.5px] font-medium leading-[1.45] text-[#252525]">
        <p className="font-bold">Saldo da effettuare secondo gli accordi di vendita e le condizioni sottoscritte.</p>
        <p className="mt-1">
          Il presente documento riepiloga articoli, importi e pagamenti registrati nel gestionale.
          L'eventuale documento fiscale/elettronico resta separato.
        </p>
      </section>

      <FirmaCliente destra={<p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#3f3f3f]">Soft Comfort · Palermo &amp; Bagheria</p>} />
    </main>
  );
}
