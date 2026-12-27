import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { KeyRound, Loader2, MapPin, Plus, SmartphoneNfc, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { db } from '@/nuovo/supabase';
import { useSessione } from '@/nuovo/auth/Sessione';
import { nomeUtenteValido, normalizzaNomeUtente, proponiNomeUtente } from '@/nuovo/identita';
import { NOME_LIVELLO, type Livello } from '@/nuovo/livelli';
import { TelegramCard } from './TelegramCard';
import { CopiaRiservaCard } from './CopiaRiservaCard';

interface RigaProfilo {
  id: string;
  nome: string;
  accesso: string | null;
  livello: Livello;
  attivo: boolean;
  sede_id: string | null;
}

interface Sede {
  id: string;
  nome: string;
}

const SELECT =
  'h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

async function chiamaGestioneUtenti(corpo: Record<string, unknown>): Promise<{ password_provvisoria: string }> {
  const { data, error } = await db().functions.invoke('gestisci-utenti', { body: corpo });
  if (error) {
    let messaggio = 'Operazione non riuscita';
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = await ctx.json();
        if (j?.errore) messaggio = j.errore;
      } catch {
        /* risposta non JSON */
      }
    }
    throw new Error(messaggio);
  }
  return data as { password_provvisoria: string };
}

export function UtentiPage() {
  const { profilo: io } = useSessione();
  const qc = useQueryClient();

  const profili = useQuery({
    queryKey: ['profili'],
    queryFn: async () => {
      const { data, error } = await db()
        .from('profili')
        .select('id, nome, accesso, livello, attivo, sede_id')
        .order('attivo', { ascending: false })
        .order('nome');
      if (error) throw error;
      return data as RigaProfilo[];
    },
  });

  const sedi = useQuery({
    queryKey: ['sedi'],
    queryFn: async () => {
      const { data, error } = await db().from('sedi').select('id, nome').order('nome');
      if (error) throw error;
      return data as Sede[];
    },
  });

  // --- Nuova sede
  const [nuovaSede, setNuovaSede] = useState('');
  const creaSede = useMutation({
    mutationFn: async (nome: string) => {
      const { error } = await db().from('sedi').insert({ nome });
      if (error) throw new Error(error.code === '23505' ? 'Esiste già una sede con questo nome' : error.message);
    },
    onSuccess: () => {
      setNuovaSede('');
      void qc.invalidateQueries({ queryKey: ['sedi'] });
      toast.success('Sede aggiunta');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // --- Nuovo account
  const [nome, setNome] = useState('');
  const [nomeUtente, setNomeUtente] = useState('');
  const [nomeUtenteToccato, setNomeUtenteToccato] = useState(false);
  const [livello, setLivello] = useState<Livello>(1);
  const [sedeId, setSedeId] = useState('');
  const [credenziali, setCredenziali] = useState<{ nome: string; accesso: string; password: string } | null>(null);

  const creaAccount = useMutation({
    mutationFn: () =>
      chiamaGestioneUtenti({
        azione: 'crea',
        nome: nome.trim(),
        nome_utente: normalizzaNomeUtente(nomeUtente),
        livello,
        sede_id: sedeId || null,
      }),
    onSuccess: (r) => {
      setCredenziali({ nome: nome.trim(), accesso: normalizzaNomeUtente(nomeUtente), password: r.password_provvisoria });
      setNome('');
      setNomeUtente('');
      setNomeUtenteToccato(false);
      void qc.invalidateQueries({ queryKey: ['profili'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function onCrea(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return toast.error('Scrivi nome e cognome');
    const u = normalizzaNomeUtente(nomeUtente);
    if (!u.includes('@') && !nomeUtenteValido(u)) {
      return toast.error('Nome utente: solo lettere minuscole, numeri, punto o trattino (es. marco.rossi)');
    }
    if (livello < 3 && !sedeId) return toast.error('Scegli la sede');
    creaAccount.mutate();
  }

  // --- Modifiche a un account
  const aggiorna = useMutation({
    mutationFn: async ({ id, campi }: { id: string; campi: Partial<RigaProfilo> }) => {
      const { error } = await db().from('profili').update(campi).eq('id', id);
      if (error) throw new Error(error.message.includes('almeno un account') ? 'Deve restare almeno un amministratore attivo' : 'Modifica non riuscita');
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['profili'] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const reimposta = useMutation({
    mutationFn: (p: RigaProfilo) => chiamaGestioneUtenti({ azione: 'reimposta_password', utente_id: p.id }),
    onSuccess: (r, p) => setCredenziali({ nome: p.nome, accesso: p.accesso ?? '', password: r.password_provvisoria }),
    onError: (e: Error) => toast.error(e.message),
  });

  const azzeraTelefono = useMutation({
    mutationFn: (p: RigaProfilo) => chiamaGestioneUtenti({ azione: 'azzera_verifica', utente_id: p.id }),
    onSuccess: (_r, p) => toast.success(`Codice telefono azzerato: al prossimo accesso ${p.nome} collegherà il telefono nuovo.`),
    onError: (e: Error) => toast.error(e.message),
  });

  const nomeSede = (id: string | null) => sedi.data?.find((s) => s.id === id)?.nome ?? '—';

  return (
    <div className="space-y-6">
      <PageHeader title="Utenti e sedi" description="Account personali, livelli di accesso e sedi." />

      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card className="space-y-3 p-4">
          <h2 className="flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4" /> Sedi</h2>
          <ul className="space-y-1 text-sm">
            {sedi.data?.map((s) => <li key={s.id} className="rounded-md bg-muted px-2 py-1">{s.nome}</li>)}
            {sedi.data?.length === 0 && <li className="text-muted-foreground">Nessuna sede: aggiungi la prima.</li>}
          </ul>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (nuovaSede.trim()) creaSede.mutate(nuovaSede.trim());
            }}
          >
            <Input placeholder="Nome sede" value={nuovaSede} onChange={(e) => setNuovaSede(e.target.value)} aria-label="Nome nuova sede" />
            <Button type="submit" size="sm" disabled={creaSede.isPending}><Plus className="h-4 w-4" /></Button>
          </form>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><UserPlus className="h-4 w-4" /> Nuovo account</h2>
          <form onSubmit={onCrea} className="grid gap-3 sm:grid-cols-2" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome e cognome</Label>
              <Input
                id="nome"
                value={nome}
                onChange={(e) => {
                  setNome(e.target.value);
                  if (!nomeUtenteToccato) setNomeUtente(proponiNomeUtente(e.target.value));
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nome-utente">Nome utente</Label>
              <Input
                id="nome-utente"
                autoCapitalize="none"
                spellCheck={false}
                value={nomeUtente}
                onChange={(e) => {
                  setNomeUtenteToccato(true);
                  setNomeUtente(e.target.value);
                }}
              />
              <p className="text-xs text-muted-foreground">Per l’amministrazione si può usare un’email vera.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="livello">Livello</Label>
              <select id="livello" className={SELECT} value={livello} onChange={(e) => setLivello(Number(e.target.value) as Livello)}>
                {([1, 2, 3] as Livello[]).map((l) => (
                  <option key={l} value={l}>{l} · {NOME_LIVELLO[l]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sede">Sede</Label>
              <select id="sede" className={SELECT} value={sedeId} onChange={(e) => setSedeId(e.target.value)}>
                <option value="">{livello === 3 ? 'Nessuna (tutte)' : 'Scegli…'}</option>
                {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={creaAccount.isPending}>
                {creaAccount.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Crea account
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <TelegramCard />
        <CopiaRiservaCard />
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Nome</th>
              <th className="px-3 py-2">Accesso</th>
              <th className="px-3 py-2">Livello</th>
              <th className="px-3 py-2">Sede</th>
              <th className="px-3 py-2">Attivo</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {profili.isLoading && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Caricamento…</td></tr>
            )}
            {profili.data?.map((p) => {
              const sonoIo = p.id === io?.id;
              return (
                <tr key={p.id} className={p.attivo ? 'border-b' : 'border-b opacity-60'}>
                  <td className="px-3 py-2 font-medium">{p.nome}{sonoIo && <span className="ml-1 text-xs text-muted-foreground">(tu)</span>}</td>
                  <td className="px-3 py-2 font-mono text-xs">{p.accesso}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Livello di ${p.nome}`}
                      className={SELECT}
                      value={p.livello}
                      disabled={sonoIo}
                      onChange={(e) => aggiorna.mutate({ id: p.id, campi: { livello: Number(e.target.value) as Livello } })}
                    >
                      {([1, 2, 3] as Livello[]).map((l) => <option key={l} value={l}>{l} · {NOME_LIVELLO[l]}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Sede di ${p.nome}`}
                      className={SELECT}
                      value={p.sede_id ?? ''}
                      onChange={(e) => aggiorna.mutate({ id: p.id, campi: { sede_id: e.target.value || null } })}
                    >
                      <option value="">{nomeSede(null)}</option>
                      {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`${p.nome} attivo`}
                      className="h-4 w-4"
                      checked={p.attivo}
                      disabled={sonoIo}
                      onChange={(e) => aggiorna.mutate({ id: p.id, campi: { attivo: e.target.checked } })}
                    />
                  </td>
                  <td className="space-x-1.5 whitespace-nowrap px-3 py-2 text-right">
                    {p.livello === 3 && !sonoIo && (
                      <ConfirmDialog
                        trigger={
                          <Button variant="outline" size="sm">
                            <SmartphoneNfc className="mr-1.5 h-3.5 w-3.5" /> Azzera codice telefono
                          </Button>
                        }
                        title={`Azzerare il codice telefono di ${p.nome}?`}
                        description="Da usare solo se ha perso o cambiato il telefono. Al prossimo accesso dovrà collegare il telefono nuovo inquadrando un codice QR. Arriva un avviso di sicurezza su Telegram."
                        confirmLabel="Azzera"
                        destructive
                        onConfirm={() => azzeraTelefono.mutateAsync(p).catch(() => undefined)}
                      />
                    )}
                    <ConfirmDialog
                      trigger={
                        <Button variant="outline" size="sm">
                          <KeyRound className="mr-1.5 h-3.5 w-3.5" /> Nuova password
                        </Button>
                      }
                      title="Nuova password provvisoria"
                      description={`La password attuale di ${p.nome} smetterà di funzionare. Al prossimo accesso dovrà sceglierne una nuova.`}
                      confirmLabel="Genera password"
                      onConfirm={() => reimposta.mutateAsync(p).catch(() => undefined)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Dialog open={credenziali !== null} onOpenChange={(open) => !open && setCredenziali(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Credenziali per {credenziali?.nome}</DialogTitle>
            <DialogDescription>
              Comunicale a voce o scrivile su un foglio da consegnare a mano. Non mandarle in chat o via email.
              Al primo accesso la persona sceglierà la sua password.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-lg bg-muted p-4 text-center">
            <p className="text-sm text-muted-foreground">Nome utente</p>
            <p className="font-mono text-xl font-bold">{credenziali?.accesso}</p>
            <p className="pt-2 text-sm text-muted-foreground">Password provvisoria</p>
            <p className="font-mono text-2xl font-bold tracking-wider">{credenziali?.password}</p>
          </div>
          <DialogFooter>
            <Button onClick={() => setCredenziali(null)}>Fatto</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
