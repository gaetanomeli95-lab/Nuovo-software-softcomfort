/**
 * I dipendenti entrano con un nome utente (es. "marco.rossi"), senza email.
 * Supabase però richiede un'email: usiamo un indirizzo interno su un dominio
 * riservato (".invalid", RFC 2606) che non può ricevere posta. Così nessun
 * messaggio di "password dimenticata" può finire in una casella condivisa.
 */
export const DOMINIO_UTENTI = 'utenti.softcomfort.invalid';

const NOME_UTENTE = /^[a-z0-9]+([._-][a-z0-9]+)*$/;

export function normalizzaNomeUtente(valore: string): string {
  return valore.trim().toLowerCase();
}

export function nomeUtenteValido(valore: string): boolean {
  const v = normalizzaNomeUtente(valore);
  return v.length >= 3 && v.length <= 40 && NOME_UTENTE.test(v);
}

/** "marco.rossi" → email interna; un'email vera resta com'è. */
export function emailDaIdentificativo(valore: string): string {
  const v = normalizzaNomeUtente(valore);
  if (v.includes('@')) return v;
  return `${v}@${DOMINIO_UTENTI}`;
}

/** Per mostrare l'identificativo: il nome utente se è interno, altrimenti l'email. */
export function identificativoDaEmail(email: string | null | undefined): string {
  if (!email) return '';
  const suffisso = `@${DOMINIO_UTENTI}`;
  return email.endsWith(suffisso) ? email.slice(0, -suffisso.length) : email;
}

/** Regole minime per la password scelta dal dipendente. null = va bene. */
export function problemaPassword(password: string, nomeUtente?: string): string | null {
  if (password.length < 10) return 'Almeno 10 caratteri.';
  if (!/[0-9]/.test(password) || !/[a-zA-Z]/.test(password)) return 'Usa sia lettere che numeri.';
  if (nomeUtente && password.toLowerCase().includes(normalizzaNomeUtente(nomeUtente))) {
    return 'Non usare il tuo nome utente nella password.';
  }
  if (/^(.)\1+$/.test(password) || /(0123|1234|2345|3456|4567|5678|6789|password|softcomfort)/i.test(password)) {
    return 'Troppo facile da indovinare.';
  }
  return null;
}

/** "Marco Rossi" → "marco.rossi" (proposta, modificabile). */
export function proponiNomeUtente(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
}
