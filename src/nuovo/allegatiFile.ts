import { db } from '@/nuovo/supabase';

export const TIPI_ACCETTATI = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.gif,.doc,.docx,.xls,.xlsx,.txt';
export const DIMENSIONE_MASSIMA = 20 * 1024 * 1024;

export interface Allegato {
  id: string;
  nome: string;
  percorso: string;
  tipo: string | null;
  dimensione: number | null;
  created_at: string;
  caricato: { nome: string } | null;
}

export function dimensioneLeggibile(byte: number | null | undefined): string {
  if (!byte) return '';
  if (byte < 1024 * 1024) return `${Math.max(1, Math.round(byte / 1024))} KB`;
  return `${(byte / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Nome sicuro per l'archivio: niente spazi o caratteri strani nel percorso. */
export function nomeFileSicuro(nome: string): string {
  const punto = nome.lastIndexOf('.');
  const base = (punto > 0 ? nome.slice(0, punto) : nome)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'file';
  const estensione = punto > 0 ? nome.slice(punto + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  return estensione ? `${base}.${estensione}` : base;
}

export function problemaFile(f: File): string | null {
  if (f.size > DIMENSIONE_MASSIMA) return `“${f.name}” supera 20 MB`;
  const estensione = f.name.split('.').pop()?.toLowerCase() ?? '';
  if (!TIPI_ACCETTATI.split(',').includes(`.${estensione}`)) return `“${f.name}”: tipo di file non accettato`;
  return null;
}

/** Carica i file nell'archivio privato e li collega alla vendita. Restituisce i nomi non riusciti. */
export async function caricaAllegati(venditaId: string, utenteId: string, file: File[]): Promise<string[]> {
  const falliti: string[] = [];
  for (const f of file) {
    const percorso = `${venditaId}/${crypto.randomUUID()}-${nomeFileSicuro(f.name)}`;
    const su = await db().storage.from('allegati').upload(percorso, f, { contentType: f.type || undefined, upsert: false });
    if (su.error) {
      falliti.push(f.name);
      continue;
    }
    const { error } = await db().from('vendita_allegati').insert({
      vendita_id: venditaId,
      nome: f.name,
      percorso,
      tipo: f.type || null,
      dimensione: f.size,
      caricato_da: utenteId,
    });
    if (error) falliti.push(f.name);
  }
  return falliti;
}

