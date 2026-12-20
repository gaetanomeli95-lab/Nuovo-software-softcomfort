import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Package, Plus, ShoppingCart, Sofa, Trash2, UserPlus, X } from 'lucide-react';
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
import { GraffettaSelezione } from '@/nuovo/allegati';
import { caricaAllegati } from '@/nuovo/allegatiFile';
import { cercaArticoliSimili, chiaveVerificaArticolo } from './articoliSimili';
import { cercaClientiSimili } from '@/nuovo/clienti';
import { SELECT_CLASSE, euro, messaggioErrore, useArticoli, useAziende, useSedi, type Articolo, type Azienda } from '@/nuovo/dati';
import {
  ETICHETTA_ORIGINE,
  numero,
  payloadVendita,
  problemiBozza,
  quantitaRiga,
  totaliBozza,
  type Origine,
  type RigaBozza,
} from './venditaBozza';

interface Cliente {
  id: string;
  nome: string;
  telefono: string | null;
  indirizzo: string | null;
  citta: string | null;
  piano: string | null;
  ascensore: boolean | null;
}

const COLORE_ORIGINE: Record<Origine, string> = {
  magazzino: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  expo: 'border-sky-300 bg-sky-50 text-sky-800',
  da_ordinare: 'border-amber-300 bg-amber-50 text-amber-800',
};

const ICONA_ORIGINE: Record<Origine, typeof Package> = {
  magazzino: Package,
  expo: Sofa,
  da_ordinare: ShoppingCart,
};

const METODI = [
  ['contanti', 'Contanti'],
  ['pos', 'POS / carta'],
  ['assegno', 'Assegno'],
  ['bonifico', 'Bonifico'],
  ['finanziamento', 'Finanziamento'],
  ['altro', 'Altro'],
] as const;

let contatore = 0;
const nuovaChiave = () => `r${Date.now()}-${contatore++}`;

function SceltaCliente({ cliente, onScelto }: { cliente: Cliente | null; onScelto: (c: Cliente | null) => void }) {
  const [testo, setTesto] = useState('');
  const [creazione, setCreazione] = useState(false);
  const [nuovo, setNuovo] = useState({ nome: '', telefono: '', indirizzo: '', citta: '' });
  const [simili, setSimili] = useState<Cliente[] | null>(null);
  const qc = useQueryClient();

  const ricerca = useQuery({
    queryKey: ['clienti-ricerca', testo.trim()],
    enabled: testo.trim().length >= 2 && !cliente,
    queryFn: async () => {
      const t = testo.trim().replace(/[%,()]/g, ' ');
      const { data, error } = await db()
        .from('clienti')
        .select('id, nome, telefono, indirizzo, citta, piano, ascensore')
        .or(`nome.ilike.%${t}%,telefono.ilike.%${t}%`)
        .order('nome')
        .limit(8);
      if (error) throw error;
      return data as Cliente[];
    },
  });

  const crea = useMutation({
    mutationFn: async () => {
      const { data, error } = await db()
        .from('clienti')
        .insert({
          nome: nuovo.nome.trim(),
          telefono: nuovo.telefono.trim() || null,
          indirizzo: nuovo.indirizzo.trim() || null,
          citta: nuovo.citta.trim() || null,
        })
        .select('id, nome, telefono, indirizzo, citta, piano, ascensore')
        .single();
      if (error) throw error;
      return data as Cliente;
    },
    onSuccess: (c) => {
      onScelto(c);
      setCreazione(false);
      void qc.invalidateQueries({ queryKey: ['clienti-ricerca'] });
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  if (cliente) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/40 p-3">
        <div>
          <p className="font-semibold">{cliente.nome}</p>
          <p className="text-sm text-muted-foreground">
            {[cliente.telefono, cliente.indirizzo, cliente.citta].filter(Boolean).join(' · ') || 'Nessun recapito'}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => onScelto(null)}>Cambia</Button>
      </div>
    );
  }

  if (creazione) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cl-nome">Nome e cognome</Label>
          <Input id="cl-nome" value={nuovo.nome} onChange={(e) => { setNuovo({ ...nuovo, nome: e.target.value }); setSimili(null); }} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cl-tel">Telefono</Label>
          <Input id="cl-tel" inputMode="tel" value={nuovo.telefono} onChange={(e) => { setNuovo({ ...nuovo, telefono: e.target.value }); setSimili(null); }} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cl-citta">Città</Label>
          <Input id="cl-citta" value={nuovo.citta} onChange={(e) => setNuovo({ ...nuovo, citta: e.target.value })} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cl-ind">Indirizzo</Label>
          <Input id="cl-ind" value={nuovo.indirizzo} onChange={(e) => setNuovo({ ...nuovo, indirizzo: e.target.value })} />
        </div>
        <div className="flex gap-2 sm:col-span-2">
          {simili && simili.length > 0 && (
            <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2">
              <p className="font-semibold">Esiste già un cliente simile. È la stessa persona?</p>
              {simili.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-2">
                  <b>{c.nome}</b> <span>{[c.telefono, c.citta].filter(Boolean).join(' · ')}</span>
                  <Button size="sm" variant="outline" onClick={() => { onScelto(c); setCreazione(false); }}>Sì, usa questo</Button>
                </div>
              ))}
              <Button size="sm" variant="ghost" onClick={() => crea.mutate()}>No, è un cliente diverso: crealo comunque</Button>
            </div>
          )}
          <Button
            onClick={async () => {
              if (!nuovo.nome.trim()) return toast.error('Scrivi il nome del cliente');
              if (simili === null) {
                const trovati = await cercaClientiSimili(nuovo.nome, nuovo.telefono).catch(() => []);
                if (trovati.length) return setSimili(trovati as Cliente[]);
              }
              crea.mutate();
            }}
            disabled={crea.isPending}
          >
            {crea.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salva cliente
          </Button>
          <Button variant="ghost" onClick={() => setCreazione(false)}>Annulla</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Input
        placeholder="Cerca per nome o telefono…"
        value={testo}
        onChange={(e) => setTesto(e.target.value)}
        aria-label="Cerca cliente"
      />
      {ricerca.data && ricerca.data.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {ricerca.data.map((c) => (
            <li key={c.id}>
              <button type="button" className="w-full px-3 py-2 text-left hover:bg-muted" onClick={() => onScelto(c)}>
                <span className="font-medium">{c.nome}</span>
                <span className="ml-2 text-sm text-muted-foreground">{[c.telefono, c.citta].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {ricerca.data && ricerca.data.length === 0 && <p className="text-sm text-muted-foreground">Nessun cliente trovato.</p>}
      <Button
        variant="outline"
        onClick={() => {
          setNuovo({ ...nuovo, nome: testo.trim() && !/^\+?[\d\s]+$/.test(testo) ? testo.trim() : '', telefono: /^\+?[\d\s]+$/.test(testo) ? testo.trim() : '' });
          setCreazione(true);
        }}
      >
        <UserPlus className="mr-2 h-4 w-4" /> Nuovo cliente
      </Button>
    </div>
  );
}

function SceltaMerce({
  origine,
  articoli,
  nomeAzienda,
  nomeSede,
  giaScelti,
  onScelto,
}: {
  origine: 'magazzino' | 'expo';
  articoli: Articolo[];
  nomeAzienda: Map<string, string>;
  nomeSede: Map<string, string>;
  giaScelti: Set<string>;
  onScelto: (a: Articolo) => void;
}) {
  const [testo, setTesto] = useState('');
  const t = testo.trim().toLowerCase();
  const elenco = articoli
    .filter((a) => a.ubicazione === origine && a.quantita > 0 && !giaScelti.has(a.id))
    .filter((a) => !t || a.descrizione.toLowerCase().includes(t) || (a.codice ?? '').toLowerCase().includes(t) || (nomeAzienda.get(a.azienda_id ?? '') ?? '').toLowerCase().includes(t))
    .slice(0, 12);

  return (
    <div className="space-y-2">
      <Input autoFocus placeholder={`Cerca ${origine === 'expo' ? 'in esposizione' : 'in magazzino'}…`} value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Cerca merce" />
      <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
        {elenco.map((a) => (
          <li key={a.id}>
            <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted" onClick={() => onScelto(a)}>
              <span>
                <span className="font-medium">{a.descrizione}</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  {[a.codice, nomeAzienda.get(a.azienda_id ?? ''), origine === 'expo' ? nomeSede.get(a.sede_id ?? '') : a.posizione].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="shrink-0 text-sm">
                <b>{a.quantita}</b> disp. · {euro(a.prezzo_vendita)}
              </span>
            </button>
          </li>
        ))}
        {elenco.length === 0 && (
          <li className="px-3 py-4 text-center text-sm text-muted-foreground">
            {articoli.some((a) => a.ubicazione === origine && a.quantita > 0)
              ? 'Nessun articolo corrisponde alla ricerca.'
              : origine === 'expo'
                ? 'Non c’è merce in esposizione disponibile. I pezzi in expo li inseriscono la logistica o l’amministrazione in “Magazzino ed expo”.'
                : 'Il magazzino è vuoto. La merce la caricano la logistica o l’amministrazione in “Magazzino ed expo”. Se l’articolo va ordinato, usa “Da ordinare”.'}
          </li>
        )}
      </ul>
    </div>
  );
}

export function NuovaVenditaPage() {
  const { profilo } = useSessione();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const articoli = useArticoli();
  const aziende = useAziende();
  const sedi = useSedi();

  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [consegna, setConsegna] = useState({ indirizzo: '', citta: '', piano: '', ascensore: null as boolean | null, autoscala: null as boolean | null, note: '' });
  const [allegati, setAllegati] = useState<File[]>([]);
  const [righe, setRighe] = useState<RigaBozza[]>([]);
  const [scelta, setScelta] = useState<'magazzino' | 'expo' | null>(null);
  const [trasporto, setTrasporto] = useState('');
  const [acconto, setAcconto] = useState({ importo: '', metodo: 'contanti', note: '' });
  const [nuovaAzienda, setNuovaAzienda] = useState<{ chiave: string; nome: string } | null>(null);
  const [mostraProblemi, setMostraProblemi] = useState(false);
  const [sceltaTipo, setSceltaTipo] = useState(false);
  // Livello 3 o account senza sede: la sede della vendita si sceglie (il database la impone per i livelli 1-2).
  const sceglieSede = Boolean(profilo && (profilo.livello === 3 || !profilo.sedeId));
  const [sedeId, setSedeId] = useState('');
  const [conferma, setConferma] = useState(false);
  const [ordinaComunque, setOrdinaComunque] = useState<Record<string, string>>({});

  const nomeAzienda = useMemo(() => new Map((aziende.data ?? []).map((a) => [a.id, a.nome])), [aziende.data]);
  const nomeSede = useMemo(() => new Map((sedi.data ?? []).map((s) => [s.id, s.nome])), [sedi.data]);
  const totali = totaliBozza(righe, trasporto, acconto.importo);
  const giaScelti = new Set(righe.map(r => r.articoloId).filter(Boolean) as string[]);
  const similiPerRiga = new Map(righe.map(r => [r.chiave, cercaArticoliSimili(r, articoli.data ?? [], giaScelti)]));
  const problemi = problemiBozza(cliente?.id ?? null, righe, sceglieSede && !sedeId, consegna);
  righe.forEach((r, i) => {
    if ((similiPerRiga.get(r.chiave)?.length ?? 0) > 0 && ordinaComunque[r.chiave] !== chiaveVerificaArticolo(r)) {
      problemi.push(`Articolo ${i + 1}: verifica la merce simile in magazzino`);
    }
  });

  function scegliCliente(c: Cliente | null) {
    setCliente(c);
    if (c) setConsegna((p) => ({ ...p, indirizzo: c.indirizzo ?? '', citta: c.citta ?? '', piano: c.piano ?? '', ascensore: c.ascensore }));
  }

  function aggiungiDaOrdinare() {
    const chiave = nuovaChiave();
    setRighe((r) => [...r, { chiave, origine: 'da_ordinare', articoloId: null, codice: '', descrizione: '', aziendaId: '', quantita: '1', prezzo: '', disponibili: null }]);
    if ((aziende.data ?? []).filter((a) => a.attivo).length === 0) setNuovaAzienda({ chiave, nome: '' });
  }

  function aggiungiArticolo(origine: 'magazzino' | 'expo', a: Articolo) {
    setRighe((r) => [
      ...r,
      {
        chiave: nuovaChiave(),
        origine,
        articoloId: a.id,
        codice: a.codice ?? '',
        descrizione: a.descrizione,
        aziendaId: a.azienda_id ?? '',
        quantita: '1',
        prezzo: a.prezzo_vendita != null ? String(a.prezzo_vendita) : '',
        disponibili: a.quantita,
      },
    ]);
    setScelta(null);
  }

  const modifica = (chiave: string, campi: Partial<RigaBozza>) =>
    setRighe((r) => r.map((x) => (x.chiave === chiave ? { ...x, ...campi } : x)));

  const creaAzienda = useMutation({
    mutationFn: async ({ nome }: { chiave: string; nome: string }) => {
      const { data, error } = await db().from('aziende').insert({ nome: nome.trim() }).select('id').single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (id, { chiave, nome }) => {
      // Compare subito nel menu, senza aspettare di rileggere l'elenco dal server.
      qc.setQueryData<Azienda[]>(['aziende'], (vecchie) =>
        [...(vecchie ?? []), { id, nome: nome.trim(), telefono: null, email: null, referente: null, note: null, attivo: true }]
          .sort((a, b) => a.nome.localeCompare(b.nome, 'it')),
      );
      void qc.invalidateQueries({ queryKey: ['aziende'] });
      modifica(chiave, { aziendaId: id });
      setNuovaAzienda(null);
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const salva = useMutation({
    mutationFn: async () => {
      const { data, error } = await db().rpc('crea_vendita', {
        dati: payloadVendita({ clienteId: cliente!.id, sedeId: sceglieSede ? sedeId : null, righe, consegna, trasporto, acconto }),
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: async (idVendita) => {
      toast.success('Vendita salvata');
      if (idVendita && allegati.length && profilo) {
        const falliti = await caricaAllegati(idVendita, profilo.id, allegati);
        if (falliti.length) toast.error(`Vendita salvata, ma questi allegati non sono stati caricati: ${falliti.join(', ')}. Puoi riprovare dalla scheda della vendita.`);
      }
      void qc.invalidateQueries({ queryKey: ['articoli'] });
      void qc.invalidateQueries({ queryKey: ['vendite'] });
      void qc.invalidateQueries({ queryKey: ['articoli-vendite'] });
      navigate(idVendita ? `/vendite/${idVendita}` : '/vendite');
    },
    onError: (e) => {
      toast.error(messaggioErrore(e, 'Salvataggio non riuscito: controlla i dati e riprova'));
      void qc.invalidateQueries({ queryKey: ['articoli'] });
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nuova vendita"
        description={!sceglieSede && profilo?.sedeNome ? `Sede: ${profilo.sedeNome}` : 'Compila cliente, articoli e acconto.'}
      />

      {sceglieSede && (
        <Card className="max-w-sm space-y-1.5 p-4">
          <Label htmlFor="sede-vendita">Sede della vendita</Label>
          <select id="sede-vendita" className={SELECT_CLASSE} value={sedeId} onChange={(e) => setSedeId(e.target.value)}>
            <option value="">Scegli…</option>
            {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </Card>
      )}

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">1. Cliente</h2>
        <SceltaCliente cliente={cliente} onScelto={scegliCliente} />
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">2. Articoli</h2>

        {righe.map((r, i) => {
          const Icona = ICONA_ORIGINE[r.origine];
          const aziendaBloccata = r.origine !== 'da_ordinare' && Boolean(articoli.data?.find((a) => a.id === r.articoloId)?.azienda_id);
          return (
            <div key={r.chiave} className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold', COLORE_ORIGINE[r.origine])}>
                  <Icona className="h-3.5 w-3.5" /> {i + 1}. {ETICHETTA_ORIGINE[r.origine]}
                </span>
                <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Togli articolo ${i + 1}`} onClick={() => setRighe((x) => x.filter((y) => y.chiave !== r.chiave))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="space-y-1.5 sm:col-span-5">
                  <Label htmlFor={`desc-${r.chiave}`}>Descrizione</Label>
                  <Input
                    id={`desc-${r.chiave}`}
                    value={r.descrizione}
                    readOnly={r.origine !== 'da_ordinare'}
                    placeholder={r.origine === 'da_ordinare' ? 'es. Cucina modello…, colore…, misure…' : undefined}
                    onChange={(e) => modifica(r.chiave, { descrizione: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-3">
                  <Label htmlFor={`az-${r.chiave}`}>Azienda</Label>
                  {nuovaAzienda?.chiave === r.chiave ? (
                    <div className="flex gap-1">
                      <Input autoFocus aria-label="Nome nuova azienda" value={nuovaAzienda.nome} onChange={(e) => setNuovaAzienda({ chiave: r.chiave, nome: e.target.value })} />
                      <Button size="icon" aria-label="Salva azienda" disabled={creaAzienda.isPending} onClick={() => nuovaAzienda.nome.trim() && creaAzienda.mutate(nuovaAzienda)}><Plus className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" aria-label="Annulla" onClick={() => setNuovaAzienda(null)}><X className="h-4 w-4" /></Button>
                    </div>
                  ) : (
                    <select
                      id={`az-${r.chiave}`}
                      className={SELECT_CLASSE}
                      value={r.aziendaId}
                      disabled={aziendaBloccata}
                      onChange={(e) => (e.target.value === '__nuova' ? setNuovaAzienda({ chiave: r.chiave, nome: '' }) : modifica(r.chiave, { aziendaId: e.target.value }))}
                    >
                      <option value="">Scegli…</option>
                      {aziende.data?.filter((a) => a.attivo || a.id === r.aziendaId).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                      <option value="__nuova">+ Nuova azienda…</option>
                    </select>
                  )}
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor={`qta-${r.chiave}`}>Quantità{r.disponibili !== null && <span className="text-muted-foreground"> (max {r.disponibili})</span>}</Label>
                  <Input id={`qta-${r.chiave}`} type="number" min={1} max={r.disponibili ?? undefined} value={r.quantita} onChange={(e) => modifica(r.chiave, { quantita: e.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor={`prezzo-${r.chiave}`}>Prezzo cad. €</Label>
                  <Input id={`prezzo-${r.chiave}`} type="number" min={0} step="0.01" inputMode="decimal" value={r.prezzo} onChange={(e) => modifica(r.chiave, { prezzo: e.target.value })} />
                </div>
              </div>
              {r.origine === 'da_ordinare' && (
                <div className="max-w-xs space-y-1.5">
                  <Label htmlFor={`cod-${r.chiave}`}>Codice catalogo (facoltativo)</Label>
                  <Input id={`cod-${r.chiave}`} value={r.codice} onChange={(e) => modifica(r.chiave, { codice: e.target.value })} />
                </div>
              )}
              {r.origine === 'da_ordinare' && (similiPerRiga.get(r.chiave)?.length ?? 0) > 0 && ordinaComunque[r.chiave] !== chiaveVerificaArticolo(r) && (
                <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="font-semibold">Articolo uguale o simile in magazzino. È lo stesso articolo?</p>
                  {similiPerRiga.get(r.chiave)?.map(a => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200 bg-white p-2">
                      <div><b>{a.descrizione}</b><p className="text-xs">{[a.codice, nomeAzienda.get(a.azienda_id ?? ''), 'Magazzino', nomeSede.get(a.sede_id ?? ''), a.posizione].filter(Boolean).join(' · ')} · {a.quantita} disponibili</p></div>
                      <Button type="button" size="sm" variant="outline" disabled={a.quantita < quantitaRiga(r)} onClick={() => modifica(r.chiave, { origine: 'magazzino', articoloId: a.id, codice: a.codice ?? '', descrizione: a.descrizione, aziendaId: a.azienda_id ?? r.aziendaId, prezzo: r.prezzo || String(a.prezzo_vendita ?? ''), disponibili: a.quantita })}>Usa questo</Button>
                    </div>
                  ))}
                  <Button type="button" variant="ghost" size="sm" onClick={() => setOrdinaComunque(p => ({ ...p, [r.chiave]: chiaveVerificaArticolo(r) }))}>Non è lo stesso: ordina comunque</Button>
                </div>
              )}
              <p className="text-right text-sm text-muted-foreground">Totale riga: <b className="text-foreground">{euro(quantitaRiga(r) * Math.max(0, numero(r.prezzo)))}</b></p>
            </div>
          );
        })}

        {scelta ? (
          <div className="space-y-2 rounded-lg border border-dashed p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">{ETICHETTA_ORIGINE[scelta]}: scegli la merce</p>
              <Button variant="ghost" size="sm" onClick={() => setScelta(null)}>Annulla</Button>
            </div>
            <SceltaMerce
              origine={scelta}
              articoli={articoli.data ?? []}
              nomeAzienda={nomeAzienda}
              nomeSede={nomeSede}
              giaScelti={giaScelti}
              onScelto={(a) => aggiungiArticolo(scelta, a)}
            />
          </div>
        ) : (
          righe.length > 0 && !sceltaTipo ? (
            <button
              type="button"
              onClick={() => setSceltaTipo(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/60 bg-primary/5 px-4 py-5 text-lg font-bold text-primary transition-colors hover:bg-primary/10"
            >
              <Plus className="h-6 w-6" /> Aggiungi articolo n. {righe.length + 1}
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border-2 border-dashed p-3">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <Plus className="h-4 w-4" /> Articolo n. {righe.length + 1}: scegli da dove arriva
                </p>
                {righe.length > 0 && <Button variant="ghost" size="sm" onClick={() => setSceltaTipo(false)}>Annulla</Button>}
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {(['magazzino', 'da_ordinare', 'expo'] as Origine[]).map((o) => {
                  const Icona = ICONA_ORIGINE[o];
                  return (
                    <button
                      key={o}
                      type="button"
                      className={cn('flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-4 text-base font-bold transition-shadow hover:shadow-md', COLORE_ORIGINE[o])}
                      onClick={() => {
                        setSceltaTipo(false);
                        if (o === 'da_ordinare') aggiungiDaOrdinare();
                        else setScelta(o);
                      }}
                    >
                      <Icona className="h-5 w-5" /> {ETICHETTA_ORIGINE[o]}
                    </button>
                  );
                })}
              </div>
            </div>
          )
        )}
      </Card>

      <Card className="grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">3. Consegna</h2>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cons-ind">Indirizzo di consegna</Label>
          <Input id="cons-ind" value={consegna.indirizzo} onChange={(e) => setConsegna({ ...consegna, indirizzo: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cons-citta">Città</Label>
          <Input id="cons-citta" value={consegna.citta} onChange={(e) => setConsegna({ ...consegna, citta: e.target.value })} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cons-piano">Piano *</Label>
            <Input id="cons-piano" required placeholder="Es. Terra, 1°" value={consegna.piano} onChange={(e) => setConsegna({ ...consegna, piano: e.target.value })} />
          </div>
          {(['ascensore', 'autoscala'] as const).map((campo) => (
            <div key={campo} className="space-y-1.5">
              <Label htmlFor={`cons-${campo}`}>{campo === 'ascensore' ? 'Ascensore' : 'Autoscala *'}</Label>
              <select
                id={`cons-${campo}`}
                required={campo === 'autoscala'}
                className={SELECT_CLASSE}
                value={consegna[campo] === null ? '' : consegna[campo] ? 'si' : 'no'}
                onChange={(e) => setConsegna({ ...consegna, [campo]: e.target.value === '' ? null : e.target.value === 'si' })}
              >
                <option value="">—</option>
                <option value="si">Sì</option>
                <option value="no">No</option>
              </select>
            </div>
          ))}
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cons-note">Note</Label>
          <Textarea id="cons-note" rows={2} value={consegna.note} onChange={(e) => setConsegna({ ...consegna, note: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trasporto">Trasporto e montaggio €</Label>
          <Input id="trasporto" type="number" min={0} step="0.01" value={trasporto} onChange={(e) => setTrasporto(e.target.value)} />
        </div>
      </Card>

      <Card className="grid gap-3 p-4 sm:grid-cols-3">
        <h2 className="font-semibold sm:col-span-3">4. Acconto</h2>
        <div className="space-y-1.5">
          <Label htmlFor="acc-importo">Importo €</Label>
          <Input id="acc-importo" type="number" min={0} step="0.01" value={acconto.importo} onChange={(e) => setAcconto({ ...acconto, importo: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="acc-metodo">Come ha pagato</Label>
          <select id="acc-metodo" className={SELECT_CLASSE} value={acconto.metodo} onChange={(e) => setAcconto({ ...acconto, metodo: e.target.value })}>
            {METODI.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="acc-note">Note acconto</Label>
          <Input id="acc-note" value={acconto.note} onChange={(e) => setAcconto({ ...acconto, note: e.target.value })} />
        </div>
        {numero(acconto.importo) > 0 && profilo && profilo.livello === 2 && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 sm:col-span-3">
            L’acconto viene registrato <b>in rosso (da incassare)</b>. Diventa verde quando l’amministrazione conferma di aver ricevuto i soldi.
          </p>
        )}
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">5. Allegati</h2>
        <p className="text-sm text-muted-foreground">Planimetrie, foto, preventivi firmati… (PDF, JPG, PNG, Word, Excel, fino a 20 MB l’uno). Vengono caricati quando salvi la vendita.</p>
        <GraffettaSelezione file={allegati} onChange={setAllegati} />
      </Card>

      <div className="sticky bottom-0 z-20 -mx-4 -mb-4 border-t bg-background/95 backdrop-blur sm:-mx-6 sm:-mb-6 lg:-mx-8 lg:-mb-7">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <span>Totale <b>{euro(totali.totale)}</b></span>
            <span>Acconto <b>{euro(totali.acconto)}</b></span>
            <span>Da saldare <b>{euro(totali.residuo)}</b></span>
            <span className="hidden text-muted-foreground sm:inline">{totali.pronti} pronti · {totali.daOrdinare} da ordinare</span>
          </div>
          <Button
            disabled={salva.isPending}
            onClick={() => {
              if (problemi.length > 0) {
                setMostraProblemi(true);
                return;
              }
              setConferma(true);
            }}
          >
            {salva.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salva vendita
          </Button>
        </div>
        {mostraProblemi && problemi.length > 0 && (
          <div role="alert" className="mx-auto max-w-[1480px] px-4 pb-3 sm:px-6 lg:px-8">
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              <p className="font-semibold">Prima di salvare manca:</p>
              <ul className="ml-5 list-disc">
                {problemi.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={conferma}
        onOpenChange={setConferma}
        title="Salvare la vendita?"
        description={
          profilo && profilo.livello < 3
            ? 'Dopo il salvataggio potrai aggiornare le note, ma per altre correzioni dovrai chiamare l’amministrazione. Controlla articoli, prezzi e acconto.'
            : 'Controlla articoli, prezzi e acconto.'
        }
        confirmLabel="Salva"
        onConfirm={() => salva.mutateAsync().catch(() => undefined)}
      />
    </div>
  );
}
