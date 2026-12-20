import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CalendarClock, CheckCircle2, CircleDollarSign, Loader2, Printer, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { cn } from '@/lib/utils';
import { db } from '@/nuovo/supabase';
import { useSessione } from '@/nuovo/auth/Sessione';
import { SELECT_CLASSE, euro, messaggioErrore } from '@/nuovo/dati';
import { ETICHETTA_ORIGINE } from './venditaBozza';
import { ETICHETTA_METODO, dataBreve, useVendita, type Acconto, type RigaVendita } from '@/nuovo/vendite';
import { SedeBadge, StatoBadge } from './VenditePage';
import { idSaldo } from '@/nuovo/riepiloghi';
import { AllegatiVendita } from '@/nuovo/allegati';
import { AggiungiRiga, CorreggiAcconto, CorreggiRiga, CorreggiVendita } from './CorrezioniAdmin';

const COLORE_ORIGINE = {
  magazzino: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  expo: 'border-sky-300 bg-sky-50 text-sky-800',
  da_ordinare: 'border-amber-300 bg-amber-50 text-amber-800',
} as const;

function Spunta({
  etichetta,
  attivo,
  data,
  modificabile,
  disabilitata,
  onCambia,
}: {
  etichetta: string;
  attivo: boolean;
  data: string | null;
  modificabile: boolean;
  disabilitata?: boolean;
  onCambia: (v: boolean) => void;
}) {
  if (!modificabile) {
    return (
      <span className={cn('rounded-md px-1.5 py-0.5 text-xs', attivo ? 'bg-emerald-100 font-semibold text-emerald-900' : 'bg-muted text-muted-foreground')}>
        {etichetta}{attivo && data ? ` ${dataBreve(data)}` : ''}
      </span>
    );
  }
  return (
    <label className={cn('flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs', attivo ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900' : 'bg-background', disabilitata && 'cursor-not-allowed opacity-50')}>
      <input type="checkbox" className="h-3.5 w-3.5" checked={attivo} disabled={disabilitata} onChange={(e) => onCambia(e.target.checked)} />
      {etichetta}{attivo && data ? ` ${dataBreve(data)}` : ''}
    </label>
  );
}

type NotaVendita = { id: string; testo: string; created_at: string; updated_at: string; autore: { nome: string } | null; modificatore: { nome: string } | null };
function NoteVendita({ venditaId, notaOriginale }: { venditaId: string; notaOriginale: string | null }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<{ id: string | null; originale: boolean; testo: string } | null>(null);
  const note = useQuery({
    queryKey: ['note-vendita', venditaId],
    queryFn: async () => {
      const { data, error } = await db().from('vendita_note').select('id,testo,created_at,updated_at,autore:profili!vendita_note_autore_id_fkey(nome),modificatore:profili!vendita_note_modificato_da_fkey(nome)').eq('vendita_id', venditaId).order('created_at');
      if (error) throw error;
      return (data ?? []) as unknown as NotaVendita[];
    },
  });
  const salva = useMutation({
    mutationFn: async () => {
      if (!edit) return;
      const { error } = await db().rpc('salva_nota_vendita', { vendita: venditaId, testo: edit.testo, nota_id: edit.id, nota_originale: edit.originale });
      if (error) throw error;
    },
    onSuccess: () => { setEdit(null); void qc.invalidateQueries({queryKey: ['note-vendita', venditaId]}); void qc.invalidateQueries({queryKey: ['vendita', venditaId]}); void qc.invalidateQueries({queryKey: ['vendite']}); toast.success('Nota salvata'); },
    onError: e => toast.error(messaggioErrore(e)),
  });
  return <Card className="space-y-3 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Note della vendita</h2><Button size="sm" variant="outline" onClick={() => setEdit({id:null,originale:false,testo:''})}>Aggiungi nota</Button></div>
    <div className="rounded-lg border p-3 text-sm"><div className="flex justify-between gap-2"><span className="font-semibold">Nota originale</span><Button variant="ghost" size="sm" onClick={() => setEdit({id:null,originale:true,testo:notaOriginale ?? ''})}>Modifica</Button></div><p className="whitespace-pre-wrap">{notaOriginale || 'Nessuna nota originale'}</p></div>
    {note.isError && <p role="alert" className="text-sm text-destructive">Impossibile caricare le note.</p>}
    {note.data?.map(n => <div key={n.id} className="rounded-lg border p-3 text-sm"><div className="flex justify-between gap-2"><p className="text-xs text-muted-foreground">{n.autore?.nome ?? 'Utente'} · {new Date(n.created_at).toLocaleString('it-IT')}{n.updated_at !== n.created_at ? ' · Modificata da ' + (n.modificatore?.nome ?? 'utente') + ' il ' + new Date(n.updated_at).toLocaleString('it-IT') : ''}</p><Button variant="ghost" size="sm" onClick={() => setEdit({id:n.id,originale:false,testo:n.testo})}>Modifica</Button></div><p className="whitespace-pre-wrap">{n.testo}</p></div>)}
    {edit && <div className="space-y-2 rounded-lg border p-3"><Label htmlFor="nota-vendita-testo">{edit.originale ? 'Nota originale' : edit.id ? 'Modifica nota' : 'Nuova nota interna'}</Label><Textarea id="nota-vendita-testo" rows={3} maxLength={5000} value={edit.testo} onChange={e => setEdit({...edit,testo:e.target.value})}/><div className="flex gap-2"><Button size="sm" disabled={salva.isPending || (!edit.originale && !edit.testo.trim())} onClick={() => salva.mutate()}>Salva nota</Button><Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Annulla</Button></div></div>}
  </Card>;
}

export function VenditaDettaglioPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const back = (location.state as { ritornoVendite?: string } | null)?.ritornoVendite;
  const ritorno = back?.startsWith('/vendite') || back?.startsWith('/clienti/') ? back : '/vendite';
  useEffect(() => { const main = document.querySelector<HTMLElement>('.softcomfort-workspace'); if(main) main.scrollTop = 0; }, [id]);
  const { profilo } = useSessione();
  const qc = useQueryClient();
  const q = useVendita(id);
  const livello = profilo?.livello ?? 1;

  const [nuovoAcconto, setNuovoAcconto] = useState({ importo: '', metodo: 'contanti', note: '' });
  const [confermaElimina, setConfermaElimina] = useState(false);
  const [consegna, setConsegna] = useState<{ data: string; ora: string; note: string } | null>(null);

  const ricarica = () => {
    void qc.invalidateQueries({ queryKey: ['vendita', id] });
    void qc.invalidateQueries({ queryKey: ['vendite'] });
    void qc.invalidateQueries({ queryKey: ['articoli-vendite'] });
  };

  const logistica = useMutation({
    mutationFn: async ({ riga, campi }: { riga: RigaVendita; campi: { ordinato?: boolean; arrivato?: boolean; consegnato?: boolean } }) => {
      const { error } = await db().rpc('aggiorna_logistica_riga', { riga: riga.id, ...campi });
      if (error) throw error;
    },
    onSuccess: ricarica,
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const pianifica = useMutation({
    mutationFn: async () => {
      const { error } = await db().rpc('pianifica_consegna', {
        vendita: id,
        data_prevista: consegna!.data || null,
        ora: consegna!.ora,
        note: consegna!.note,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setConsegna(null);
      ricarica();
      toast.success('Consegna pianificata');
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const aggiungiAcconto = useMutation({
    mutationFn: async () => {
      const { error } = await db().rpc('registra_acconto', {
        vendita: id,
        importo: Number(nuovoAcconto.importo.replace(',', '.')),
        metodo: nuovoAcconto.metodo,
        note: nuovoAcconto.note || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNuovoAcconto({ importo: '', metodo: 'contanti', note: '' });
      ricarica();
      toast.success(livello === 1 ? 'Acconto registrato' : 'Acconto registrato (da incassare)');
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const confermaAcconto = useMutation({
    mutationFn: async ({ acconto, incassato }: { acconto: Acconto; incassato: boolean }) => {
      const { error } = await db().rpc('conferma_acconto', { acconto: acconto.id, incassato });
      if (error) throw error;
    },
    onSuccess: ricarica,
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const cambiaStato = useMutation({
    mutationFn: async (stato: 'annullata' | 'chiusa' | 'da_ordinare') => {
      const { error } = await db().from('vendite').update({ stato }).eq('id', id!);
      if (error) throw error;
    },
    onSuccess: () => {
      ricarica();
      void qc.invalidateQueries({ queryKey: ['articoli'] });
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const elimina = useMutation({
    mutationFn: async (numero: string) => {
      const { data, error } = await db().rpc('elimina_vendita', { vendita: id, conferma_numero: numero });
      if (error) throw error;
      const percorsi = (data ?? []) as string[];
      if (percorsi.length) {
        const { error: fileError } = await db().storage.from('allegati').remove(percorsi);
        if (fileError) toast.warning('Vendita eliminata. Alcuni file allegati richiedono pulizia separata.');
      }
    },
    onSuccess: () => {
      for (const key of ['vendite','vendita','articoli','articoli-vendite','clienti','logistica','acconti-rossi','pagamenti','registro','note-vendita','allegati']) void qc.invalidateQueries({queryKey:[key]});
      toast.success('Vendita eliminata definitivamente');
      navigate(ritorno, {replace:true});
    },
    onError: e => toast.error(messaggioErrore(e)),
  });

  if (q.isLoading) return <p className="text-muted-foreground">Caricamento…</p>;
  const v = q.data?.vendita;
  if (!v) return <p>Vendita non trovata. <Link to={ritorno} className="underline">Torna alle vendite</Link></p>;
  const righe = q.data!.righe;
  const acconti = q.data!.acconti;
  const chiusa = v.stato === 'annullata' || v.stato === 'chiusa';
  const saldoId = idSaldo(v.totale, acconti);
  const correzioni = livello === 3 && v.stato !== 'annullata';
  const puoLogistica = livello >= 2 && !chiusa;

  return (
    <div className="space-y-5">
      <Link to={ritorno} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Vendite
      </Link>
      <PageHeader
        title={`Vendita ${v.numero}`}
        description={`${dataBreve(v.data)} · venduta da ${v.venditore_nome ?? '—'}`}
        actions={
          <>
            <SedeBadge nome={v.sede_nome} />
            <StatoBadge stato={v.stato} />
            <Button asChild variant="outline" size="sm">
              <Link to={`/vendite/${v.id}/stampa`} state={location.state}><Printer className="mr-1.5 h-4 w-4" /> Stampa</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-1 p-4 text-sm">
          <h2 className="mb-1 font-semibold">Cliente e consegna</h2>
          <p className="text-base font-semibold">{v.cliente_nome}</p>
          {v.cliente_telefono && <p><a className="underline" href={`tel:${v.cliente_telefono}`}>{v.cliente_telefono}</a></p>}
          <p>{[v.indirizzo_consegna, v.citta_consegna].filter(Boolean).join(', ') || 'Indirizzo non indicato'}</p>
          <p className="text-muted-foreground">
            Piano {v.piano || '—'} · Ascensore {v.ascensore === null ? '—' : v.ascensore ? 'sì' : 'no'} · Autoscala {v.autoscala == null ? '—' : v.autoscala ? 'sì' : 'no'}
          </p>

        </Card>

        <Card className="space-y-2 p-4 text-sm">
          <h2 className="flex items-center gap-2 font-semibold"><CalendarClock className="h-4 w-4" /> Consegna prevista</h2>
          <p className="text-base font-semibold">{v.data_consegna_prevista ? `${dataBreve(v.data_consegna_prevista)}${v.ora_consegna ? ` · ${v.ora_consegna.slice(0, 5)}` : ''}` : 'Da pianificare'}</p>
          {v.note_logistica && <p className="rounded bg-muted px-2 py-1">{v.note_logistica}</p>}
          {puoLogistica && !consegna && (
            <Button variant="outline" size="sm" onClick={() => setConsegna({ data: v.data_consegna_prevista ?? '', ora: v.ora_consegna?.slice(0, 5) ?? '', note: '' })}>
              <Truck className="mr-1.5 h-4 w-4" /> Pianifica consegna
            </Button>
          )}
          {consegna && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" aria-label="Data consegna" value={consegna.data} onChange={(e) => setConsegna({ ...consegna, data: e.target.value })} />
                <Input placeholder="Fascia oraria" aria-label="Fascia oraria" value={consegna.ora} onChange={(e) => setConsegna({ ...consegna, ora: e.target.value })} />
              </div>
              <Input placeholder="Note per la consegna" aria-label="Note consegna" value={consegna.note} onChange={(e) => setConsegna({ ...consegna, note: e.target.value })} />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => pianifica.mutate()} disabled={pianifica.isPending}>Salva</Button>
                <Button size="sm" variant="ghost" onClick={() => setConsegna(null)}>Annulla</Button>
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-1 p-4 text-sm">
          <h2 className="mb-1 font-semibold">Pagamento</h2>
          <div className="flex justify-between"><span>Totale</span><b>{euro(v.totale)}</b></div>
          {v.trasporto > 0 && <div className="flex justify-between text-muted-foreground"><span>di cui trasporto</span><span>{euro(v.trasporto)}</span></div>}
          <div className="flex justify-between"><span>Acconti versati</span><span>{euro(v.acconti_versati)}</span></div>
          <div className={cn('flex justify-between border-t pt-1 text-base', v.residuo > 0 ? 'text-red-700' : 'text-emerald-700')}>
            <span className="font-semibold">Da saldare</span><b>{euro(v.residuo)}</b>
          </div>
        </Card>
      </div>

      <NoteVendita venditaId={v.id} notaOriginale={v.note} />

      <Card className="overflow-x-auto">
        <h2 className="border-b px-4 py-3 font-semibold">Articoli</h2>
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Tipo</th>
              <th className="px-3 py-2">Articolo</th>
              <th className="px-3 py-2">Azienda</th>
              <th className="px-3 py-2 text-center">Q.tà</th>
              <th className="px-3 py-2 text-right">Prezzo</th>
              <th className="px-3 py-2">Logistica</th>
              {correzioni && <th className="px-3 py-2" />}
            </tr>
          </thead>
          <tbody>
            {righe.map((r) => (
              <tr key={r.id} className="border-b align-top">
                <td className="px-3 py-2"><span className={cn('whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-bold', COLORE_ORIGINE[r.origine])}>{ETICHETTA_ORIGINE[r.origine]}</span></td>
                <td className="px-3 py-2"><p className="font-medium">{r.descrizione}</p>{r.codice && <p className="font-mono text-xs text-muted-foreground">{r.codice}</p>}</td>
                <td className="px-3 py-2">{r.aziende?.nome ?? '—'}</td>
                <td className="px-3 py-2 text-center">{r.quantita}</td>
                <td className="px-3 py-2 text-right">{euro(r.quantita * r.prezzo_unitario)}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1.5">
                    {r.origine === 'da_ordinare' && (
                      <>
                        <Spunta etichetta="Ordinato" attivo={r.ordinato} data={r.ordinato_il} modificabile={puoLogistica} disabilitata={logistica.isPending}
                          onCambia={(val) => logistica.mutate({ riga: r, campi: val ? { ordinato: true } : { ordinato: false, arrivato: false } })} />
                        <Spunta etichetta="Arrivato" attivo={r.arrivato} data={r.arrivato_il} modificabile={puoLogistica} disabilitata={logistica.isPending || r.consegnato}
                          onCambia={(val) => logistica.mutate({ riga: r, campi: { arrivato: val } })} />
                      </>
                    )}
                    <Spunta etichetta="Consegnato" attivo={r.consegnato} data={r.consegnato_il} modificabile={puoLogistica}
                      disabilitata={logistica.isPending || (r.origine === 'da_ordinare' && !r.arrivato)}
                      onCambia={(val) => logistica.mutate({ riga: r, campi: { consegnato: val } })} />
                  </div>
                </td>
                {correzioni && <td className="px-2 py-1.5"><CorreggiRiga riga={r} venditaId={v.id} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {correzioni && (
          <div className="border-t p-3">
            <AggiungiRiga venditaId={v.id} prossimaPosizione={righe.reduce((m, r) => Math.max(m, r.posizione), 0) + 1} />
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><CircleDollarSign className="h-4 w-4" /> Acconti e saldo</h2>
        <ul className="space-y-2">
          {acconti.map((a) => (
            <li key={a.id} className={cn('flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2', livello === 1 ? 'bg-muted/25' : a.stato === 'incassato' ? 'border-emerald-300 bg-emerald-50' : 'border-red-300 bg-red-50')}>
              <div className="text-sm">
                {a.id === saldoId && <span className="mr-2 rounded bg-foreground px-1.5 py-0.5 text-xs font-bold text-background">SALDO</span>}
                <b>{euro(a.importo)}</b> · {ETICHETTA_METODO[a.metodo] ?? a.metodo} · {dataBreve(a.data)}
                {a.note && <span className="text-muted-foreground"> · {a.note}</span>}
                {livello >= 2 && <span className={cn('ml-2 rounded-full px-2 py-0.5 text-xs font-bold', a.stato === 'incassato' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white')}>
                  {a.stato === 'incassato' ? `Incassato ${dataBreve(a.incassato_il)}` : 'Da incassare'}
                </span>}
              </div>
              {livello === 3 && (
                <div className="flex items-center gap-1">
                {correzioni && <CorreggiAcconto acconto={a} venditaId={v.id} />}
                {a.stato === 'da_incassare' ? (
                  <ConfirmDialog
                    trigger={<Button size="sm"><CheckCircle2 className="mr-1.5 h-4 w-4" /> Conferma incasso</Button>}
                    title={`Confermi di aver ricevuto ${euro(a.importo)}?`}
                    description="L’acconto diventa verde (incassato). Resta scritto nel registro chi l’ha confermato e quando."
                    confirmLabel="Sì, incassato"
                    onConfirm={() => confermaAcconto.mutateAsync({ acconto: a, incassato: true }).catch(() => undefined)}
                  />
                ) : (
                  <ConfirmDialog
                    trigger={<Button size="sm" variant="ghost">Rimetti da incassare</Button>}
                    title="Rimettere l’acconto in rosso?"
                    description="Usalo solo se l’incasso era stato confermato per errore."
                    confirmLabel="Rimetti in rosso"
                    destructive
                    onConfirm={() => confermaAcconto.mutateAsync({ acconto: a, incassato: false }).catch(() => undefined)}
                  />
                )}
                </div>
              )}
            </li>
          ))}
          {acconti.length === 0 && <li className="text-sm text-muted-foreground">Nessun acconto.</li>}
        </ul>

        {!chiusa && v.residuo > 0 && (
          <div className="mt-4 grid gap-2 border-t pt-4 sm:grid-cols-[10rem_10rem_1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="na-importo">Acconto o saldo €</Label>
              <Input id="na-importo" type="number" min={0} step="0.01" value={nuovoAcconto.importo} onChange={(e) => setNuovoAcconto({ ...nuovoAcconto, importo: e.target.value })} />
              <button type="button" className="text-xs font-semibold text-primary underline-offset-2 hover:underline" onClick={() => setNuovoAcconto({ ...nuovoAcconto, importo: String(v.residuo) })}>
                Salda tutto ({euro(v.residuo)})
              </button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="na-metodo">Come</Label>
              <select id="na-metodo" className={SELECT_CLASSE} value={nuovoAcconto.metodo} onChange={(e) => setNuovoAcconto({ ...nuovoAcconto, metodo: e.target.value })}>
                {Object.entries(ETICHETTA_METODO).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="na-note">Note</Label>
              <Input id="na-note" value={nuovoAcconto.note} onChange={(e) => setNuovoAcconto({ ...nuovoAcconto, note: e.target.value })} />
            </div>
            <ConfirmDialog
              trigger={
                <Button disabled={!(Number(nuovoAcconto.importo.replace(',', '.')) > 0) || aggiungiAcconto.isPending}>
                  {aggiungiAcconto.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Registra
                </Button>
              }
              title={`Registrare un acconto di ${euro(Number(nuovoAcconto.importo.replace(',', '.')) || 0)}?`}
              description={livello === 1 ? 'L’acconto sarà registrato. Per correzioni contatta l’amministrazione.' : livello === 2 ? 'Verrà registrato in rosso (da incassare) e non potrai modificarlo: per correzioni chiama l’amministrazione.' : 'Verrà registrato in rosso: poi puoi confermarlo come incassato.'}
              confirmLabel="Registra"
              onConfirm={() => aggiungiAcconto.mutateAsync().catch(() => undefined)}
            />
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="mb-3 font-semibold">Allegati</h2>
        {profilo && <AllegatiVendita venditaId={v.id} utenteId={profilo.id} puoEliminare={livello === 3} />}
      </Card>

      {livello === 3 && (
        <Card className="flex flex-wrap items-center gap-2 p-4">
          <span className="mr-2 text-sm font-semibold">Amministrazione:</span>
          {correzioni && <CorreggiVendita vendita={v} />}
          <ConfirmDialog trigger={<Button variant="destructive" size="sm">Elimina definitivamente</Button>}
            title={`Eliminare la vendita ${v.numero}?`} description="Questa operazione cancella la vendita, le righe, gli acconti e gli allegati. Le giacenze non consegnate tornano disponibili una sola volta. Il registro conserva traccia."
            confirmLabel="Continua" destructive onConfirm={() => setConfermaElimina(true)} />
          <ConfirmDialog open={confermaElimina} onOpenChange={setConfermaElimina}
            title={`Conferma definitiva: ${v.numero}`} description="Non sarà possibile recuperare la vendita dal gestionale. I prodotti già consegnati non rientrano automaticamente in magazzino. Procedere?"
            confirmLabel="Elimina per sempre" destructive onConfirm={() => elimina.mutateAsync(v.numero).catch(() => undefined)} />
          {v.stato === 'annullata' ? (
            <ConfirmDialog
              trigger={<Button variant="outline" size="sm">Riattiva vendita</Button>}
              title="Riattivare la vendita?"
              description="La merce di magazzino/expo viene ripresa dalle giacenze (se è ancora disponibile)."
              confirmLabel="Riattiva"
              onConfirm={() => cambiaStato.mutateAsync('da_ordinare').catch(() => undefined)}
            />
          ) : (
            <>
              <ConfirmDialog
                trigger={<Button variant="outline" size="sm" disabled={v.stato === 'chiusa'}>Chiudi vendita</Button>}
                title="Chiudere la vendita?"
                description="Una vendita chiusa non accetta più acconti né modifiche di logistica."
                confirmLabel="Chiudi"
                onConfirm={() => cambiaStato.mutateAsync('chiusa').catch(() => undefined)}
              />
              <ConfirmDialog
                trigger={<Button variant="outline" size="sm" className="text-destructive">Annulla vendita</Button>}
                title="Annullare la vendita?"
                description="La merce di magazzino/expo non ancora consegnata torna disponibile. Gli acconti restano registrati."
                confirmLabel="Annulla vendita"
                destructive
                onConfirm={() => cambiaStato.mutateAsync('annullata').catch(() => undefined)}
              />
            </>
          )}
        </Card>
      )}
    </div>
  );
}
