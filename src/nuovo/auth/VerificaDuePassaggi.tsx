import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Loader2, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { db } from '@/nuovo/supabase';
import { Cornice, Errore } from './SchermateAccesso';
import { useSessione } from './Sessione';
import { qrSicuro } from './qr';
import { ricordaDispositivo } from './dispositivo';

/**
 * Verifica in due passaggi per il livello 3 (amministrazione).
 * Dopo la password serve il codice di 6 cifre che cambia ogni 30 secondi
 * nell'app del telefono (Google Authenticator, Microsoft Authenticator o l'app Password dell'iPhone).
 * Su un dispositivo già ricordato basta la password; altrimenti il database tratta come livello 2 chi non ha messo il codice.
 */

function CampoCodice({ valore, onChange }: { valore: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="codice">Codice di 6 cifre</Label>
      <Input
        id="codice"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="123456"
        className="text-center font-mono text-2xl tracking-[0.4em]"
        value={valore}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        autoFocus
      />
    </div>
  );
}

function Ricorda({ valore, onChange }: { valore: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={valore} onChange={(e) => onChange(e.target.checked)} />
      <span>
        Non chiedere più il codice su questo dispositivo
        <span className="block text-xs text-muted-foreground">Togli la spunta se il PC lo usano anche altri.</span>
      </span>
    </label>
  );
}

function messaggio(e: unknown): string {
  const testo = e instanceof Error ? e.message.toLowerCase() : '';
  if (testo.includes('invalid') || testo.includes('code')) return 'Codice sbagliato o scaduto. Scrivi quello che vedi adesso nell’app.';
  if (testo.includes('disabled')) return 'La verifica in due passaggi non è attiva sul server. Avvisa chi gestisce il gestionale.';
  return 'Non è stato possibile completare la verifica. Controlla la connessione e riprova.';
}

export function AttivaVerificaPage() {
  const { esci } = useSessione();
  const [fattore, setFattore] = useState<{ id: string; qr: string; segreto: string } | null>(null);
  const [codice, setCodice] = useState('');
  const [ricorda, setRicorda] = useState(true);
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);
  const avviato = useRef(false);

  useEffect(() => {
    if (avviato.current) return;
    avviato.current = true;
    (async () => {
      try {
        // Tentativi lasciati a metà: si tolgono, altrimenti il server non ne accetta uno nuovo.
        const { data: elenco } = await db().auth.mfa.listFactors();
        for (const f of elenco?.all ?? []) {
          if (f.status === 'unverified') await db().auth.mfa.unenroll({ factorId: f.id });
        }
        const { data, error } = await db().auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: `Telefono ${new Date().toLocaleDateString('it-IT')}`,
          issuer: 'Soft Comfort',
        });
        if (error) throw error;
        setFattore({ id: data.id, qr: qrSicuro(data.totp.qr_code), segreto: data.totp.secret });
      } catch (e) {
        setErrore(messaggio(e));
      }
    })();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!fattore || codice.length !== 6) return;
    setErrore(null);
    setInvio(true);
    try {
      const { error } = await db().auth.mfa.challengeAndVerify({ factorId: fattore.id, code: codice });
      if (error) throw error;
      if (ricorda) await ricordaDispositivo().catch(() => toast.error('Accesso riuscito, ma questo dispositivo non è stato ricordato.'));
      // La sessione passa a "aal2": il gestionale si apre da solo.
    } catch (err) {
      setErrore(messaggio(err));
      setCodice('');
    } finally {
      setInvio(false);
    }
  }

  return (
    <Cornice
      titolo="Proteggi l’amministrazione"
      descrizione="Il tuo account vede incassi e correzioni: oltre alla password serve un codice dal tuo telefono. Si fa una volta sola per dispositivo."
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          <li>
            Sul telefono apri un’app per i codici: <b>Google Authenticator</b>, <b>Microsoft Authenticator</b> oppure,
            su iPhone, l’app <b>Password</b> → Codici.
          </li>
          <li>Premi <b>+</b> e inquadra questo codice QR.</li>
          <li>Scrivi qui sotto le 6 cifre che compaiono nell’app.</li>
        </ol>
        <div className="grid place-items-center rounded-xl border bg-white p-3">
          {fattore ? (
            <img src={fattore.qr} alt="Codice QR da inquadrare con l’app del telefono" className="h-48 w-48" />
          ) : (
            <div className="grid h-48 w-48 place-items-center text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" /></div>
          )}
        </div>
        {fattore && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Stai usando il telefono stesso e non puoi inquadrare?</summary>
            <p className="mt-1">Nell’app scegli “inserisci chiave” e scrivi: <span className="break-all font-mono font-semibold text-foreground">{fattore.segreto}</span></p>
          </details>
        )}
        <CampoCodice valore={codice} onChange={setCodice} />
        <Ricorda valore={ricorda} onChange={setRicorda} />
        <Errore testo={errore} />
        <Button type="submit" className="w-full" disabled={invio || !fattore || codice.length !== 6}>
          {invio ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
          Attiva ed entra
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => void esci()}>
          <LogOut className="mr-2 h-4 w-4" /> Esci
        </Button>
      </form>
    </Cornice>
  );
}

export function CodiceVerificaPage() {
  const { esci } = useSessione();
  const [codice, setCodice] = useState('');
  const [ricorda, setRicorda] = useState(true);
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (codice.length !== 6) return;
    setErrore(null);
    setInvio(true);
    try {
      const { data, error: errElenco } = await db().auth.mfa.listFactors();
      if (errElenco) throw errElenco;
      const fattore = data.totp[0];
      if (!fattore) throw new Error('nessun telefono collegato');
      const { error } = await db().auth.mfa.challengeAndVerify({ factorId: fattore.id, code: codice });
      if (error) throw error;
      if (ricorda) await ricordaDispositivo().catch(() => toast.error('Accesso riuscito, ma questo dispositivo non è stato ricordato.'));
    } catch (err) {
      setErrore(messaggio(err));
      setCodice('');
    } finally {
      setInvio(false);
    }
  }

  return (
    <Cornice titolo="Codice dal telefono" descrizione="Apri l’app dei codici sul telefono e scrivi le 6 cifre di Soft Comfort.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <CampoCodice valore={codice} onChange={setCodice} />
        <Ricorda valore={ricorda} onChange={setRicorda} />
        <Errore testo={errore} />
        <Button type="submit" className="w-full" disabled={invio || codice.length !== 6}>
          {invio ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Smartphone className="mr-2 h-4 w-4" />}
          Entra
        </Button>
        <p className="text-xs text-muted-foreground">
          Telefono perso o cambiato? Chiedi all’altro amministratore di premere “Azzera codice telefono” sul tuo account
          in Utenti e sedi, poi rientra e collega il telefono nuovo.
        </p>
        <Button type="button" variant="ghost" className="w-full" onClick={() => void esci()}>
          <LogOut className="mr-2 h-4 w-4" /> Esci
        </Button>
      </form>
    </Cornice>
  );
}
