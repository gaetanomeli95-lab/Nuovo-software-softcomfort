import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileText, Image as ImageIcon, Loader2, Paperclip, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { db } from '@/nuovo/supabase';
import { messaggioErrore } from '@/nuovo/dati';
import { TIPI_ACCETTATI, caricaAllegati, dimensioneLeggibile, problemaFile, type Allegato } from '@/nuovo/allegatiFile';

function Icona({ tipo }: { tipo: string | null }) {
  return tipo?.startsWith('image/') ? <ImageIcon className="h-4 w-4 shrink-0" /> : <FileText className="h-4 w-4 shrink-0" />;
}

/** Graffetta: sceglie i file (non li carica ancora). Usata nella Nuova vendita. */
export function GraffettaSelezione({ file, onChange }: { file: File[]; onChange: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  function aggiungi(lista: FileList | null) {
    if (!lista) return;
    const nuovi: File[] = [];
    for (const f of Array.from(lista)) {
      const problema = problemaFile(f);
      if (problema) toast.error(problema);
      else nuovi.push(f);
    }
    onChange([...file, ...nuovi]);
    if (input.current) input.current.value = '';
  }
  return (
    <div className="space-y-2">
      <input ref={input} type="file" multiple accept={TIPI_ACCETTATI} className="hidden" onChange={(e) => aggiungi(e.target.files)} aria-label="Scegli allegati" />
      <Button type="button" variant="outline" onClick={() => input.current?.click()}>
        <Paperclip className="mr-2 h-4 w-4" /> Allega file (PDF, foto, documenti)
      </Button>
      {file.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {file.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 px-3 py-1.5">
              <span className="flex min-w-0 items-center gap-2"><Icona tipo={f.type} /><span className="truncate">{f.name}</span><span className="shrink-0 text-xs text-muted-foreground">{dimensioneLeggibile(f.size)}</span></span>
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label={`Togli ${f.name}`} onClick={() => onChange(file.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Allegati di una vendita già salvata: elenco, apertura, aggiunta; eliminazione solo livello 3. */
export function AllegatiVendita({ venditaId, utenteId, puoEliminare }: { venditaId: string; utenteId: string; puoEliminare: boolean }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [apertura, setApertura] = useState<string | null>(null);

  const elenco = useQuery({
    queryKey: ['allegati', venditaId],
    queryFn: async () => {
      const { data, error } = await db()
        .from('vendita_allegati')
        .select('id, nome, percorso, tipo, dimensione, created_at, caricato:profili!vendita_allegati_caricato_da_fkey(nome)')
        .eq('vendita_id', venditaId)
        .order('created_at');
      if (error) throw error;
      return (data ?? []) as unknown as Allegato[];
    },
  });

  const carica = useMutation({
    mutationFn: async (file: File[]) => caricaAllegati(venditaId, utenteId, file),
    onSuccess: (falliti) => {
      void qc.invalidateQueries({ queryKey: ['allegati', venditaId] });
      if (falliti.length) toast.error(`Non caricati: ${falliti.join(', ')}`);
      else toast.success('Allegati caricati');
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const elimina = useMutation({
    mutationFn: async (a: Allegato) => {
      const { error } = await db().from('vendita_allegati').delete().eq('id', a.id);
      if (error) throw error;
      await db().storage.from('allegati').remove([a.percorso]);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['allegati', venditaId] }),
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  async function apri(a: Allegato) {
    setApertura(a.id);
    // Link temporaneo (2 minuti): l'archivio è privato, nessun link resta valido per sempre.
    const finestra = window.open('', '_blank');
    const { data, error } = await db().storage.from('allegati').createSignedUrl(a.percorso, 120);
    setApertura(null);
    if (error || !data) {
      finestra?.close();
      toast.error('Impossibile aprire il file');
      return;
    }
    if (finestra) finestra.location.href = data.signedUrl;
    else window.location.assign(data.signedUrl);
  }

  function scegli(lista: FileList | null) {
    if (!lista) return;
    const validi: File[] = [];
    for (const f of Array.from(lista)) {
      const problema = problemaFile(f);
      if (problema) toast.error(problema);
      else validi.push(f);
    }
    if (validi.length) carica.mutate(validi);
    if (input.current) input.current.value = '';
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y rounded-lg border text-sm">
        {elenco.data?.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <button type="button" className="flex min-w-0 items-center gap-2 text-left hover:underline" onClick={() => void apri(a)}>
              {apertura === a.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icona tipo={a.tipo} />}
              <span className="truncate font-medium">{a.nome}</span>
            </button>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {dimensioneLeggibile(a.dimensione)}{a.caricato?.nome ? ` · ${a.caricato.nome}` : ''}
              {puoEliminare && (
                <ConfirmDialog
                  trigger={<Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" aria-label={`Elimina ${a.nome}`}><Trash2 className="h-4 w-4" /></Button>}
                  title={`Eliminare “${a.nome}”?`}
                  description="Il file viene cancellato dall’archivio. Resta traccia nel registro modifiche."
                  confirmLabel="Elimina"
                  destructive
                  onConfirm={() => elimina.mutateAsync(a).catch(() => undefined)}
                />
              )}
            </span>
          </li>
        ))}
        {elenco.data?.length === 0 && <li className="px-3 py-3 text-muted-foreground">Nessun allegato.</li>}
      </ul>
      <input ref={input} type="file" multiple accept={TIPI_ACCETTATI} className="hidden" onChange={(e) => scegli(e.target.files)} aria-label="Aggiungi allegati" />
      <Button type="button" variant="outline" size="sm" disabled={carica.isPending} onClick={() => input.current?.click()}>
        {carica.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Paperclip className="mr-2 h-4 w-4" />} Aggiungi allegati
      </Button>
    </div>
  );
}
