import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { db } from '@/nuovo/supabase';

async function chiama(corpo: Record<string, unknown>) {
  const { data, error } = await db().functions.invoke('telegram', { body: corpo });
  if (error) {
    let messaggio = 'Operazione non riuscita';
    const ctx = (error as { context?: Response }).context;
    try {
      const j = await ctx?.json();
      if (j?.errore) messaggio = j.errore;
    } catch {
      /* risposta non JSON */
    }
    throw new Error(messaggio);
  }
  return data as { bot?: string | null; collegato?: boolean };
}

/** Collega il Telegram dell'account di livello 3 collegato, per ricevere le notifiche. */
export function TelegramCard() {
  const [codice] = useState(() => `SC-${String(Math.floor(100000 + Math.random() * 900000))}`);
  const stato = useQuery({ queryKey: ['telegram-stato'], queryFn: () => chiama({ azione: 'stato' }), retry: false });
  const collega = useMutation({
    mutationFn: () => chiama({ azione: 'collega', codice }),
    onSuccess: () => {
      toast.success('Telegram collegato: ti è arrivato un messaggio di conferma');
      void stato.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="space-y-3 p-4 text-sm">
      <h2 className="flex items-center gap-2 font-semibold"><Send className="h-4 w-4" /> Notifiche Telegram (il tuo account)</h2>
      {stato.isLoading && <p className="text-muted-foreground"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" /> Controllo…</p>}
      {stato.isError && <p className="text-destructive">Non riesco a controllare lo stato di Telegram.</p>}
      {stato.data && !stato.data.bot && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          Il bot Telegram non è ancora configurato. Chi gestisce il gestionale deve crearlo con @BotFather e inserire il token nei segreti di Supabase (TELEGRAM_BOT_TOKEN).
        </p>
      )}
      {stato.data?.bot && stato.data.collegato && (
        <p className="flex items-center gap-2 font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Collegato: ricevi le notifiche su Telegram.</p>
      )}
      {stato.data?.bot && (
        <ol className="ml-5 list-decimal space-y-1">
          <li>Sul telefono apri <a className="font-semibold underline" href={`https://t.me/${stato.data.bot}`} target="_blank" rel="noreferrer">@{stato.data.bot}</a> e premi <b>Avvia</b>.</li>
          <li>Manda al bot questo codice: <b className="font-mono text-base">{codice}</b></li>
          <li>Poi premi qui:{' '}
            <Button size="sm" onClick={() => collega.mutate()} disabled={collega.isPending}>
              {collega.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} {stato.data.collegato ? 'Ricollega' : 'Collega Telegram'}
            </Button>
          </li>
        </ol>
      )}
    </Card>
  );
}
