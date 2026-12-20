import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, Loader2, Trash2, UserPlus } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { useSessione } from '@/nuovo/auth/Sessione';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { db } from '@/nuovo/supabase';
import { SELECT_CLASSE, euro, messaggioErrore } from '@/nuovo/dati';
import { dataBreve, useVendite } from '@/nuovo/vendite';
import { CAMPI_CLIENTE, cercaClientiSimili, type Cliente } from '@/nuovo/clienti';
import { SedeBadge, StatoBadge } from './VenditePage';
import { ColonnaOrdinabile, confronta } from './filtriTabelle';

function useClienti() {
  return useQuery({
    queryKey: ['clienti'],
    queryFn: async () => {
      const elenco: Cliente[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await db().from('clienti').select(CAMPI_CLIENTE).order('nome').order('id').range(offset, offset+499);
        if (error) throw error;
        elenco.push(...(data as Cliente[]));
        if (data.length < 500) break;
      }
      return elenco;
    },
  });
}

const VUOTO = { nome: '', telefono: '', email: '', indirizzo: '', citta: '', cap: '', piano: '', note: '' };

/** Form anagrafica (nuovo o modifica) con avviso se esiste già un cliente simile. */
function FormCliente({ iniziale, onSalvato, annulla }: { iniziale?: Cliente; onSalvato: (id: string) => void; annulla?: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState(() => (iniziale ? {
    nome: iniziale.nome, telefono: iniziale.telefono ?? '', email: iniziale.email ?? '', indirizzo: iniziale.indirizzo ?? '',
    citta: iniziale.citta ?? '', cap: iniziale.cap ?? '', piano: iniziale.piano ?? '', note: iniziale.note ?? '',
  } : VUOTO));
  const [ascensore, setAscensore] = useState(iniziale?.ascensore == null ? '' : iniziale.ascensore ? 'si' : 'no');
  const [simili, setSimili] = useState<Cliente[] | null>(null);

  const salva = useMutation({
    mutationFn: async () => {
      const dati = {
        nome: f.nome.trim(), telefono: f.telefono.trim() || null, email: f.email.trim() || null,
        indirizzo: f.indirizzo.trim() || null, citta: f.citta.trim() || null, cap: f.cap.trim() || null,
        piano: f.piano.trim() || null, note: f.note.trim() || null, ascensore: ascensore === '' ? null : ascensore === 'si',
      };
      if (iniziale) {
        const { error } = await db().from('clienti').update(dati).eq('id', iniziale.id);
        if (error) throw error;
        return iniziale.id;
      }
      const { data, error } = await db().from('clienti').insert(dati).select('id').single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (id) => {
      void qc.invalidateQueries({ queryKey: ['clienti'] });
      void qc.invalidateQueries({ queryKey: ['vendite'] });
      toast.success(iniziale ? 'Anagrafica aggiornata' : 'Cliente salvato');
      onSalvato(id);
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!f.nome.trim()) return toast.error('Scrivi nome e cognome');
    if (!iniziale && simili === null) {
      try {
        const trovati = await cercaClientiSimili(f.nome, f.telefono);
        if (trovati.length) {
          setSimili(trovati);
          return;
        }
      } catch {
        /* se la verifica non riesce si salva comunque */
      }
    }
    salva.mutate();
  }

  const campo = (k: keyof typeof VUOTO, label: string, extra?: string) => (
    <div className={cn('space-y-1.5', extra)}>
      <Label htmlFor={`cl-${k}`}>{label}</Label>
      <Input id={`cl-${k}`} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setSimili(null); }} />
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-4" noValidate>
      {campo('nome', 'Nome e cognome', 'sm:col-span-2')}
      {campo('telefono', 'Telefono')}
      {campo('email', 'Email')}
      {campo('indirizzo', 'Indirizzo', 'sm:col-span-2')}
      {campo('citta', 'Città')}
      {campo('cap', 'CAP')}
      {campo('piano', 'Piano')}
      <div className="space-y-1.5">
        <Label htmlFor="cl-ascensore">Ascensore</Label>
        <select id="cl-ascensore" className={SELECT_CLASSE} value={ascensore} onChange={(e) => setAscensore(e.target.value)}>
          <option value="">—</option><option value="si">Sì</option><option value="no">No</option>
        </select>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="cl-note">Note</Label>
        <Textarea id="cl-note" rows={1} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </div>

      {simili && simili.length > 0 && (
        <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-4">
          <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> Esiste già un cliente simile. È la stessa persona?</p>
          <ul className="space-y-1">
            {simili.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2">
                <b>{c.nome}</b> <span>{[c.telefono, c.citta].filter(Boolean).join(' · ')}</span>
                <Button type="button" size="sm" variant="outline" onClick={() => onSalvato(c.id)}>Sì, usa questo</Button>
              </li>
            ))}
          </ul>
          <Button type="button" size="sm" variant="ghost" onClick={() => salva.mutate()}>No, è un cliente diverso: crealo comunque</Button>
        </div>
      )}

      <div className="flex gap-2 sm:col-span-4">
        <Button type="submit" disabled={salva.isPending}>{salva.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{iniziale ? 'Salva modifiche' : 'Salva cliente'}</Button>
        {annulla && <Button type="button" variant="ghost" onClick={annulla}>Annulla</Button>}
      </div>
    </form>
  );
}

export function ClientiPage() {
  const { profilo } = useSessione();
  const puoEliminare = (profilo?.livello ?? 1) >= 2;
  const clienti = useClienti();
  const vendite = useVendite();
  const navigate = useNavigate();
  const [testo, setTesto] = useState('');
  const [nuovo, setNuovo] = useState(false);
  const [citta, setCitta] = useState('');
  const [acquisti, setAcquisti] = useState('');
  const [saldo, setSaldo] = useState('');
  const [ordine, setOrdine] = useState('nome');
  const [direzione, setDirezione] = useState<'asc' | 'desc'>('asc');
  const ordina = (k: string) => { if (ordine === k) setDirezione(d => d === 'asc' ? 'desc' : 'asc'); else {setOrdine(k); setDirezione('asc');} };
  const colonna = (k: string, label: string, align: 'left' | 'center' | 'right' = 'left') => <ColonnaOrdinabile attiva={ordine === k} direzione={direzione} onClick={() => ordina(k)} align={align}>{label}</ColonnaOrdinabile>;

  const saldi = useMemo(() => {
    const m = new Map<string, { vendite: number; residuo: number }>();
    for (const v of vendite.data ?? []) {
      const x = m.get(v.cliente_id) ?? { vendite: 0, residuo: 0 };
      x.vendite += 1;
      if (v.stato !== 'annullata') x.residuo += Number(v.residuo);
      m.set(v.cliente_id, x);
    }
    return m;
  }, [vendite.data]);

  const t = testo.trim().toLowerCase();
  const cifre = t.replace(/\D/g, '');
  const cittaDisponibili = [...new Set((clienti.data ?? []).map(c => c.citta?.trim()).filter(Boolean) as string[])].sort(confronta);
  const chiavi: Record<string, (c: Cliente) => string | number | null> = {
    nome: c => c.nome, telefono: c => c.telefono, citta: c => c.citta,
    vendite: c => saldi.get(c.id)?.vendite ?? 0, residuo: c => saldi.get(c.id)?.residuo ?? 0,
  };
  const elenco = (clienti.data ?? []).filter(c => {
    const n = saldi.get(c.id)?.vendite ?? 0, r = saldi.get(c.id)?.residuo ?? 0;
    return (!t || [c.nome, c.citta, c.email, c.indirizzo, c.cap, c.telefono, c.telefono2].some(x => (x ?? '').toLowerCase().includes(t)) || (cifre.length >= 3 && [c.telefono,c.telefono2].some(x => (x ?? '').replace(/\D/g, '').includes(cifre)))) &&
      (!citta || c.citta === citta) && (!acquisti || (acquisti === 'si' ? n > 0 : n === 0)) &&
      (!saldo || (saldo === 'si' ? r > 0 : r <= 0));
  }).sort((a,b) => (direzione === 'asc' ? 1 : -1) * confronta((chiavi[ordine] ?? chiavi.nome)(a), (chiavi[ordine] ?? chiavi.nome)(b)));

  return (
    <div className="space-y-5">
      <PageHeader title="Clienti" description="Anagrafica di tutte le sedi. Prima di crearne uno nuovo, cercalo: il programma avvisa se esiste già." actions={!nuovo && <Button onClick={() => setNuovo(true)}><UserPlus className="mr-2 h-4 w-4" /> Nuovo cliente</Button>} />
      {nuovo && (
        <Card className="p-4">
          <h2 className="mb-3 font-semibold">Nuovo cliente</h2>
          <FormCliente onSalvato={(id) => navigate(`/clienti/${id}`)} annulla={() => setNuovo(false)} />
        </Card>
      )}
      <Card className="overflow-x-auto">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Input placeholder="Nome, telefono, città, indirizzo, email…" value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Cerca cliente" className="max-w-sm" />
          <select aria-label="Filtra città" className={cn(SELECT_CLASSE,'w-40')} value={citta} onChange={e => setCitta(e.target.value)}><option value="">Tutte le città</option>{cittaDisponibili.map(c => <option key={c} value={c}>{c}</option>)}</select>
          <select aria-label="Filtra acquisti" className={cn(SELECT_CLASSE,'w-40')} value={acquisti} onChange={e => setAcquisti(e.target.value)}><option value="">Tutti i clienti</option><option value="si">Con vendite</option><option value="no">Senza vendite</option></select>
          <select aria-label="Filtra saldo" className={cn(SELECT_CLASSE,'w-40')} value={saldo} onChange={e => setSaldo(e.target.value)}><option value="">Tutti i saldi</option><option value="si">Da saldare</option><option value="no">Saldati</option></select>
          <Button size="sm" variant="ghost" onClick={() => {setTesto('');setCitta('');setAcquisti('');setSaldo('');setOrdine('nome');setDirezione('asc');}}>Azzera filtri</Button>
          <div className="flex w-full gap-2 sm:hidden"><select aria-label="Ordina clienti" className={SELECT_CLASSE} value={ordine} onChange={e => ordina(e.target.value)}>{[['nome','Nome'],['telefono','Telefono'],['citta','Città'],['vendite','Vendite'],['residuo','Da saldare']].map(([k,l]) => <option key={k} value={k}>{l}</option>)}</select><Button variant="outline" size="sm" onClick={() => ordina(ordine)}>{direzione === 'asc' ? '↑' : '↓'}</Button></div>
        </div>
        {/* Telefono: una riga a scheda per cliente */}
        <ul className="divide-y sm:hidden">
          {elenco.map((c) => {
            const s = saldi.get(c.id);
            return (
              <li key={c.id} className="flex items-center gap-2 px-3 py-3">
                <Link to={`/clienti/${c.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.nome}</p>
                  <p className="truncate text-xs text-muted-foreground">{[c.telefono, c.citta].filter(Boolean).join(' · ') || '—'}</p>
                </Link>
                <Link to={'/vendite?cliente=' + encodeURIComponent(c.id)} className="shrink-0 text-xs font-semibold text-primary underline">{s?.vendite ?? 0} vendite</Link>
                {(s?.residuo ?? 0) > 0 && <span className="shrink-0 text-sm font-bold text-red-700">{euro(s?.residuo ?? 0)}</span>}
                {puoEliminare && <EliminaCliente cliente={c} numeroVendite={s?.vendite ?? 0} compatto />}
              </li>
            );
          })}
          {clienti.data && elenco.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nessun cliente trovato.</li>}
        </ul>
        <table className="hidden w-full text-sm sm:table">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>{colonna('nome', 'Nome')}{colonna('telefono', 'Telefono')}{colonna('citta', 'Città')}{colonna('vendite', 'Vendite', 'center')}{colonna('residuo', 'Da saldare', 'right')}{puoEliminare && <th className="px-3 py-2" />}</tr>
          </thead>
          <tbody>
            {elenco.map((c) => {
              const s = saldi.get(c.id);
              return (
                <tr key={c.id} className="border-b hover:bg-muted/40">
                  <td className="px-3 py-2 font-medium"><Link to={`/clienti/${c.id}`} className="underline-offset-2 hover:underline">{c.nome}</Link></td>
                  <td className="px-3 py-2">{c.telefono}</td>
                  <td className="px-3 py-2">{c.citta}</td>
                  <td className="px-3 py-2 text-center"><Link to={'/vendite?cliente=' + encodeURIComponent(c.id)} className="font-semibold text-primary underline-offset-2 hover:underline" aria-label={`Apri ${s?.vendite ?? 0} vendite di ${c.nome}`}>{s?.vendite ?? 0}</Link></td>
                  <td className={cn('px-3 py-2 text-right font-semibold', (s?.residuo ?? 0) > 0 ? 'text-red-700' : 'text-muted-foreground')}>{euro(s?.residuo ?? 0)}</td>
                  {puoEliminare && <td className="px-2 py-1 text-right"><EliminaCliente cliente={c} numeroVendite={s?.vendite ?? 0} compatto /></td>}
                </tr>
              );
            })}
            {clienti.data && elenco.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Nessun cliente trovato.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function useEliminaCliente(dopo?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (c: Cliente) => {
      const { error } = await db().from('clienti').delete().eq('id', c.id);
      if (error) {
        if (error.code === '23503') throw new Error(`“${c.nome}” ha delle vendite: non si può eliminare.`);
        throw error;
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['clienti'] });
      toast.success('Cliente eliminato');
      dopo?.();
    },
    onError: (e) => toast.error(e instanceof Error && e.message.includes('vendite') ? e.message : messaggioErrore(e)),
  });
}

function EliminaCliente({ cliente, numeroVendite, dopo, compatto }: { cliente: Cliente; numeroVendite: number; dopo?: () => void; compatto?: boolean }) {
  const elimina = useEliminaCliente(dopo);
  if (numeroVendite > 0) {
    return compatto ? null : (
      <p className="text-xs text-muted-foreground">Non si può eliminare: ha {numeroVendite} {numeroVendite === 1 ? 'vendita' : 'vendite'}.</p>
    );
  }
  return (
    <ConfirmDialog
      trigger={compatto
        ? <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" aria-label={`Elimina ${cliente.nome}`}><Trash2 className="h-4 w-4" /></Button>
        : <Button variant="outline" size="sm" className="text-destructive"><Trash2 className="mr-1.5 h-4 w-4" /> Elimina cliente</Button>}
      title={`Eliminare “${cliente.nome}” dalla rubrica?`}
      description="Il cliente non ha vendite. Resta traccia nel registro modifiche."
      confirmLabel="Elimina"
      destructive
      onConfirm={() => elimina.mutateAsync(cliente).catch(() => undefined)}
    />
  );
}

export function ClienteDettaglioPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profilo } = useSessione();
  const clienti = useClienti();
  const vendite = useVendite();
  const [modifica, setModifica] = useState(false);
  const c = clienti.data?.find((x) => x.id === id);
  if (clienti.isLoading) return <p className="text-muted-foreground">Caricamento…</p>;
  if (!c) return <p>Cliente non trovato. <Link to="/clienti" className="underline">Torna ai clienti</Link></p>;
  const sue = (vendite.data ?? []).filter((v) => v.cliente_id === c.id);
  const residuo = sue.filter((v) => v.stato !== 'annullata').reduce((t, v) => t + Number(v.residuo), 0);

  return (
    <div className="space-y-5">
      <Link to="/clienti" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Clienti</Link>
      <PageHeader title={c.nome} description={[c.telefono, c.email, [c.indirizzo, c.citta].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Nessun recapito'}
        actions={<Button asChild><Link to="/vendite/nuova">Nuova vendita</Link></Button>} />
      <Card className="p-4">
        {modifica ? (
          <FormCliente iniziale={c} onSalvato={() => setModifica(false)} annulla={() => setModifica(false)} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <p>Piano {c.piano || '—'} · Ascensore {c.ascensore == null ? '—' : c.ascensore ? 'sì' : 'no'}</p>
              {c.note && <p className="mt-1 rounded bg-muted px-2 py-1">{c.note}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setModifica(true)}>Modifica anagrafica</Button>
              {(profilo?.livello ?? 1) >= 2 && <EliminaCliente cliente={c} numeroVendite={sue.length} dopo={() => navigate('/clienti')} />}
            </div>
          </div>
        )}
      </Card>
      <Card className="overflow-x-auto">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-semibold">Vendite</h2>
          <span className={cn('text-sm font-semibold', residuo > 0 ? 'text-red-700' : 'text-emerald-700')}>Da saldare in totale: {euro(residuo)}</span>
        </div>
        <table className="w-full text-sm">
          <tbody>
            {sue.map((v) => (
              <tr key={v.id} className="border-b">
                <td className="px-3 py-2 font-mono font-semibold"><Link to={`/vendite/${v.id}`} state={{ ritornoVendite: `/clienti/${c.id}` }} className="underline-offset-2 hover:underline">{v.numero}</Link></td>
                <td className="px-3 py-2">{dataBreve(v.data)}</td>
                <td className="px-3 py-2"><SedeBadge nome={v.sede_nome} /></td>
                <td className="px-3 py-2"><StatoBadge stato={v.stato} /></td>
                <td className="px-3 py-2 text-right">{euro(v.totale)}</td>
                <td className={cn('px-3 py-2 text-right font-semibold', v.residuo > 0 && v.stato !== 'annullata' ? 'text-red-700' : 'text-emerald-700')}>{euro(v.residuo)}</td>
              </tr>
            ))}
            {sue.length === 0 && <tr><td className="px-3 py-4 text-muted-foreground">Nessuna vendita.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
