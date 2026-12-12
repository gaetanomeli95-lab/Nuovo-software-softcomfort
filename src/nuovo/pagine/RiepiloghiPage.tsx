import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { downloadTextFile, toCsv } from '@/lib/export';
import { db } from '@/nuovo/supabase';
import { SELECT_CLASSE, euro, useSedi } from '@/nuovo/dati';
import { ETICHETTA_METODO, dataBreve, useVendite } from '@/nuovo/vendite';
import { calcolaRiepilogo, intervallo, nelPeriodo, type IncassoPerRiepilogo, type Periodo } from '@/nuovo/riepiloghi';

interface Pagamento {
  id: string;
  importo: number;
  metodo: string;
  data: string;
  stato: 'da_incassare' | 'incassato';
  incassato_il: string | null;
  note: string | null;
  vendite: { numero: string; sede_id: string; clienti: { nome: string } | null; sedi: { nome: string } | null } | null;
  registrato: { nome: string } | null;
  confermato: { nome: string } | null;
}

const PERIODI: [Periodo, string][] = [
  ['oggi', 'Oggi'],
  ['settimana', 'Questa settimana'],
  ['mese', 'Questo mese'],
  ['mese_scorso', 'Mese scorso'],
  ['anno', 'Quest’anno'],
  ['personalizzato', 'Dal… al…'],
];

function Riquadro({ titolo, valore, nota, colore }: { titolo: string; valore: string; nota?: string; colore?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{titolo}</p>
      <p className={cn('mt-1 text-2xl font-bold', colore)}>{valore}</p>
      {nota && <p className="mt-1 text-xs text-muted-foreground">{nota}</p>}
    </Card>
  );
}

function Tabella({ titolo, righe, etichetta }: { titolo: string; righe: { nome: string; totale: number; numero: number }[]; etichetta?: (n: string) => string }) {
  return (
    <Card>
      <h2 className="border-b px-4 py-2 font-semibold">{titolo}</h2>
      <table className="w-full text-sm">
        <tbody>
          {righe.map((r) => (
            <tr key={r.nome} className="border-b last:border-0">
              <td className="px-4 py-2">{etichetta ? etichetta(r.nome) : r.nome}</td>
              <td className="px-4 py-2 text-right text-muted-foreground">{r.numero}</td>
              <td className="px-4 py-2 text-right font-semibold">{euro(r.totale)}</td>
            </tr>
          ))}
          {righe.length === 0 && <tr><td className="px-4 py-3 text-muted-foreground">Nessun dato nel periodo.</td></tr>}
        </tbody>
      </table>
    </Card>
  );
}

export function RiepiloghiPage() {
  const vendite = useVendite();
  const sedi = useSedi();
  const [periodo, setPeriodo] = useState<Periodo>('mese');
  const [personal, setPersonal] = useState(() => intervallo('mese'));
  const [sede, setSede] = useState('');

  const pagamenti = useQuery({
    queryKey: ['pagamenti'],
    queryFn: async () => {
      const { data, error } = await db()
        .from('acconti')
        .select('id, importo, metodo, data, stato, incassato_il, note, vendite(numero, sede_id, clienti(nome), sedi(nome)), registrato:profili!acconti_registrato_da_fkey(nome), confermato:profili!acconti_incassato_da_fkey(nome)')
        .order('data', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Pagamento[];
    },
  });

  const i = periodo === 'personalizzato' ? personal : intervallo(periodo);

  const dati = useMemo(() => {
    const v = (vendite.data ?? []).filter((x) => !sede || x.sede_id === sede);
    const p = (pagamenti.data ?? []).filter((x) => !sede || x.vendite?.sede_id === sede);
    const incassi: IncassoPerRiepilogo[] = p.map((x) => ({
      importo: Number(x.importo),
      metodo: x.metodo,
      data: x.data,
      stato: x.stato,
      sede: x.vendite?.sedi?.nome ?? '—',
    }));
    return {
      r: calcolaRiepilogo(v, incassi, i),
      elenco: p.filter((x) => nelPeriodo(x.data, i)),
    };
  }, [vendite.data, pagamenti.data, sede, i]);

  function esporta() {
    const righe: unknown[][] = [['Data', 'Vendita', 'Cliente', 'Sede', 'Modalità', 'Importo', 'Stato', 'Registrato da', 'Confermato da', 'Confermato il', 'Note']];
    for (const x of dati.elenco) {
      righe.push([
        dataBreve(x.data), x.vendite?.numero, x.vendite?.clienti?.nome, x.vendite?.sedi?.nome,
        ETICHETTA_METODO[x.metodo] ?? x.metodo, String(x.importo).replace('.', ','),
        x.stato === 'incassato' ? 'Incassato' : 'Da incassare', x.registrato?.nome, x.confermato?.nome,
        dataBreve(x.incassato_il), x.note,
      ]);
    }
    downloadTextFile(`incassi_${i.dal}_${i.al}.csv`, '﻿' + toCsv(righe), 'text/csv;charset=utf-8');
  }

  const r = dati.r;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Riepiloghi"
        description="Venduto, incassato e crediti. È un riepilogo gestionale: per la contabilità fiscale fa fede il commercialista."
        actions={<Button variant="outline" onClick={esporta} disabled={dati.elenco.length === 0}><Download className="mr-2 h-4 w-4" /> Esporta incassi (Excel)</Button>}
      />

      <Card className="flex flex-wrap items-center gap-2 p-3">
        {PERIODI.map(([id, nome]) => (
          <Button key={id} size="sm" variant={periodo === id ? 'default' : 'outline'} onClick={() => setPeriodo(id)}>{nome}</Button>
        ))}
        {periodo === 'personalizzato' && (
          <>
            <Input type="date" aria-label="Dal" className="w-40" value={personal.dal} onChange={(e) => setPersonal({ ...personal, dal: e.target.value })} />
            <Input type="date" aria-label="Al" className="w-40" value={personal.al} onChange={(e) => setPersonal({ ...personal, al: e.target.value })} />
          </>
        )}
        <select aria-label="Sede" className={cn(SELECT_CLASSE, 'ml-auto w-48')} value={sede} onChange={(e) => setSede(e.target.value)}>
          <option value="">Tutte le sedi</option>
          {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
      </Card>
      <p className="text-sm text-muted-foreground">Periodo: {dataBreve(i.dal)} – {dataBreve(i.al)}</p>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Riquadro titolo="Venduto" valore={euro(r.venduto)} nota={`${r.numeroVendite} vendite (annullate escluse)`} />
        <Riquadro titolo="Incassato (verde)" valore={euro(r.incassato)} nota="Pagamenti confermati da Ester" colore="text-emerald-700" />
        <Riquadro titolo="Da verificare (rosso)" valore={euro(r.daVerificare)} nota="Registrati dai venditori, non ancora confermati" colore="text-red-700" />
        <Riquadro titolo="Crediti aperti" valore={euro(r.creditiAperti)} nota="Quanto devono ancora i clienti, su tutte le vendite" colore="text-amber-700" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tabella titolo="Incassato per modalità" righe={r.incassatoPerMetodo} etichetta={(n) => ETICHETTA_METODO[n] ?? n} />
        <Tabella titolo="Incassato per sede" righe={r.incassatoPerSede} />
        <Tabella titolo="Venduto per sede" righe={r.vendutoPerSede} />
        <Tabella titolo="Venduto per venditore" righe={r.vendutoPerVenditore} />
      </div>

      <Card className="overflow-x-auto">
        <h2 className="border-b px-4 py-2 font-semibold">Pagamenti del periodo</h2>
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Data</th><th className="px-3 py-2">Vendita</th><th className="px-3 py-2">Cliente</th>
              <th className="px-3 py-2">Sede</th><th className="px-3 py-2">Modalità</th><th className="px-3 py-2">Stato</th>
              <th className="px-3 py-2 text-right">Importo</th>
            </tr>
          </thead>
          <tbody>
            {dati.elenco.map((x) => (
              <tr key={x.id} className="border-b">
                <td className="px-3 py-2">{dataBreve(x.data)}</td>
                <td className="px-3 py-2 font-mono">{x.vendite?.numero}</td>
                <td className="px-3 py-2">{x.vendite?.clienti?.nome}</td>
                <td className="px-3 py-2">{x.vendite?.sedi?.nome}</td>
                <td className="px-3 py-2">{ETICHETTA_METODO[x.metodo] ?? x.metodo}</td>
                <td className="px-3 py-2">
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold text-white', x.stato === 'incassato' ? 'bg-emerald-600' : 'bg-red-600')}>
                    {x.stato === 'incassato' ? `Incassato${x.confermato ? ` (${x.confermato.nome})` : ''}` : 'Da incassare'}
                  </span>
                </td>
                <td className="px-3 py-2 text-right font-semibold">{euro(x.importo)}</td>
              </tr>
            ))}
            {pagamenti.data && dati.elenco.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">Nessun pagamento nel periodo.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
