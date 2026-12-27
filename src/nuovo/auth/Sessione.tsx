import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { db } from '@/nuovo/supabase';
import { emailDaIdentificativo, identificativoDaEmail } from '@/nuovo/identita';
import type { Livello } from '@/nuovo/livelli';
import { chiaveSessione, riconosciDispositivo } from './dispositivo';

export interface Profilo {
  id: string;
  nome: string;
  livello: Livello;
  attivo: boolean;
  sedeId: string | null;
  sedeNome: string | null;
}

export type StatoSessione =
  | 'caricamento'
  | 'anonimo'
  /** Password provvisoria data dall'amministrazione: va cambiata prima di entrare. */
  | 'cambio_password'
  /** Account creato ma non (più) attivo. */
  | 'non_attivo'
  /** Il profilo non si è potuto leggere (rete o permessi): non è la stessa cosa di "non attivo". */
  | 'errore'
  /** Livello 3: deve ancora attivare la verifica in due passaggi (codice dal telefono). */
  | 'attiva_verifica'
  /** Livello 3: ha la verifica attiva, deve scrivere il codice di adesso. */
  | 'codice_verifica'
  | 'attivo';

interface SessioneCtx {
  stato: StatoSessione;
  profilo: Profilo | null;
  identificativo: string;
  accedi: (identificativo: string, password: string) => Promise<void>;
  esci: () => Promise<void>;
  impostaPassword: (nuova: string) => Promise<void>;
  ricarica: () => Promise<void>;
}

const Ctx = createContext<SessioneCtx | null>(null);

async function leggiProfilo(id: string): Promise<Profilo | null> {
  const { data, error } = await db()
    .from('profili')
    .select('id, nome, livello, attivo, sede_id, sedi(nome)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const sede = data.sedi as unknown as { nome: string } | null;
  return {
    id: data.id,
    nome: data.nome,
    livello: data.livello as Livello,
    attivo: data.attivo,
    sedeId: data.sede_id,
    sedeNome: sede?.nome ?? null,
  };
}

function deveCambiarePassword(session: Session): boolean {
  return session.user.user_metadata?.deve_cambiare_password === true;
}

export function SessioneProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const qc = useQueryClient();

  useEffect(() => {
    const client = db();
    client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = client.auth.onAuthStateChange((_evento, nuova) => setSession(nuova));
    return () => data.subscription.unsubscribe();
  }, []);

  const utenteId = session?.user.id ?? null;

  const profiloQuery = useQuery({
    queryKey: ['profilo', utenteId],
    queryFn: () => leggiProfilo(utenteId!),
    enabled: Boolean(utenteId),
    staleTime: 60_000,
  });
  const profilo = utenteId ? profiloQuery.data ?? null : null;
  const caricandoProfilo = Boolean(utenteId) && profiloQuery.isPending;
  const profiloInErrore = Boolean(utenteId) && profiloQuery.isError;

  // Livello 3: codice dal telefono ("aal2") oppure dispositivo già ricordato. Il database lo pretende comunque.
  const servonoDuePassaggi = profilo?.attivo === true && profilo.livello === 3;
  const garanziaQuery = useQuery({
    queryKey: ['garanzia-accesso', utenteId, chiaveSessione(session?.access_token)],
    queryFn: async () => {
      const { data, error } = await db().auth.mfa.getAuthenticatorAssuranceLevel();
      if (error) throw error;
      if (data.currentLevel === 'aal2' || (await riconosciDispositivo(utenteId!))) return 'ok' as const;
      return data.nextLevel === 'aal2' ? ('codice_verifica' as const) : ('attiva_verifica' as const);
    },
    enabled: servonoDuePassaggi && Boolean(session),
    staleTime: Infinity,
  });

  const caricaProfilo = useCallback(async () => {
    await profiloQuery.refetch();
    await qc.invalidateQueries({ queryKey: ['garanzia-accesso'] });
  }, [profiloQuery, qc]);

  const accedi = useCallback(async (identificativo: string, password: string) => {
    const { error } = await db().auth.signInWithPassword({
      email: emailDaIdentificativo(identificativo),
      password,
    });
    if (error) throw error;
  }, []);

  const esci = useCallback(async () => {
    await db().auth.signOut();
    qc.clear();
  }, [qc]);

  const impostaPassword = useCallback(async (nuova: string) => {
    const { data, error } = await db().auth.updateUser({
      password: nuova,
      data: { deve_cambiare_password: false },
    });
    if (error) throw error;
    // Aggiorna subito lo stato senza aspettare il prossimo rinnovo della sessione.
    const { data: s } = await db().auth.getSession();
    setSession(s.session ?? (data.user && session ? { ...session, user: data.user } : session));
  }, [session]);

  const stato: StatoSessione = useMemo(() => {
    if (session === undefined) return 'caricamento';
    if (session === null) return 'anonimo';
    if (deveCambiarePassword(session)) return 'cambio_password';
    if (caricandoProfilo && !profilo) return 'caricamento';
    if (profiloInErrore) return 'errore';
    if (!profilo || !profilo.attivo) return 'non_attivo';
    if (servonoDuePassaggi) {
      if (garanziaQuery.isPending) return 'caricamento';
      if (garanziaQuery.isError) return 'errore';
      if (garanziaQuery.data !== 'ok') return garanziaQuery.data;
    }
    return 'attivo';
  }, [session, profilo, caricandoProfilo, profiloInErrore, servonoDuePassaggi, garanziaQuery.isPending, garanziaQuery.isError, garanziaQuery.data]);

  const value = useMemo<SessioneCtx>(
    () => ({
      stato,
      profilo,
      identificativo: identificativoDaEmail(session?.user.email),
      accedi,
      esci,
      impostaPassword,
      ricarica: caricaProfilo,
    }),
    [stato, profilo, session, accedi, esci, impostaPassword, caricaProfilo],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSessione(): SessioneCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSessione deve stare dentro <SessioneProvider>');
  return ctx;
}
