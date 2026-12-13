// Gestione account del gestionale (solo livello 3).
//
// Creare un utente o reimpostarne la password richiede la chiave "service role",
// che esiste solo qui sul server (Supabase la fornisce come variabile d'ambiente)
// e non arriva mai nel browser.
//
// Azioni (POST JSON):
//   { "azione": "crea", "nome_utente": "marco.rossi" | "email@vera.it", "nome": "Marco Rossi",
//     "livello": 1|2|3, "sede_id": uuid | null }
//   { "azione": "reimposta_password", "utente_id": uuid }
//   { "azione": "azzera_verifica", "utente_id": uuid }   toglie il telefono collegato (telefono perso o cambiato)
// Chi chiama deve essere livello 3 ed essere entrato con il codice dal telefono (aal2).
// Le operazioni delicate mandano un avviso di sicurezza su Telegram.
// Risposta: { "password_provvisoria": "..." } da comunicare a voce; al primo accesso va cambiata.
import { createClient } from 'npm:@supabase/supabase-js@2';

const DOMINIO_UTENTI = 'utenti.softcomfort.invalid';
const NOME_UTENTE = /^[a-z0-9]+([._-][a-z0-9]+)*$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function risposta(corpo: unknown, stato = 200) {
  return new Response(JSON.stringify(corpo), {
    status: stato,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

/** Password provvisoria leggibile a voce: senza caratteri ambigui (0/O, 1/l/I). */
function passwordProvvisoria(): string {
  const lettere = 'abcdefghjkmnpqrstuvwxyz';
  const cifre = '23456789';
  const casuali = crypto.getRandomValues(new Uint32Array(10));
  let p = '';
  for (let i = 0; i < 6; i++) p += lettere[casuali[i] % lettere.length];
  p += '-';
  for (let i = 6; i < 10; i++) p += cifre[casuali[i] % cifre.length];
  return p;
}

/** Livello di garanzia dell'accesso scritto nel token (già verificato da getUser). */
function garanzia(req: Request): string {
  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(parte.padEnd(parte.length + ((4 - (parte.length % 4)) % 4), '='))).aal ?? 'aal1';
  } catch {
    return 'aal1';
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return risposta({ errore: 'Metodo non consentito' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const chiavePubblica = Deno.env.get('SUPABASE_ANON_KEY')!;
  const chiaveServizio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // Chi sta chiamando?
  const chiamante = createClient(url, chiavePubblica, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: datiUtente } = await chiamante.auth.getUser();
  if (!datiUtente.user) return risposta({ errore: 'Non collegato' }, 401);

  const admin = createClient(url, chiaveServizio, { auth: { persistSession: false } });
  const { data: profilo } = await admin
    .from('profili')
    .select('nome, livello, attivo')
    .eq('id', datiUtente.user.id)
    .maybeSingle();
  if (!profilo?.attivo || profilo.livello !== 3) {
    return risposta({ errore: 'Solo l’amministrazione può gestire gli account' }, 403);
  }
  if (garanzia(req) !== 'aal2') {
    return risposta({ errore: 'Serve il codice dal telefono: esci e rientra.' }, 403);
  }
  const avvisa = (testo: string) => admin.rpc('telegram_avviso_sicurezza', { messaggio: testo });
  const nomeDi = async (id: string) =>
    (await admin.from('profili').select('nome').eq('id', id).maybeSingle()).data?.nome ?? 'utente';

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return risposta({ errore: 'Richiesta non valida' }, 400);
  }

  if (corpo.azione === 'crea') {
    const identificativo = String(corpo.nome_utente ?? '').trim().toLowerCase();
    const nome = String(corpo.nome ?? '').trim();
    const livello = Number(corpo.livello);
    const sedeId = corpo.sede_id ? String(corpo.sede_id) : null;

    const email = identificativo.includes('@') ? identificativo : `${identificativo}@${DOMINIO_UTENTI}`;
    if (identificativo.includes('@') ? !EMAIL.test(identificativo) : !(identificativo.length >= 3 && identificativo.length <= 40 && NOME_UTENTE.test(identificativo))) {
      return risposta({ errore: 'Nome utente non valido: solo lettere minuscole, numeri, punto o trattino (es. marco.rossi).' }, 400);
    }
    if (!nome) return risposta({ errore: 'Scrivi nome e cognome' }, 400);
    if (![1, 2, 3].includes(livello)) return risposta({ errore: 'Livello non valido' }, 400);
    if (livello < 3 && !sedeId) return risposta({ errore: 'Scegli la sede' }, 400);

    const password = passwordProvvisoria();
    const { data: creato, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nome, deve_cambiare_password: true },
    });
    if (error || !creato.user) {
      const giaEsiste = error?.message?.toLowerCase().includes('already');
      return risposta({ errore: giaEsiste ? 'Esiste già un account con questo nome utente' : 'Creazione non riuscita' }, giaEsiste ? 409 : 500);
    }

    const { error: errProfilo } = await admin
      .from('profili')
      .update({ nome, livello, sede_id: sedeId, attivo: true })
      .eq('id', creato.user.id);
    if (errProfilo) {
      await admin.auth.admin.deleteUser(creato.user.id);
      return risposta({ errore: 'Creazione non riuscita (profilo)' }, 500);
    }

    return risposta({ utente_id: creato.user.id, password_provvisoria: password });
  }

  if (corpo.azione === 'reimposta_password') {
    const utenteId = String(corpo.utente_id ?? '');
    if (!utenteId) return risposta({ errore: 'Utente mancante' }, 400);
    const { data: esistente } = await admin.auth.admin.getUserById(utenteId);
    if (!esistente.user) return risposta({ errore: 'Utente non trovato' }, 404);

    const password = passwordProvvisoria();
    const { error } = await admin.auth.admin.updateUserById(utenteId, {
      password,
      user_metadata: { ...esistente.user.user_metadata, deve_cambiare_password: true },
    });
    if (error) return risposta({ errore: 'Reimpostazione non riuscita' }, 500);
    await avvisa(`password reimpostata per ${await nomeDi(utenteId)}. Da: ${profilo.nome}.`);
    return risposta({ password_provvisoria: password });
  }

  if (corpo.azione === 'azzera_verifica') {
    const utenteId = String(corpo.utente_id ?? '');
    if (!utenteId) return risposta({ errore: 'Utente mancante' }, 400);
    if (utenteId === datiUtente.user.id) {
      return risposta({ errore: 'Non puoi azzerare il tuo: chiedilo all’altro amministratore.' }, 400);
    }
    const { data: fattori, error: errElenco } = await admin.auth.admin.mfa.listFactors({ userId: utenteId });
    if (errElenco) return risposta({ errore: 'Utente non trovato' }, 404);
    for (const f of fattori?.factors ?? []) {
      const { error } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: utenteId });
      if (error) return risposta({ errore: 'Azzeramento non riuscito' }, 500);
    }
    await avvisa(`codice telefono azzerato per ${await nomeDi(utenteId)}. Da: ${profilo.nome}. Al prossimo accesso collegherà un telefono nuovo.`);
    return risposta({ azzerati: fattori?.factors?.length ?? 0 });
  }

  return risposta({ errore: 'Azione sconosciuta' }, 400);
});
