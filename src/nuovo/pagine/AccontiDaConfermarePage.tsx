import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { db } from '@/nuovo/supabase';
import { euro, messaggioErrore } from '@/nuovo/dati';
import { ETICHETTA_METODO, dataBreve } from '@/nuovo/vendite';
import { SedeBadge } from './VenditePage';

interface AccontoRosso {
  id: string;
  vendita_id: string;
  importo: number;
  metodo: string;
  data: string;
  note: string | null;
  registrato: { nome: string } | null;
  vendite: { numero: string; clienti: { nome: string } | null; sedi: { nome: string } | null } | null;
}

export function AccontiDaConfermarePage() {
  const qc = useQueryClient();
  const acconti = useQuery({
    queryKey: ['acconti-rossi'],
    queryFn: async () => {
      const { data, error } = await db()
        .from('acconti')
        .select('id, vendita_id, importo, metodo, data, note, registrato:profili!acconti_registrato_da_fkey(nome), vendite(numero, clienti(nome), sedi(nome))')
        .eq('stato', 'da_incassare')
        .order('registrato_il');
      if (error) throw error;
      return (data ?? []) as unknown as AccontoRosso[];
    },
  });

  const conferma = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db().rpc('conferma_acconto', { acconto: id, incassato: true });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['acconti-rossi'] });
      void qc.invalidateQueries({ queryKey: ['vendite'] });
      toast.success('Acconto confermato (verde)');
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const totale = (acconti.data ?? []).reduce((t, a) => t + Number(a.importo), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Acconti da confermare"
        description="Acconti registrati dai venditori (in rosso). Confermali quando hai materialmente i soldi, l’assegno o l’estratto del POS."
      />
      <Card className="overflow-x-auto">
        <div className="border-b px-4 py-3 text-sm">
          Totale da verificare: <b className="text-red-700">{euro(totale)}</b> · {acconti.data?.length ?? 0} acconti
        </div>
        <ul className="divide-y sm:hidden">
          {acconti.data?.map((a) => (
            <li key={a.id} className="space-y-2 px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{a.vendite?.clienti?.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    <Link to={`/vendite/${a.vendita_id}`} className="font-mono underline">{a.vendite?.numero}</Link> · {dataBreve(a.data)} · {a.registrato?.nome}
                  </p>
                </div>
                <p className="shrink-0 text-lg font-bold text-red-700">{euro(a.importo)}</p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm">
                  {ETICHETTA_METODO[a.metodo] ?? a.metodo}{a.note && <span className="text-muted-foreground"> · {a.note}</span>}
                  {a.vendite?.sedi && <span className="ml-1.5"><SedeBadge nome={a.vendite.sedi.nome} /></span>}
                </p>
                <ConfirmDialog
                  trigger={<Button size="sm"><CheckCircle2 className="mr-1.5 h-4 w-4" /> Incassato</Button>}
                  title={`Confermi di aver ricevuto ${euro(a.importo)}?`}
                  description={`Vendita ${a.vendite?.numero ?? ''} · ${a.vendite?.clienti?.nome ?? ''}. L’acconto diventa verde e resta scritto chi l’ha confermato.`}
                  confirmLabel="Sì, incassato"
                  onConfirm={() => conferma.mutateAsync(a.id).catch(() => undefined)}
                />
              </div>
            </li>
          ))}
          {acconti.data && acconti.data.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nessun acconto da confermare.</li>}
        </ul>
        <table className="hidden w-full text-sm sm:table">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Data</th>
              <th className="px-3 py-2">Vendita</th>
              <th className="px-3 py-2">Cliente</th>
              <th className="px-3 py-2">Sede</th>
              <th className="px-3 py-2">Registrato da</th>
              <th className="px-3 py-2">Come</th>
              <th className="px-3 py-2 text-right">Importo</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {acconti.data?.map((a) => (
              <tr key={a.id} className="border-b">
                <td className="px-3 py-2">{dataBreve(a.data)}</td>
                <td className="px-3 py-2 font-mono"><Link to={`/vendite/${a.vendita_id}`} className="underline-offset-2 hover:underline">{a.vendite?.numero}</Link></td>
                <td className="px-3 py-2">{a.vendite?.clienti?.nome}</td>
                <td className="px-3 py-2">{a.vendite?.sedi && <SedeBadge nome={a.vendite.sedi.nome} />}</td>
                <td className="px-3 py-2">{a.registrato?.nome}</td>
                <td className="px-3 py-2">{ETICHETTA_METODO[a.metodo] ?? a.metodo}{a.note && <span className="text-muted-foreground"> · {a.note}</span>}</td>
                <td className="px-3 py-2 text-right font-semibold text-red-700">{euro(a.importo)}</td>
                <td className="px-3 py-2 text-right">
                  <ConfirmDialog
                    trigger={<Button size="sm"><CheckCircle2 className="mr-1.5 h-4 w-4" /> Incassato</Button>}
                    title={`Confermi di aver ricevuto ${euro(a.importo)}?`}
                    description={`Vendita ${a.vendite?.numero ?? ''} · ${a.vendite?.clienti?.nome ?? ''}. L’acconto diventa verde e resta scritto chi l’ha confermato.`}
                    confirmLabel="Sì, incassato"
                    onConfirm={() => conferma.mutateAsync(a.id).catch(() => undefined)}
                  />
                </td>
              </tr>
            ))}
            {acconti.data && acconti.data.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Nessun acconto da confermare.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
