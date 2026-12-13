// Notifiche Telegram per l'amministrazione (livello 3).
//
// Il token del bot NON è nel codice: va inserito nei segreti delle Edge Functions
// di Supabase con il nome TELEGRAM_BOT_TOKEN.
//
// Azioni (POST JSON):
//  - { azione: "invia" }            chiamata ogni minuto dal database, con l'intestazione x-softcomfort-segreto
//  - { azione: "stato" }            dal gestionale (livello 3): bot configurato? Telegram collegato?
//  - { azione: "collega", codice }  dal gestionale (livello 3): cerca il codice mandato al bot e collega la chat
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const risposta = (corpo: unknown, stato = 200) =>
  new Response(JSON.stringify(corpo), { status: stato, headers: { ...CORS, 'Content-Type': 'application/json' } });

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const token = () => Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';

async function telegram(metodo: string, corpo?: unknown) {
  const r = await fetch(`https://api.telegram.org/bot${token()}/${metodo}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo ?? {}),
  });
  return r.json();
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

/** Utente collegato al gestionale, di livello 3 ed entrato con il codice dal telefono? */
async function amministratore(req: Request): Promise<string | null> {
  const chiamante = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data } = await chiamante.auth.getUser();
  if (!data.user) return null;
  const { data: p } = await admin.from('profili').select('livello, attivo').eq('id', data.user.id).maybeSingle();
  return p?.attivo && p.livello === 3 && garanzia(req) === 'aal2' ? data.user.id : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return risposta({ errore: 'Metodo non consentito' }, 405);
  let corpo: { azione?: string; codice?: string } = {};
  try {
    corpo = await req.json();
  } catch {
    return risposta({ errore: 'Richiesta non valida' }, 400);
  }

  if (corpo.azione === 'invia') {
    const segreto = req.headers.get('x-softcomfort-segreto') ?? '';
    const { data: valido } = await admin.rpc('telegram_segreto_valido', { segreto });
    if (!valido) return risposta({ errore: 'Non autorizzato' }, 401);

    const { data: coda } = await admin.rpc('telegram_prendi_coda');
    const { data: destinatari } = await admin.rpc('telegram_destinatari');
    const chat = (destinatari ?? []).map((d: { chat_id: number }) => d.chat_id);
    let inviati = 0;
    for (const m of (coda ?? []) as { id: number; testo: string }[]) {
      if (!token() || chat.length === 0) {
        // Nessun bot o nessuno collegato: dopo 5 tentativi il messaggio esce dalla coda (niente valanghe dopo).
        await admin.rpc('telegram_esito', { messaggio: m.id, riuscito: false, errore: !token() ? 'bot non configurato' : 'nessun destinatario collegato' });
        continue;
      }
      let ok = true;
      let errore = '';
      for (const c of chat) {
        const r = await telegram('sendMessage', { chat_id: c, text: m.testo, disable_web_page_preview: true });
        if (!r.ok) {
          ok = false;
          errore = r.description ?? 'errore Telegram';
        }
      }
      await admin.rpc('telegram_esito', { messaggio: m.id, riuscito: ok, errore: ok ? null : errore });
      if (ok) inviati++;
    }
    return risposta({ inviati });
  }

  const utente = await amministratore(req);
  if (!utente) return risposta({ errore: 'Solo l’amministrazione' }, 403);

  if (corpo.azione === 'stato') {
    const { data: collegato } = await admin.rpc('telegram_collegato', { profilo: utente });
    if (!token()) return risposta({ bot: null, collegato: Boolean(collegato) });
    const me = await telegram('getMe');
    return risposta({ bot: me.ok ? me.result.username : null, collegato: Boolean(collegato) });
  }

  if (corpo.azione === 'collega') {
    if (!token()) return risposta({ errore: 'Il bot Telegram non è ancora configurato' }, 400);
    const codice = String(corpo.codice ?? '').trim().toUpperCase();
    if (!/^SC-\d{6}$/.test(codice)) return risposta({ errore: 'Codice non valido' }, 400);
    const aggiornamenti = await telegram('getUpdates', { limit: 100, allowed_updates: ['message'] });
    const messaggi = ((aggiornamenti.result ?? []) as { message?: { text?: string; chat?: { id: number; type: string } } }[])
      .map((u) => u.message)
      .filter((m) => m?.chat?.type === 'private' && (m.text ?? '').toUpperCase().includes(codice));
    const trovato = messaggi.at(-1);
    if (!trovato?.chat) return risposta({ errore: 'Non trovo il codice: hai mandato il messaggio al bot? Riprova tra qualche secondo.' }, 404);
    await admin.rpc('telegram_salva_collegamento', { profilo: utente, chat: trovato.chat.id });
    await telegram('sendMessage', { chat_id: trovato.chat.id, text: 'Collegato al gestionale Soft Comfort. Da adesso riceverai qui le nuove vendite, gli acconti e le consegne.' });
    return risposta({ collegato: true });
  }

  return risposta({ errore: 'Azione sconosciuta' }, 400);
});
