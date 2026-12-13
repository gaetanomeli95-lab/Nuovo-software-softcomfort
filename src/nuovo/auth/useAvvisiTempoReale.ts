import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { db } from '@/nuovo/supabase';

/**
 * Livello 2 e 3: appena una sede salva una vendita arriva un avviso a schermo
 * e le liste di logistica e vendite si aggiornano da sole.
 * Le regole del database decidono chi riceve cosa (le notifiche sono riservate ai livelli 2+).
 */
export function useAvvisiTempoReale(attivo: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!attivo) return;
    const canale = db()
      .channel('avvisi-gestionale')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifiche' }, (evento) => {
        const testo = (evento.new as { testo?: string }).testo;
        if (testo) toast.info(testo, { duration: 10_000 });
        void qc.invalidateQueries({ queryKey: ['logistica'] });
        void qc.invalidateQueries({ queryKey: ['vendite'] });
        void qc.invalidateQueries({ queryKey: ['acconti-rossi'] });
      })
      .subscribe();
    return () => {
      void db().removeChannel(canale);
    };
  }, [attivo, qc]);
}
