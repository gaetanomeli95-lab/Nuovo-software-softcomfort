import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { db } from '@/nuovo/supabase';
import { SELECT_CLASSE, messaggioErrore, useAziende, type Azienda } from '@/nuovo/dati';

/** Menu delle aziende con "+ Nuova azienda…" che la crea al volo e la seleziona. */
export function SceltaAzienda({ id, valore, onChange, disabled }: { id: string; valore: string; onChange: (id: string) => void; disabled?: boolean }) {
  const qc = useQueryClient();
  const aziende = useAziende();
  const [nuova, setNuova] = useState<string | null>(aziende.data && aziende.data.length === 0 ? '' : null);

  const crea = useMutation({
    mutationFn: async (nome: string) => {
      const { data, error } = await db().from('aziende').insert({ nome: nome.trim() }).select('id').single();
      if (error) throw error;
      return { id: data.id as string, nome: nome.trim() };
    },
    onSuccess: ({ id: nuovoId, nome }) => {
      qc.setQueryData<Azienda[]>(['aziende'], (vecchie) =>
        [...(vecchie ?? []), { id: nuovoId, nome, telefono: null, email: null, referente: null, note: null, attivo: true }]
          .sort((a, b) => a.nome.localeCompare(b.nome, 'it')),
      );
      void qc.invalidateQueries({ queryKey: ['aziende'] });
      onChange(nuovoId);
      setNuova(null);
      toast.success(`Azienda “${nome}” aggiunta`);
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  if (nuova !== null) {
    return (
      <div className="flex gap-1">
        <Input id={id} autoFocus placeholder="Nome nuova azienda" aria-label="Nome nuova azienda" value={nuova} onChange={(e) => setNuova(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (nuova.trim()) crea.mutate(nuova); } }} />
        <Button type="button" size="icon" aria-label="Salva azienda" disabled={crea.isPending || !nuova.trim()} onClick={() => crea.mutate(nuova)}><Plus className="h-4 w-4" /></Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Annulla nuova azienda" onClick={() => setNuova(null)}><X className="h-4 w-4" /></Button>
      </div>
    );
  }
  return (
    <select id={id} className={SELECT_CLASSE} value={valore} disabled={disabled}
      onChange={(e) => (e.target.value === '__nuova' ? setNuova('') : onChange(e.target.value))}>
      <option value="">Scegli…</option>
      {aziende.data?.filter((a) => a.attivo || a.id === valore).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
      <option value="__nuova">+ Nuova azienda…</option>
    </select>
  );
}
