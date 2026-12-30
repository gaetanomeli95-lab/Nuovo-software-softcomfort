import { Fragment, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookmarkCheck, Minus, Package, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { cn } from '@/lib/utils';
import { db } from '@/nuovo/supabase';
import { SceltaAzienda } from '@/nuovo/SceltaAzienda';
import { ImpegnaArticolo, ModificaArticolo } from './ArticoloFinestre';
import { useSessione } from '@/nuovo/auth/Sessione';
import {
  SELECT_CLASSE,
  messaggioErrore,
  useArticoli,
  useAziende,
  useImpegni,
  useSedi,
  type Articolo,
  type Impegno,
  type Ubicazione,
} from '@/nuovo/dati';

const VUOTO = { codice: '', descrizione: '', azienda_id: '', sede_id: '', posizione: '', quantita: '1', prezzo_vendita: '' };

export function MagazzinoPage() {
  const { profilo } = useSessione();
  const vedeCosti = profilo?.livello === 3;
  const qc = useQueryClient();
  const articoli = useArticoli();
  const aziende = useAziende();
  const impegni = useImpegni();
  const sedi = useSedi();
  const [ubicazione, setUbicazione] = useState<Ubicazione>('magazzino');
  const [filtro, setFiltro] = useState('');
  const [soloImpegnati, setSoloImpegnati] = useState(false);
  const [inModifica, setInModifica] = useState<Articolo | null>(null);
  const [daImpegnare, setDaImpegnare] = useState<Articolo | null>(null);
  const [nuovo, setNuovo] = useState(VUOTO);

  const costi = useQuery({
    queryKey: ['articoli_costi'],
    enabled: vedeCosti,
    queryFn: async () => {
      const { data, error } = await db().from('articoli_costi').select('articolo_id, prezzo_acquisto');
      if (error) throw error;
      return new Map((data ?? []).map((c) => [c.articolo_id as string, c.prezzo_acquisto as number | null]));
    },
  });

  const nomeAzienda = useMemo(() => new Map((aziende.data ?? []).map((a) => [a.id, a.nome])), [aziende.data]);
  const nomeSede = useMemo(() => new Map((sedi.data ?? []).map((s) => [s.id, s.nome])), [sedi.data]);

  const impegniArticolo = useMemo(() => {
    const m = new Map<string, Impegno[]>();
    for (const i of impegni.data ?? []) m.set(i.articolo_id, [...(m.get(i.articolo_id) ?? []), i]);
    return m;
  }, [impegni.data]);

  const ricarica = () => void qc.invalidateQueries({ queryKey: ['articoli'] });

  const crea = useMutation({
    mutationFn: async () => {
      const { error } = await db().from('articoli').insert({
        codice: nuovo.codice.trim() || null,
        descrizione: nuovo.descrizione.trim(),
        azienda_id: nuovo.azienda_id || null,
        ubicazione,
        sede_id: ubicazione === 'expo' ? nuovo.sede_id || null : null,
        posizione: nuovo.posizione.trim() || null,
        quantita: Math.max(0, Math.floor(Number(nuovo.quantita) || 0)),
        prezzo_vendita: nuovo.prezzo_vendita === '' ? null : Number(nuovo.prezzo_vendita),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNuovo({ ...VUOTO, azienda_id: nuovo.azienda_id, sede_id: nuovo.sede_id });
      ricarica();
      toast.success('Articolo aggiunto');
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const aggiorna = useMutation({
    mutationFn: async ({ id, campi }: { id: string; campi: Partial<Articolo> }) => {
      const { error } = await db().from('articoli').update(campi).eq('id', id);
      if (error) throw error;
    },
    onSuccess: ricarica,
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const rettifica = useMutation({
    mutationFn: async ({ id, differenza }: { id: string; differenza: number }) => {
      const { error } = await db().rpc('rettifica_giacenza', { articolo: id, differenza });
      if (error) throw error;
    },
    onSuccess: ricarica,
    onError: (e) => {
      toast.error(messaggioErrore(e));
      ricarica();
    },
  });

  const libera = useMutation({
    mutationFn: async (i: Impegno) => {
      const { error } = await db().rpc('libera_impegno', { impegno: i.id });
      if (error) throw error;
    },
    onSuccess: () => toast.success('Impegno tolto: la merce è di nuovo disponibile'),
    onError: (e) => toast.error(messaggioErrore(e)),
    onSettled: () => {
      ricarica();
      void qc.invalidateQueries({ queryKey: ['impegni'] });
    },
  });

  const salvaCosto = useMutation({
    mutationFn: async ({ id, prezzo }: { id: string; prezzo: number | null }) => {
      const { error } = await db().from('articoli_costi').upsert({ articolo_id: id, prezzo_acquisto: prezzo });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['articoli_costi'] }),
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  function onCrea(e: FormEvent) {
    e.preventDefault();
    if (!nuovo.descrizione.trim()) return toast.error('Scrivi la descrizione');
    if (!nuovo.azienda_id) return toast.error('Scegli l’azienda');
    if (ubicazione === 'expo' && !nuovo.sede_id) return toast.error('Scegli in quale sede è esposto');
    crea.mutate();
  }

  const testo = filtro.trim().toLowerCase();
  const quiImpegnati = (articoli.data ?? []).filter((a) => a.ubicazione === ubicazione && impegniArticolo.has(a.id)).length;
  const elenco = (articoli.data ?? []).filter(
    (a) =>
      a.ubicazione === ubicazione &&
      (!soloImpegnati || quiImpegnati === 0 || impegniArticolo.has(a.id)) &&
      (!testo ||
        a.descrizione.toLowerCase().includes(testo) ||
        (a.codice ?? '').toLowerCase().includes(testo) ||
        (nomeAzienda.get(a.azienda_id ?? '') ?? '').toLowerCase().includes(testo) ||
        (impegniArticolo.get(a.id) ?? []).some((i) => (i.clienti?.nome ?? '').toLowerCase().includes(testo))),
  );


  // Controlli di una riga, usati sia nella tabella (computer) sia nelle schede (telefono).
  const quantita = (a: Articolo) => (
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      aria-label={`Togli un pezzo di ${a.descrizione}`}
                      disabled={a.quantita === 0 || rettifica.isPending}
                      onClick={() => rettifica.mutate({ id: a.id, differenza: -1 })}
                    >
                      <Minus className="h-3 w-3" />
                    </Button>
                    <span className={cn('w-8 text-center font-semibold', a.quantita === 0 && 'text-destructive')}>{a.quantita}</span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      aria-label={`Aggiungi un pezzo di ${a.descrizione}`}
                      disabled={rettifica.isPending}
                      onClick={() => rettifica.mutate({ id: a.id, differenza: 1 })}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
  );
  const prezzo = (a: Articolo) => (
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    aria-label={`Prezzo di ${a.descrizione}`}
                    defaultValue={a.prezzo_vendita ?? ''}
                    key={`${a.id}-${a.prezzo_vendita ?? ''}`}
                    className="h-8 w-28"
                    onBlur={(e) => {
                      const v = e.target.value === '' ? null : Number(e.target.value);
                      if (v !== a.prezzo_vendita) aggiorna.mutate({ id: a.id, campi: { prezzo_vendita: v } });
                    }}
                  />
  );
  const costo = (a: Articolo) => (
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      aria-label={`Prezzo di acquisto di ${a.descrizione}`}
                      defaultValue={costi.data?.get(a.id) ?? ''}
                      key={`${a.id}-${costi.data?.get(a.id) ?? ''}`}
                      className="h-8 w-28"
                      onBlur={(e) => {
                        const v = e.target.value === '' ? null : Number(e.target.value);
                        if (v !== (costi.data?.get(a.id) ?? null)) salvaCosto.mutate({ id: a.id, prezzo: v });
                      }}
                    />
  );
  const togli = (a: Articolo) => (
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Togli ${a.descrizione} dall'elenco`}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    }
                    title="Togliere l’articolo dall’elenco?"
                    description={`“${a.descrizione}” non comparirà più tra la merce disponibile. Le vendite già fatte restano.`}
                    confirmLabel="Togli"
                    destructive
                    onConfirm={() => aggiorna.mutateAsync({ id: a.id, campi: { attivo: false } }).catch(() => undefined)}
                  />
  );

  const etichetteImpegno = (a: Articolo) =>
    (impegniArticolo.get(a.id) ?? []).map((i) => (
      <div key={i.id} className="mt-1 flex w-fit items-center gap-1.5 rounded-md border border-amber-400 bg-amber-100 py-0.5 pl-2 pr-1 text-xs text-amber-900">
        <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
        <span>
          <b>{i.quantita} {i.quantita === 1 ? 'impegnato' : 'impegnati'} per {i.clienti?.nome ?? 'cliente'}</b>
          {` · dal ${new Date(i.created_at).toLocaleDateString('it-IT')}`}{i.profili && ` (${i.profili.nome})`}{i.nota && ` · ${i.nota}`}
        </span>
        <ConfirmDialog
          trigger={<button type="button" className="rounded p-1 hover:bg-amber-200" aria-label={`Togli l'impegno per ${i.clienti?.nome ?? 'il cliente'}`}><X className="h-3.5 w-3.5" /></button>}
          title="Togliere l’impegno?"
          description={`${i.quantita} × “${a.descrizione}” non sarà più riservato a ${i.clienti?.nome ?? 'questo cliente'} e tornerà disponibile per tutti.`}
          confirmLabel="Togli impegno"
          onConfirm={() => libera.mutateAsync(i).catch(() => undefined)}
        />
      </div>
    ));
  const azioni = (a: Articolo) => (
    <div className="flex items-center justify-end gap-1.5">
      <Button variant="outline" size="sm" className="h-8" onClick={() => setInModifica(a)} aria-label={`Modifica ${a.descrizione}`}>
        <Pencil className="mr-1.5 h-3.5 w-3.5" /> Modifica
      </Button>
      <Button variant="outline" size="sm" className="h-8 border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100" disabled={a.quantita === 0} onClick={() => setDaImpegnare(a)} aria-label={`Impegna ${a.descrizione} per un cliente`}>
        <BookmarkCheck className="mr-1.5 h-3.5 w-3.5" /> Impegna
      </Button>
      {togli(a)}
    </div>
  );

  return (
    <div className="space-y-5">
      {inModifica && <ModificaArticolo articolo={inModifica} onChiudi={() => setInModifica(null)} />}
      {daImpegnare && <ImpegnaArticolo articolo={daImpegnare} onChiudi={() => setDaImpegnare(null)} />}
      <PageHeader title="Magazzino ed expo" description="La merce si scala da sola quando viene venduta e torna disponibile se la vendita viene annullata." />

      <div className="flex gap-2" role="tablist">
        {(['magazzino', 'expo'] as Ubicazione[]).map((u) => (
          <Button
            key={u}
            role="tab"
            aria-selected={ubicazione === u}
            variant={ubicazione === u ? 'default' : 'outline'}
            onClick={() => setUbicazione(u)}
          >
            {u === 'magazzino' ? 'Magazzino' : 'Expo (esposizione)'}
          </Button>
        ))}
      </div>

      <Card className="p-4">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <Package className="h-4 w-4" /> Nuovo articolo {ubicazione === 'expo' ? 'in esposizione' : 'in magazzino'}
        </h2>
        <form onSubmit={onCrea} className="grid gap-3 sm:grid-cols-4 lg:grid-cols-8" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="art-codice">Codice</Label>
            <Input id="art-codice" value={nuovo.codice} onChange={(e) => setNuovo({ ...nuovo, codice: e.target.value })} />
          </div>
          <div className="space-y-1.5 sm:col-span-3 lg:col-span-2">
            <Label htmlFor="art-desc">Descrizione</Label>
            <Input id="art-desc" value={nuovo.descrizione} onChange={(e) => setNuovo({ ...nuovo, descrizione: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="art-azienda">Azienda</Label>
            <SceltaAzienda id="art-azienda" valore={nuovo.azienda_id} onChange={(id) => setNuovo((n) => ({ ...n, azienda_id: id }))} />
          </div>
          {ubicazione === 'expo' ? (
            <div className="space-y-1.5">
              <Label htmlFor="art-sede">Sede</Label>
              <select id="art-sede" className={SELECT_CLASSE} value={nuovo.sede_id} onChange={(e) => setNuovo({ ...nuovo, sede_id: e.target.value })}>
                <option value="">Scegli…</option>
                {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="art-pos">Posizione</Label>
              <Input id="art-pos" placeholder="es. Scaffale B3" value={nuovo.posizione} onChange={(e) => setNuovo({ ...nuovo, posizione: e.target.value })} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="art-qta">Quantità</Label>
            <Input id="art-qta" type="number" min={0} value={nuovo.quantita} onChange={(e) => setNuovo({ ...nuovo, quantita: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="art-prezzo">Prezzo vendita €</Label>
            <Input id="art-prezzo" type="number" min={0} step="0.01" value={nuovo.prezzo_vendita} onChange={(e) => setNuovo({ ...nuovo, prezzo_vendita: e.target.value })} />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={crea.isPending}><Plus className="mr-1 h-4 w-4" /> Aggiungi</Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-x-auto">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Input placeholder="Cerca articolo, codice, azienda o cliente…" value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Cerca articolo" className="max-w-sm" />
          {quiImpegnati > 0 && (
            <Button size="sm" variant="outline" aria-pressed={soloImpegnati} onClick={() => setSoloImpegnati((v) => !v)}
              className={cn('border-amber-400 text-amber-900 hover:bg-amber-100', soloImpegnati ? 'bg-amber-200' : 'bg-amber-50')}>
              <BookmarkCheck className="mr-1.5 h-4 w-4" /> {soloImpegnati ? 'Mostra tutti' : `Solo impegnati (${quiImpegnati})`}
            </Button>
          )}
        </div>
        <ul className="divide-y sm:hidden">
          {elenco.map((a) => (
            <li key={a.id} className={cn('space-y-2 px-3 py-3', impegniArticolo.has(a.id) && 'bg-amber-50')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{a.descrizione}</p>
                  <p className="text-xs text-muted-foreground">
                    {[a.codice, nomeAzienda.get(a.azienda_id ?? '') ?? 'azienda mancante', ubicazione === 'expo' ? nomeSede.get(a.sede_id ?? '') : a.posizione].filter(Boolean).join(' · ')}
                  </p>
                  {etichetteImpegno(a)}
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div><p className="mb-1 text-[11px] font-semibold uppercase text-muted-foreground">Disponibili</p>{quantita(a)}</div>
                <div><p className="mb-1 text-[11px] font-semibold uppercase text-muted-foreground">Prezzo vendita</p>{prezzo(a)}</div>
                {vedeCosti && <div><p className="mb-1 text-[11px] font-semibold uppercase text-muted-foreground">Acquisto</p>{costo(a)}</div>}
              </div>
              {azioni(a)}
            </li>
          ))}
          {articoli.data && elenco.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nessun articolo.</li>}
        </ul>
        <table className="hidden w-full text-sm sm:table">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Codice</th>
              <th className="px-3 py-2">Descrizione</th>
              <th className="px-3 py-2">Azienda</th>
              <th className="px-3 py-2">{ubicazione === 'expo' ? 'Sede' : 'Posizione'}</th>
              <th className="px-3 py-2 text-center">Disponibili</th>
              <th className="px-3 py-2">Prezzo vendita</th>
              {vedeCosti && <th className="px-3 py-2">Prezzo acquisto</th>}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {elenco.map((a) => (
              <Fragment key={a.id}>
              <tr className={cn(impegniArticolo.has(a.id) ? 'bg-amber-50' : 'border-b')}>
                <td className="px-3 py-1.5 font-mono text-xs">{a.codice}</td>
                <td className="px-3 py-1.5 font-medium">{a.descrizione}</td>
                <td className="px-3 py-1.5">{nomeAzienda.get(a.azienda_id ?? '') ?? <span className="text-destructive">manca</span>}</td>
                <td className="px-3 py-1.5">{ubicazione === 'expo' ? nomeSede.get(a.sede_id ?? '') : a.posizione}</td>
                <td className="px-3 py-1.5">
                  {quantita(a)}
                </td>
                <td className="px-2 py-1.5">
                  {prezzo(a)}
                </td>
                {vedeCosti && (
                  <td className="px-2 py-1.5">
                    {costo(a)}
                  </td>
                )}
                <td className="px-3 py-1.5 text-right">
                  {azioni(a)}
                </td>
              </tr>
              {impegniArticolo.has(a.id) && (
                <tr className="border-b bg-amber-50">
                  <td />
                  <td colSpan={vedeCosti ? 7 : 6} className="px-3 pb-2">{etichetteImpegno(a)}</td>
                </tr>
              )}
              </Fragment>
            ))}
            {articoli.data && elenco.length === 0 && (
              <tr><td colSpan={vedeCosti ? 8 : 7} className="px-3 py-6 text-center text-muted-foreground">Nessun articolo.</td></tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
