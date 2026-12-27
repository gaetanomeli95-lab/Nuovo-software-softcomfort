import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DownloadCloud, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { db } from '@/nuovo/supabase';
import { preparaCopiaRiserva } from '@/nuovo/copiaRiserva';

/** Livello 3: scarica tutto (dati + allegati) in un file ZIP da tenere su un PC o una chiavetta. */
export function CopiaRiservaCard() {
  const qc = useQueryClient();
  const [avanzamento, setAvanzamento] = useState<string | null>(null);
  const ultima = useQuery({
    queryKey: ['ultima-copia-riserva'],
    queryFn: async () => {
      const { data, error } = await db().rpc('ultima_copia_riserva');
      if (error) throw error;
      return (data as string | null) ?? null;
    },
  });

  const notturna = useQuery({
    queryKey: ['ultima-copia-notturna'],
    queryFn: async () => {
      const { data, error } = await db().rpc('ultima_copia_notturna');
      if (error) throw error;
      return data ? new Date(data as string).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : null;
    },
  });

  async function scarica() {
    setAvanzamento('Preparazione…');
    try {
      const { file, nome, allegatiMancanti } = await preparaCopiaRiserva(setAvanzamento);
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      await db().rpc('registra_copia_riserva');
      void qc.invalidateQueries({ queryKey: ['ultima-copia-riserva'] });
      if (allegatiMancanti) toast.warning(`Copia scaricata, ma ${allegatiMancanti} allegati non si sono potuti includere.`);
      else toast.success('Copia di riserva scaricata');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Copia non riuscita');
    } finally {
      setAvanzamento(null);
    }
  }

  return (
    <Card className="space-y-3 p-4 text-sm">
      <h2 className="flex items-center gap-2 font-semibold"><DownloadCloud className="h-4 w-4" /> Copia di riserva</h2>
      <p className="text-muted-foreground">
        Scarica in un file tutti i dati (clienti, vendite, acconti, magazzino, registro) e tutti gli allegati. Salvalo su un
        PC o una chiavetta che restano in negozio: se un giorno succedesse qualcosa al server, i dati sono lì.
        Ogni lunedì arriva un promemoria su Telegram.
      </p>
      <p>Copia automatica di stanotte (sul server, ultime 7 notti): <b>{notturna.data ?? (notturna.isLoading ? '…' : 'non ancora fatta')}</b></p>
      <p>Ultima copia scaricata: <b>{ultima.data ?? (ultima.isLoading ? '…' : 'mai fatta')}</b></p>
      <Button onClick={() => void scarica()} disabled={avanzamento !== null}>
        {avanzamento ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <DownloadCloud className="mr-1.5 h-4 w-4" />}
        {avanzamento ?? 'Scarica copia di riserva'}
      </Button>
      <p className="text-xs text-muted-foreground">Il file contiene dati dei clienti: non mandarlo via email o chat.</p>
    </Card>
  );
}
