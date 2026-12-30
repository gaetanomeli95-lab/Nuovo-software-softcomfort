import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookmarkCheck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { db } from '@/nuovo/supabase';
import { SceltaAzienda } from '@/nuovo/SceltaAzienda';
import { SceltaCliente, type ClienteScelto } from '@/nuovo/SceltaCliente';
import { SELECT_CLASSE, messaggioErrore, useSedi, type Articolo, type Ubicazione } from '@/nuovo/dati';

/** Livello 2 e 3: corregge tutti i dati di un articolo già caricato. */
export function ModificaArticolo({ articolo, onChiudi }: { articolo: Articolo; onChiudi: () => void }) {
  const qc = useQueryClient();
  const sedi = useSedi();
  const [f, setF] = useState({
    codice: articolo.codice ?? '',
    descrizione: articolo.descrizione,
    azienda_id: articolo.azienda_id ?? '',
    ubicazione: articolo.ubicazione,
    sede_id: articolo.sede_id ?? '',
    posizione: articolo.posizione ?? '',
    quantita: String(articolo.quantita),
    prezzo: articolo.prezzo_vendita == null ? '' : String(articolo.prezzo_vendita),
  });

  const salva = useMutation({
    mutationFn: async () => {
      const { error } = await db().from('articoli').update({
        codice: f.codice.trim() || null,
        descrizione: f.descrizione.trim(),
        azienda_id: f.azienda_id,
        ubicazione: f.ubicazione,
        sede_id: f.ubicazione === 'expo' ? f.sede_id : null,
        posizione: f.posizione.trim() || null,
        prezzo_vendita: f.prezzo === '' ? null : Number(f.prezzo),
      }).eq('id', articolo.id);
      if (error) throw error;
      // La quantità si corregge come differenza: se nel frattempo una sede ha venduto un pezzo, il conto resta giusto.
      const differenza = Number(f.quantita) - articolo.quantita;
      if (differenza !== 0) {
        const { error: errQta } = await db().rpc('rettifica_giacenza', { articolo: articolo.id, differenza });
        if (errQta) throw errQta;
      }
    },
    onSuccess: () => {
      toast.success('Articolo modificato');
      onChiudi();
    },
    onError: (e) => toast.error(messaggioErrore(e)),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['articoli'] }),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const qta = Number(f.quantita);
    if (!f.descrizione.trim()) return toast.error('Scrivi la descrizione');
    if (!f.azienda_id) return toast.error('Scegli l’azienda');
    if (f.ubicazione === 'expo' && !f.sede_id) return toast.error('Scegli in quale sede è esposto');
    if (f.quantita.trim() === '' || !Number.isInteger(qta) || qta < 0) return toast.error('Scrivi una quantità valida');
    if (f.prezzo !== '' && !(Number(f.prezzo) >= 0)) return toast.error('Scrivi un prezzo valido');
    salva.mutate();
  }

  return (
    <Dialog open onOpenChange={(a) => !a && onChiudi()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Modifica articolo</DialogTitle>
          <DialogDescription>Correggi quello che serve e salva. Le vendite già fatte non cambiano.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid grid-cols-2 gap-3" noValidate>
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="mod-desc">Descrizione</Label>
            <Input id="mod-desc" value={f.descrizione} onChange={(e) => setF({ ...f, descrizione: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mod-codice">Codice</Label>
            <Input id="mod-codice" value={f.codice} onChange={(e) => setF({ ...f, codice: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mod-azienda">Azienda</Label>
            <SceltaAzienda id="mod-azienda" valore={f.azienda_id} onChange={(id) => setF((x) => ({ ...x, azienda_id: id }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mod-dove">Dove si trova</Label>
            <select id="mod-dove" className={SELECT_CLASSE} value={f.ubicazione} onChange={(e) => setF({ ...f, ubicazione: e.target.value as Ubicazione })}>
              <option value="magazzino">Magazzino</option>
              <option value="expo">Expo (esposizione)</option>
            </select>
          </div>
          {f.ubicazione === 'expo' ? (
            <div className="space-y-1.5">
              <Label htmlFor="mod-sede">Sede</Label>
              <select id="mod-sede" className={SELECT_CLASSE} value={f.sede_id} onChange={(e) => setF({ ...f, sede_id: e.target.value })}>
                <option value="">Scegli…</option>
                {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="mod-pos">Posizione</Label>
              <Input id="mod-pos" value={f.posizione} onChange={(e) => setF({ ...f, posizione: e.target.value })} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="mod-qta">Pezzi disponibili</Label>
            <Input id="mod-qta" type="number" min={0} step={1} value={f.quantita} onChange={(e) => setF({ ...f, quantita: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mod-prezzo">Prezzo vendita €</Label>
            <Input id="mod-prezzo" type="number" min={0} step="0.01" value={f.prezzo} onChange={(e) => setF({ ...f, prezzo: e.target.value })} />
          </div>
          <div className="col-span-2 flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onChiudi}>Annulla</Button>
            <Button type="submit" disabled={salva.isPending}>{salva.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salva modifiche</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Livello 2 e 3: mette uno o più pezzi a riferimento di un cliente. */
export function ImpegnaArticolo({ articolo, onChiudi }: { articolo: Articolo; onChiudi: () => void }) {
  const qc = useQueryClient();
  const [cliente, setCliente] = useState<ClienteScelto | null>(null);
  const [quantita, setQuantita] = useState('1');
  const [nota, setNota] = useState('');
  const qta = Number(quantita);
  const valida = Number.isInteger(qta) && qta >= 1 && qta <= articolo.quantita;

  const impegna = useMutation({
    mutationFn: async () => {
      const { error } = await db().rpc('impegna_articolo', { articolo: articolo.id, cliente: cliente!.id, quantita: qta, nota: nota.trim() || null });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`Impegnato per ${cliente?.nome}`);
      onChiudi();
    },
    onError: (e) => toast.error(messaggioErrore(e)),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['articoli'] });
      void qc.invalidateQueries({ queryKey: ['impegni'] });
    },
  });

  return (
    <Dialog open onOpenChange={(a) => !a && onChiudi()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Impegna per un cliente</DialogTitle>
          <DialogDescription>
            <b>{articolo.descrizione}</b> · {articolo.quantita} disponibili. I pezzi impegnati non si possono vendere ad altri finché non togli l’impegno.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Cliente</p>
            <SceltaCliente cliente={cliente} onScelto={setCliente} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="imp-qta">Pezzi (max {articolo.quantita})</Label>
              <Input id="imp-qta" type="number" min={1} max={articolo.quantita} value={quantita} onChange={(e) => setQuantita(e.target.value)} />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="imp-nota">Nota (facoltativa)</Label>
              <Input id="imp-nota" placeholder="es. passa sabato a confermare" value={nota} onChange={(e) => setNota(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onChiudi}>Annulla</Button>
            <Button type="button" disabled={!cliente || !valida || impegna.isPending} onClick={() => impegna.mutate()}>
              {impegna.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <BookmarkCheck className="mr-1.5 h-4 w-4" />} Impegna
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
