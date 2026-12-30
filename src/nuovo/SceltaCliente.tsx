import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { db } from '@/nuovo/supabase';
import { cercaClientiSimili } from '@/nuovo/clienti';
import { messaggioErrore } from '@/nuovo/dati';

export interface ClienteScelto {
  id: string;
  nome: string;
  telefono: string | null;
  indirizzo: string | null;
  citta: string | null;
  piano: string | null;
  ascensore: boolean | null;
}

/** Cerca un cliente in rubrica o lo crea al volo (con avviso se ne esiste già uno simile). */
export function SceltaCliente({ cliente, onScelto }: { cliente: ClienteScelto | null; onScelto: (c: ClienteScelto | null) => void }) {
  const [testo, setTesto] = useState('');
  const [creazione, setCreazione] = useState(false);
  const [nuovo, setNuovo] = useState({ nome: '', telefono: '', indirizzo: '', citta: '' });
  const [simili, setSimili] = useState<ClienteScelto[] | null>(null);
  const qc = useQueryClient();

  const ricerca = useQuery({
    queryKey: ['clienti-ricerca', testo.trim()],
    enabled: testo.trim().length >= 2 && !cliente,
    queryFn: async () => {
      const t = testo.trim().replace(/[%,()]/g, ' ');
      const { data, error } = await db()
        .from('clienti')
        .select('id, nome, telefono, indirizzo, citta, piano, ascensore')
        .or(`nome.ilike.%${t}%,telefono.ilike.%${t}%`)
        .order('nome')
        .limit(8);
      if (error) throw error;
      return data as ClienteScelto[];
    },
  });

  const crea = useMutation({
    mutationFn: async () => {
      const { data, error } = await db()
        .from('clienti')
        .insert({
          nome: nuovo.nome.trim(),
          telefono: nuovo.telefono.trim() || null,
          indirizzo: nuovo.indirizzo.trim() || null,
          citta: nuovo.citta.trim() || null,
        })
        .select('id, nome, telefono, indirizzo, citta, piano, ascensore')
        .single();
      if (error) throw error;
      return data as ClienteScelto;
    },
    onSuccess: (c) => {
      onScelto(c);
      setCreazione(false);
      void qc.invalidateQueries({ queryKey: ['clienti-ricerca'] });
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  if (cliente) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/40 p-3">
        <div>
          <p className="font-semibold">{cliente.nome}</p>
          <p className="text-sm text-muted-foreground">
            {[cliente.telefono, cliente.indirizzo, cliente.citta].filter(Boolean).join(' · ') || 'Nessun recapito'}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => onScelto(null)}>Cambia</Button>
      </div>
    );
  }

  if (creazione) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cl-nome">Nome e cognome</Label>
          <Input id="cl-nome" value={nuovo.nome} onChange={(e) => { setNuovo({ ...nuovo, nome: e.target.value }); setSimili(null); }} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cl-tel">Telefono</Label>
          <Input id="cl-tel" inputMode="tel" value={nuovo.telefono} onChange={(e) => { setNuovo({ ...nuovo, telefono: e.target.value }); setSimili(null); }} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cl-citta">Città</Label>
          <Input id="cl-citta" value={nuovo.citta} onChange={(e) => setNuovo({ ...nuovo, citta: e.target.value })} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cl-ind">Indirizzo</Label>
          <Input id="cl-ind" value={nuovo.indirizzo} onChange={(e) => setNuovo({ ...nuovo, indirizzo: e.target.value })} />
        </div>
        <div className="flex gap-2 sm:col-span-2">
          {simili && simili.length > 0 && (
            <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2">
              <p className="font-semibold">Esiste già un cliente simile. È la stessa persona?</p>
              {simili.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-2">
                  <b>{c.nome}</b> <span>{[c.telefono, c.citta].filter(Boolean).join(' · ')}</span>
                  <Button size="sm" variant="outline" onClick={() => { onScelto(c); setCreazione(false); }}>Sì, usa questo</Button>
                </div>
              ))}
              <Button size="sm" variant="ghost" onClick={() => crea.mutate()}>No, è un cliente diverso: crealo comunque</Button>
            </div>
          )}
          <Button
            onClick={async () => {
              if (!nuovo.nome.trim()) return toast.error('Scrivi il nome del cliente');
              if (simili === null) {
                const trovati = await cercaClientiSimili(nuovo.nome, nuovo.telefono).catch(() => []);
                if (trovati.length) return setSimili(trovati as ClienteScelto[]);
              }
              crea.mutate();
            }}
            disabled={crea.isPending}
          >
            {crea.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salva cliente
          </Button>
          <Button variant="ghost" onClick={() => setCreazione(false)}>Annulla</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Input
        placeholder="Cerca per nome o telefono…"
        value={testo}
        onChange={(e) => setTesto(e.target.value)}
        aria-label="Cerca cliente"
      />
      {ricerca.data && ricerca.data.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {ricerca.data.map((c) => (
            <li key={c.id}>
              <button type="button" className="w-full px-3 py-2 text-left hover:bg-muted" onClick={() => onScelto(c)}>
                <span className="font-medium">{c.nome}</span>
                <span className="ml-2 text-sm text-muted-foreground">{[c.telefono, c.citta].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {ricerca.data && ricerca.data.length === 0 && <p className="text-sm text-muted-foreground">Nessun cliente trovato.</p>}
      <Button
        variant="outline"
        onClick={() => {
          setNuovo({ ...nuovo, nome: testo.trim() && !/^\+?[\d\s]+$/.test(testo) ? testo.trim() : '', telefono: /^\+?[\d\s]+$/.test(testo) ? testo.trim() : '' });
          setCreazione(true);
        }}
      >
        <UserPlus className="mr-2 h-4 w-4" /> Nuovo cliente
      </Button>
    </div>
  );
}
