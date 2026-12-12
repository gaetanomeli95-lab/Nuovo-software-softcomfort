import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Building2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/common/PageHeader';
import { db } from '@/nuovo/supabase';
import { messaggioErrore, useAziende, type Azienda } from '@/nuovo/dati';

type Modifica = Partial<Pick<Azienda, 'nome' | 'telefono' | 'email' | 'referente' | 'attivo'>>;

export function AziendePage() {
  const qc = useQueryClient();
  const aziende = useAziende();
  const [filtro, setFiltro] = useState('');
  const [nuova, setNuova] = useState({ nome: '', telefono: '', referente: '', email: '' });

  const crea = useMutation({
    mutationFn: async () => {
      const { error } = await db().from('aziende').insert({
        nome: nuova.nome.trim(),
        telefono: nuova.telefono.trim() || null,
        referente: nuova.referente.trim() || null,
        email: nuova.email.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNuova({ nome: '', telefono: '', referente: '', email: '' });
      void qc.invalidateQueries({ queryKey: ['aziende'] });
      toast.success('Azienda aggiunta');
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const aggiorna = useMutation({
    mutationFn: async ({ id, campi }: { id: string; campi: Modifica }) => {
      const { error } = await db().from('aziende').update(campi).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['aziende'] }),
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  function onCrea(e: FormEvent) {
    e.preventDefault();
    if (!nuova.nome.trim()) return toast.error('Scrivi il nome dell’azienda');
    crea.mutate();
  }

  function salvaSeCambiato(a: Azienda, campo: 'nome' | 'telefono' | 'email' | 'referente', valore: string) {
    const v = valore.trim();
    if ((a[campo] ?? '') === v) return;
    if (campo === 'nome' && !v) return toast.error('Il nome non può essere vuoto');
    aggiorna.mutate({ id: a.id, campi: { [campo]: v || null } });
  }

  const elenco = (aziende.data ?? []).filter((a) => a.nome.toLowerCase().includes(filtro.trim().toLowerCase()));

  return (
    <div className="space-y-5">
      <PageHeader title="Aziende" description="I cataloghi con cui lavorate. Ogni articolo venduto indica la sua azienda." />

      <Card className="p-4">
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><Building2 className="h-4 w-4" /> Nuova azienda</h2>
        <form onSubmit={onCrea} className="grid gap-3 sm:grid-cols-5" noValidate>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="az-nome">Nome</Label>
            <Input id="az-nome" value={nuova.nome} onChange={(e) => setNuova({ ...nuova, nome: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="az-tel">Telefono</Label>
            <Input id="az-tel" value={nuova.telefono} onChange={(e) => setNuova({ ...nuova, telefono: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="az-ref">Referente</Label>
            <Input id="az-ref" value={nuova.referente} onChange={(e) => setNuova({ ...nuova, referente: e.target.value })} />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={crea.isPending}><Plus className="mr-1 h-4 w-4" /> Aggiungi</Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-x-auto">
        <div className="border-b p-3">
          <Input placeholder="Cerca azienda…" value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Cerca azienda" className="max-w-xs" />
        </div>
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Nome</th>
              <th className="px-3 py-2">Telefono</th>
              <th className="px-3 py-2">Referente</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Attiva</th>
            </tr>
          </thead>
          <tbody>
            {elenco.map((a) => (
              <tr key={a.id} className={a.attivo ? 'border-b' : 'border-b opacity-60'}>
                {(['nome', 'telefono', 'referente', 'email'] as const).map((campo) => (
                  <td key={campo} className="px-2 py-1.5">
                    <Input
                      aria-label={`${campo} di ${a.nome}`}
                      defaultValue={a[campo] ?? ''}
                      onBlur={(e) => salvaSeCambiato(a, campo, e.target.value)}
                      className="h-8 border-transparent bg-transparent hover:border-input focus:bg-background"
                    />
                  </td>
                ))}
                <td className="px-3 py-1.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    aria-label={`${a.nome} attiva`}
                    checked={a.attivo}
                    onChange={(e) => aggiorna.mutate({ id: a.id, campi: { attivo: e.target.checked } })}
                  />
                </td>
              </tr>
            ))}
            {aziende.data && elenco.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">Nessuna azienda.</td></tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
