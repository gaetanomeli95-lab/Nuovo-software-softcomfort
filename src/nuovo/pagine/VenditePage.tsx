import { useEffect, useMemo } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { FilePlus2, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { SELECT_CLASSE, euro, useSedi } from '@/nuovo/dati';
import { COLORE_STATO, ETICHETTA_STATO, dataBreve, useArticoliVendite, useVendite, type StatoVendita, type VenditaRiepilogo } from '@/nuovo/vendite';

import { ColonnaOrdinabile, confronta, ripristinaPosizioneVendite, salvaPosizioneVendite } from './filtriTabelle';
import { normalizzaArticolo } from './articoliSimili';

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
  const articoli = useArticoliVendite();
  const [parametri, setParametri] = useSearchParams();
  const location = useLocation();
  const ritorno = location.pathname + location.search;
  const testo = parametri.get('q') ?? '';
  const sede = parametri.get('sede') ?? '';
  const stato = parametri.get('stato') ?? '';
  const venditore = parametri.get('venditore') ?? '';
  const cliente = parametri.get('cliente') ?? '';
  const dal = parametri.get('dal') ?? '';
  const al = parametri.get('al') ?? '';
  const soloDaSaldare = parametri.get('saldo') === '1';
  const ordine = parametri.get('ordina') ?? 'data';
  const direzione = parametri.get('dir') === 'asc' ? 'asc' : 'desc';
  const filtro = (chiave: string, valore: string) => setParametri(p => {
    const next = new URLSearchParams(p);
    if (valore) next.set(chiave, valore); else next.delete(chiave);
    return next;
  }, { replace: true });
  const ordina = (k: string) => setParametri(p => {
    const next = new URLSearchParams(p);
    next.set('ordina', k); next.set('dir', ordine === k && direzione === 'asc' ? 'desc' : 'asc');
    return next;
  }, { replace: true });
  const colonna = (k: string, label: string, align: 'left' | 'right' = 'left') =>
    <ColonnaOrdinabile attiva={ordine === k} direzione={direzione} onClick={() => ordina(k)} align={align}>{label}</ColonnaOrdinabile>;
  const venditori = useMemo(() => [...new Map((vendite.data ?? []).map(v => [v.venditore_id, v.venditore_nome ?? '—'])).entries()].sort((a,b) => confronta(a[1],b[1])), [vendite.data]);
  const articoloPerVendita = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of articoli.data ?? []) m.set(a.vendita_id, (m.get(a.vendita_id) ?? '') + ' ' + normalizzaArticolo(a.descrizione) + ' ' + normalizzaArticolo(a.codice));
    return m;
  }, [articoli.data]);
  const elenco = useMemo(() => {
    const t = normalizzaArticolo(testo);
    const chiavi: Record<string, (v: VenditaRiepilogo) => string | number | null> = {
      numero: v => v.numero, data: v => v.data, sede: v => v.sede_nome,
      cliente: v => v.cliente_nome, venditore: v => v.venditore_nome, stato: v => ETICHETTA_STATO[v.stato],
      totale: v => Number(v.totale), residuo: v => Number(v.residuo),
    };
    const get = chiavi[ordine] ?? chiavi.data;
    return (vendite.data ?? []).filter(v =>
      (!t || [v.numero,v.cliente_nome,v.cliente_telefono].some(x => normalizzaArticolo(x).includes(t)) || (articoloPerVendita.get(v.id) ?? '').includes(t)) &&
      (!sede || v.sede_id === sede) && (!stato || v.stato === stato) &&
      (!venditore || v.venditore_id === venditore) && (!cliente || v.cliente_id === cliente) &&
      (!dal || v.data >= dal) && (!al || v.data <= al) &&
      (!soloDaSaldare || (v.residuo > 0 && v.stato !== 'annullata'))
    ).sort((a,b) => (direzione === 'asc' ? 1 : -1) * confronta(get(a),get(b)));
  }, [vendite.data, testo, sede, stato, venditore, cliente, dal, al, soloDaSaldare, articoloPerVendita, ordine, direzione]);
  useEffect(() => {
    if (!vendite.isLoading && !articoli.isLoading) {
      const frame = requestAnimationFrame(() => ripristinaPosizioneVendite(ritorno));
      return () => cancelAnimationFrame(frame);
    }
  }, [ritorno, vendite.isLoading, articoli.isLoading]);
  const linkProps = { state: { ritornoVendite: ritorno }, onClick: () => salvaPosizioneVendite(ritorno) };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Vendite"
        description="Cerca per numero, cliente, telefono, articolo o codice. Si vedono le vendite di tutte le sedi: la sede è indicata su ognuna."
        actions={
          <Button asChild>
            <Link to="/vendite/nuova"><FilePlus2 className="mr-2 h-4 w-4" /> Nuova vendita</Link>
          </Button>
        }
      />

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <Input placeholder="Numero, cliente, telefono, articolo…" value={testo} onChange={(e) => filtro('q', e.target.value)} aria-label="Cerca vendita" className="max-w-xs" />
        <select aria-label="Filtra per sede" className={cn(SELECT_CLASSE, 'w-48')} value={sede} onChange={(e) => filtro('sede', e.target.value)}>
          <option value="">Tutte le sedi</option>
          {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
        <select aria-label="Filtra per stato" className={cn(SELECT_CLASSE, 'w-52')} value={stato} onChange={(e) => filtro('stato', e.target.value)}>
          <option value="">Tutti gli stati</option>
          {(Object.keys(ETICHETTA_STATO) as StatoVendita[]).map((s) => <option key={s} value={s}>{ETICHETTA_STATO[s]}</option>)}
        </select>
        <select aria-label="Filtra per venditore" className={cn(SELECT_CLASSE, 'w-48')} value={venditore} onChange={e => filtro('venditore', e.target.value)}>
          <option value="">Tutti i venditori</option>
          {venditori.map(([id,nome]) => <option key={id} value={id}>{nome}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">Dal <Input aria-label="Data da" type="date" className="w-36" value={dal} onChange={e => filtro('dal', e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm">Al <Input aria-label="Data a" type="date" className="w-36" value={al} onChange={e => filtro('al', e.target.value)} /></label>
        {cliente && <Button variant="outline" size="sm" onClick={() => filtro('cliente', '')}>Cliente: {vendite.data?.find(v => v.cliente_id === cliente)?.cliente_nome ?? 'Selezionato'} ×</Button>}
        <Button variant="ghost" size="sm" onClick={() => setParametri({}, {replace: true})}>Azzera filtri</Button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={soloDaSaldare} onChange={(e) => filtro('saldo', e.target.checked ? '1' : '')} />
          Solo con saldo da pagare
        </label>
      </Card>

      {articoli.isError && <p role="alert" className="text-sm text-destructive">Ricerca articoli non disponibile. Riprova aggiornando la pagina.</p>}
      <div className="flex items-center gap-2 sm:hidden"><span className="text-xs text-muted-foreground">Ordina</span><select aria-label="Ordina vendite" className={SELECT_CLASSE} value={ordine} onChange={e => ordina(e.target.value)}>{[['data','Data'],['numero','Numero'],['sede','Sede'],['cliente','Cliente'],['venditore','Venditore'],['stato','Stato'],['totale','Totale'],['residuo','Da saldare']].map(([k,l]) => <option key={k} value={k}>{l}</option>)}</select><Button variant="outline" size="sm" onClick={() => ordina(ordine)}>{direzione === 'asc' ? '↑' : '↓'}</Button></div>
      {/* Telefono: una scheda per vendita */}
      <div className="space-y-2 sm:hidden">
        {vendite.isLoading && <p className="py-6 text-center text-sm text-muted-foreground">Caricamento…</p>}
        {elenco.map((v) => (
          <Link key={v.id} to={`/vendite/${v.id}`} {...linkProps} className={cn('block rounded-2xl border bg-card p-3.5 shadow-sm active:bg-muted/60', v.stato === 'annullata' && 'opacity-60')}>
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
              {colonna('numero', 'Numero')}
              {colonna('data', 'Data')}
              {colonna('sede', 'Sede')}
              {colonna('cliente', 'Cliente')}
              {colonna('venditore', 'Venditore')}
              {colonna('stato', 'Stato')}
              {colonna('totale', 'Totale', 'right')}
              {colonna('residuo', 'Da saldare', 'right')}
            </tr>
          </thead>
          <tbody>
            {vendite.isLoading && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Caricamento…</td></tr>}
            {elenco.map((v) => (
              <tr key={v.id} className={cn('border-b hover:bg-muted/40', v.stato === 'annullata' && 'opacity-60')}>
                <td className="px-3 py-2 font-mono font-semibold"><Link className="underline-offset-2 hover:underline" to={`/vendite/${v.id}`} {...linkProps}>{v.numero}</Link></td>
                <td className="px-3 py-2">{dataBreve(v.data)}</td>
                <td className="px-3 py-2"><SedeBadge nome={v.sede_nome} /></td>
                <td className="px-3 py-2"><Link to={`/vendite/${v.id}`} {...linkProps} className="font-medium">{v.cliente_nome}</Link></td>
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
