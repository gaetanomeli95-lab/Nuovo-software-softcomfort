import { db } from '@/nuovo/supabase';

/**
 * Codice dal telefono una volta sola per dispositivo (livello 3).
 * Dopo il codice il database consegna un segreto, che resta in questo browser;
 * agli accessi successivi bastano password + segreto. Lo controlla il database.
 */
const chiave = (utenteId: string) => `softcomfort-dispositivo-${utenteId}`;

/** Identità della sessione dal token: non cambia al rinnovo orario, così la pagina non si ricarica. */
export function chiaveSessione(token: string | undefined): string | null {
  try {
    const parte = token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const dati = JSON.parse(atob(parte.padEnd(Math.ceil(parte.length / 4) * 4, '='))) as { session_id?: string; aal?: string };
    return `${dati.session_id ?? ''}:${dati.aal ?? 'aal1'}`;
  } catch {
    return null;
  }
}

/** "Chrome su Windows": serve a riconoscere il dispositivo nell'avviso Telegram. */
export function nomeDispositivo(ua: string): string {
  const sistema = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : 'altro sistema';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\/|CriOS\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari' : 'app';
  return `${browser} su ${sistema}`;
}

export async function riconosciDispositivo(utenteId: string): Promise<boolean> {
  let segreto: string | null = null;
  try {
    segreto = localStorage.getItem(chiave(utenteId));
  } catch {
    return false;
  }
  if (!segreto) return false;
  const { data, error } = await db().rpc('riconosci_dispositivo', { segreto });
  if (error) throw error;
  return data === true;
}

export async function ricordaDispositivo(): Promise<void> {
  const { data: s } = await db().auth.getSession();
  if (!s.session) return;
  const { data, error } = await db().rpc('ricorda_dispositivo', { nome: nomeDispositivo(navigator.userAgent) });
  if (error) throw error;
  localStorage.setItem(chiave(s.session.user.id), data as string);
}
