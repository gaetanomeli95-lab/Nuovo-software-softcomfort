import { useState, type FormEvent, type ReactNode } from 'react';
import { Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SoftComfortBrand } from '@/components/common/SoftComfortBrand';
import { problemaPassword } from '@/nuovo/identita';
import { useSessione } from './Sessione';

export function Cornice({ titolo, descrizione, children }: { titolo: string; descrizione: string; children: ReactNode }) {
  return (
    <div className="softcomfort-shell relative flex min-h-screen items-center justify-center overflow-hidden p-4 text-[#f8f4ee]">
      <div className="pointer-events-none absolute -left-40 -top-48 h-[34rem] w-[34rem] rounded-full bg-primary/15 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-56 -right-32 h-[36rem] w-[36rem] rounded-full bg-[#d9a858]/10 blur-[125px]" />
      <div className="relative w-full max-w-md">
        <div className="mb-7 flex flex-col items-center text-center">
          <SoftComfortBrand
            className="justify-center text-[#f8f4ee]"
            imageClassName="h-16 w-16 rounded-[20px]"
            showTagline={false}
          />
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#f8f4ee]">
            Gestionale Soft Comfort
          </h1>
        </div>
        <Card className="border-white/10 bg-[#fffefd] shadow-[0_32px_90px_rgba(0,0,0,0.34)]">
          <CardHeader>
            <CardTitle>{titolo}</CardTitle>
            <CardDescription>{descrizione}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </div>
  );
}

export function Errore({ testo }: { testo: string | null }) {
  if (!testo) return null;
  return (
    <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {testo}
    </p>
  );
}

export function AccessoPage() {
  const { accedi } = useSessione();
  const [identificativo, setIdentificativo] = useState('');
  const [password, setPassword] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErrore(null);
    if (!identificativo.trim() || !password) {
      setErrore('Scrivi nome utente e password.');
      return;
    }
    setInvio(true);
    try {
      await accedi(identificativo, password);
    } catch (err) {
      const e = err as { status?: number; name?: string };
      if (!navigator.onLine || e.status === 0 || e.name === 'AuthRetryableFetchError') {
        setErrore('Il gestionale non è raggiungibile. Controlla la connessione internet e riprova.');
      } else {
        // Messaggio volutamente generico: non diciamo se esiste il nome utente.
        setErrore('Nome utente o password non corretti. Se l’hai dimenticata, chiedi all’amministrazione.');
      }
    } finally {
      setInvio(false);
    }
  }

  return (
    <Cornice titolo="Accedi" descrizione="Usa il tuo account personale. La password non va mai data a nessuno.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="identificativo">Nome utente o email</Label>
          <Input
            id="identificativo"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={identificativo}
            onChange={(e) => setIdentificativo(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Errore testo={errore} />
        <Button type="submit" className="w-full" disabled={invio}>
          {invio && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Entra
        </Button>
      </form>
    </Cornice>
  );
}

export function CambioPasswordPage() {
  const { impostaPassword, identificativo, esci } = useSessione();
  const [nuova, setNuova] = useState('');
  const [conferma, setConferma] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErrore(null);
    const problema = problemaPassword(nuova, identificativo);
    if (problema) {
      setErrore(problema);
      return;
    }
    if (nuova !== conferma) {
      setErrore('Le due password non coincidono.');
      return;
    }
    setInvio(true);
    try {
      await impostaPassword(nuova);
    } catch {
      setErrore('Non è stato possibile salvare la password. Riprova.');
    } finally {
      setInvio(false);
    }
  }

  return (
    <Cornice
      titolo="Scegli la tua password"
      descrizione="Stai usando una password provvisoria. Scegline una tua: da adesso la saprai solo tu."
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          Almeno 10 caratteri, con lettere e numeri. Non usare il tuo nome o date di nascita.
        </p>
        <div className="space-y-1.5">
          <Label htmlFor="nuova">Nuova password</Label>
          <Input id="nuova" type="password" autoComplete="new-password" value={nuova} onChange={(e) => setNuova(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="conferma">Ripeti la password</Label>
          <Input id="conferma" type="password" autoComplete="new-password" value={conferma} onChange={(e) => setConferma(e.target.value)} />
        </div>
        <Errore testo={errore} />
        <Button type="submit" className="w-full" disabled={invio}>
          {invio && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Salva ed entra
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => void esci()}>
          Esci
        </Button>
      </form>
    </Cornice>
  );
}

export function AccountNonAttivoPage() {
  const { esci, identificativo, ricarica } = useSessione();
  return (
    <Cornice
      titolo="Account non attivo"
      descrizione={`L’account “${identificativo}” non è ancora attivo oppure è stato disattivato.`}
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Chiedi all’amministrazione di attivarlo. Appena fatto, premi “Riprova”.
        </p>
        <Button className="w-full" onClick={() => void ricarica()}>Riprova</Button>
        <Button variant="ghost" className="w-full" onClick={() => void esci()}>
          <LogOut className="mr-2 h-4 w-4" /> Esci
        </Button>
      </div>
    </Cornice>
  );
}

export function ErroreProfiloPage() {
  const { esci, ricarica } = useSessione();
  return (
    <Cornice
      titolo="Collegamento non riuscito"
      descrizione="Sei entrato, ma non è stato possibile leggere il tuo profilo dal server."
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Controlla la connessione internet e premi “Riprova”. Se il problema continua, avvisa chi gestisce il gestionale.
        </p>
        <Button className="w-full" onClick={() => void ricarica()}>Riprova</Button>
        <Button variant="ghost" className="w-full" onClick={() => void esci()}>
          <LogOut className="mr-2 h-4 w-4" /> Esci
        </Button>
      </div>
    </Cornice>
  );
}

export function CaricamentoPage() {
  return (
    <div className="softcomfort-shell flex min-h-screen items-center justify-center text-[#f8f4ee]" role="status">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Apertura del gestionale…
    </div>
  );
}
