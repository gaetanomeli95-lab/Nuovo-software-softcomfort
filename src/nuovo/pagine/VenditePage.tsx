import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { SELECT_CLASSE, euro, useSedi } from '@/nuovo/dati';
import { COLORE_STATO, ETICHETTA_STATO, dataBreve, useVendite, type StatoVendita } from '@/nuovo/vendite';

export function StatoBadge({ stato }: { stato: StatoVendita }) {
  return (
    <span className={cn('inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold', COLORE_STATO[stato])}>
      {ETICHETTA_STATO[stato]}
    </span>
  );
}

export function SedeBadge({ nome }: { nome: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-[#fff3dc] px-1.5 py-0.5 text-xs font-bold text-[#7b5920]">
      <MapPin className="h-3 w-3" /> {nome}
    </span>
  );
}

export function VenditePage() {
  const vendite = useVendite();
  const sedi = useSedi();
  const [testo, setTesto] = useState('');
  const [sede, setSede] = useState('');
  const [stato, setStato] = useState('');
  const [soloDaSaldare, setSoloDaSaldare] = useState(false);

  const elenco = useMemo(() => {
    const t = testo.trim().toLowerCase();
    return (vendite.data ?? []).filter(
      (v) =>
        (!t || v.numero.toLowerCase().includes(t) || v.cliente_nome.toLowerCase().includes(t) || (v.cliente_telefono ?? '').includes(t)) &&
        (!sede || v.sede_id === sede) &&
        (!stato || v.stato === stato) &&
        (!soloDaSaldare || (v.residuo > 0 && v.stato !== 'annullata')),
    );
  }, [vendite.data, testo, sede, stato, soloDaSaldare]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Vendite"
        description="Cerca per numero, cliente o telefono. Si vedono le vendite di tutte le sedi: la sede è indicata su ognuna."
        actions={
          <Button asChild>
            <Link to="/vendite/nuova"><FilePlus2 className="mr-2 h-4 w-4" /> Nuova vendita</Link>
          </Button>
        }
      />

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <Input placeholder="Numero, cliente o telefono…" value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Cerca vendita" className="max-w-xs" />
        <select aria-label="Filtra per sede" className={cn(SELECT_CLASSE, 'w-48')} value={sede} onChange={(e) => setSede(e.target.value)}>
          <option value="">Tutte le sedi</option>
          {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
        <select aria-label="Filtra per stato" className={cn(SELECT_CLASSE, 'w-52')} value={stato} onChange={(e) => setStato(e.target.value)}>
          <option value="">Tutti gli stati</option>
          {(Object.keys(ETICHETTA_STATO) as StatoVendita[]).map((s) => <option key={s} value={s}>{ETICHETTA_STATO[s]}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={soloDaSaldare} onChange={(e) => setSoloDaSaldare(e.target.checked)} />
          Solo con saldo da pagare
        </label>
      </Card>

      {/* Telefono: una scheda per vendita */}
      <div className="space-y-2 sm:hidden">
        {vendite.isLoading && <p className="py-6 text-center text-sm text-muted-foreground">Caricamento…</p>}
        {elenco.map((v) => (
          <Link key={v.id} to={`/vendite/${v.id}`} className={cn('block rounded-2xl border bg-card p-3.5 shadow-sm active:bg-muted/60', v.stato === 'annullata' && 'opacity-60')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">{v.cliente_nome}</p>
                <p className="font-mono text-xs text-muted-foreground">{v.numero} · {dataBreve(v.data)}</p>
              </div>
              <div className="text-right">
                <p className={cn('text-base font-bold', v.residuo > 0 && v.stato !== 'annullata' ? 'text-red-700' : 'text-emerald-700')}>{euro(v.residuo)}</p>
                <p className="text-[11px] text-muted-foreground">da saldare su {euro(v.totale)}</p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <SedeBadge nome={v.sede_nome} />
              <StatoBadge stato={v.stato} />
              {v.venditore_nome && <span className="text-xs text-muted-foreground">{v.venditore_nome}</span>}
            </div>
          </Link>
        ))}
        {vendite.data && elenco.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nessuna vendita.</p>}
      </div>

      <Card className="hidden overflow-x-auto sm:block">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Numero</th>
              <th className="px-3 py-2">Data</th>
              <th className="px-3 py-2">Sede</th>
              <th className="px-3 py-2">Cliente</th>
              <th className="px-3 py-2">Venditore</th>
              <th className="px-3 py-2">Stato</th>
              <th className="px-3 py-2 text-right">Totale</th>
              <th className="px-3 py-2 text-right">Da saldare</th>
            </tr>
          </thead>
          <tbody>
            {vendite.isLoading && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Caricamento…</td></tr>}
            {elenco.map((v) => (
              <tr key={v.id} className={cn('border-b hover:bg-muted/40', v.stato === 'annullata' && 'opacity-60')}>
                <td className="px-3 py-2 font-mono font-semibold"><Link className="underline-offset-2 hover:underline" to={`/vendite/${v.id}`}>{v.numero}</Link></td>
                <td className="px-3 py-2">{dataBreve(v.data)}</td>
                <td className="px-3 py-2"><SedeBadge nome={v.sede_nome} /></td>
                <td className="px-3 py-2"><Link to={`/vendite/${v.id}`} className="font-medium">{v.cliente_nome}</Link></td>
                <td className="px-3 py-2 text-muted-foreground">{v.venditore_nome}</td>
                <td className="px-3 py-2"><StatoBadge stato={v.stato} /></td>
                <td className="px-3 py-2 text-right">{euro(v.totale)}</td>
                <td className={cn('px-3 py-2 text-right font-semibold', v.residuo > 0 && v.stato !== 'annullata' ? 'text-red-700' : 'text-emerald-700')}>{euro(v.residuo)}</td>
              </tr>
            ))}
            {vendite.data && elenco.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Nessuna vendita.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
