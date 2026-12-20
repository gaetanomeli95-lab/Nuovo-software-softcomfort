/**
 * Correzioni riservate al livello 3 (Ester). Il database le permette solo al
 * livello 3 e le scrive nel registro modifiche (chi, quando, da quanto a quanto).
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { db } from '@/nuovo/supabase';
import { SELECT_CLASSE, euro, messaggioErrore, useArticoli, useAziende, useSedi } from '@/nuovo/dati';
import { ETICHETTA_METODO, type Acconto, type RigaVendita, type VenditaRiepilogo } from '@/nuovo/vendite';

const numeroDa = (v: string) => Number(String(v).replace(',', '.'));

function useRicarica(venditaId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['vendita', venditaId] });
    void qc.invalidateQueries({ queryKey: ['vendite'] });
    void qc.invalidateQueries({ queryKey: ['articoli-vendite'] });
    void qc.invalidateQueries({ queryKey: ['articoli'] });
    void qc.invalidateQueries({ queryKey: ['logistica'] });
    void qc.invalidateQueries({ queryKey: ['acconti-rossi'] });
    void qc.invalidateQueries({ queryKey: ['pagamenti'] });
  };
}

function Finestra({
  trigger,
  titolo,
  descrizione,
  children,
  onSalva,
  inCorso,
  aperta,
  setAperta,
}: {
  trigger: ReactNode;
  titolo: string;
  descrizione: string;
  children: ReactNode;
  onSalva: () => void;
  inCorso: boolean;
  aperta: boolean;
  setAperta: (v: boolean) => void;
}) {
  return (
    <Dialog open={aperta} onOpenChange={setAperta}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{titolo}</DialogTitle>
          <DialogDescription>{descrizione}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">{children}</div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setAperta(false)}>Annulla</Button>
          <Button onClick={onSalva} disabled={inCorso}>Salva correzione</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Campo({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Acconti / saldi
// ---------------------------------------------------------------------------
export function CorreggiAcconto({ acconto, venditaId }: { acconto: Acconto; venditaId: string }) {
  const ricarica = useRicarica(venditaId);
  const [aperta, setAperta] = useState(false);
  const [f, setF] = useState({ importo: String(acconto.importo), metodo: acconto.metodo, data: acconto.data, note: acconto.note ?? '' });

  const salva = useMutation({
    mutationFn: async () => {
      const importo = numeroDa(f.importo);
      if (!(importo > 0)) throw new Error('Importo non valido');
      const { error } = await db().from('acconti').update({ importo, metodo: f.metodo, data: f.data, note: f.note.trim() || null }).eq('id', acconto.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setAperta(false);
      ricarica();
      toast.success('Pagamento corretto');
    },
    onError: (e) => toast.error(e instanceof Error && e.message === 'Importo non valido' ? e.message : messaggioErrore(e)),
  });

  const elimina = useMutation({
    mutationFn: async () => {
      const { error } = await db().from('acconti').delete().eq('id', acconto.id);
      if (error) throw error;
    },
    onSuccess: () => {
      ricarica();
      toast.success('Pagamento eliminato');
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  return (
    <div className="flex gap-1">
      <Finestra
        aperta={aperta}
        setAperta={(v) => {
          if (v) setF({ importo: String(acconto.importo), metodo: acconto.metodo, data: acconto.data, note: acconto.note ?? '' });
          setAperta(v);
        }}
        trigger={<Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Correggi pagamento"><Pencil className="h-4 w-4" /></Button>}
        titolo="Correggi pagamento"
        descrizione={`Attuale: ${euro(acconto.importo)} · ${ETICHETTA_METODO[acconto.metodo] ?? acconto.metodo}. La correzione resta nel registro modifiche.`}
        onSalva={() => salva.mutate()}
        inCorso={salva.isPending}
      >
        <div className="grid grid-cols-2 gap-3">
          <Campo id="ca-importo" label="Importo €"><Input id="ca-importo" type="number" min={0} step="0.01" value={f.importo} onChange={(e) => setF({ ...f, importo: e.target.value })} /></Campo>
          <Campo id="ca-metodo" label="Modalità">
            <select id="ca-metodo" className={SELECT_CLASSE} value={f.metodo} onChange={(e) => setF({ ...f, metodo: e.target.value })}>
              {Object.entries(ETICHETTA_METODO).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Campo>
          <Campo id="ca-data" label="Data"><Input id="ca-data" type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
          <Campo id="ca-note" label="Note"><Input id="ca-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Campo>
        </div>
      </Finestra>
      <ConfirmDialog
        trigger={<Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label="Elimina pagamento"><Trash2 className="h-4 w-4" /></Button>}
        title={`Eliminare il pagamento di ${euro(acconto.importo)}?`}
        description="Usalo solo per un pagamento inserito per errore. Resta traccia nel registro modifiche."
        confirmLabel="Elimina"
        destructive
        onConfirm={() => elimina.mutateAsync().catch(() => undefined)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Articoli della vendita
// ---------------------------------------------------------------------------
export function CorreggiRiga({ riga, venditaId }: { riga: RigaVendita; venditaId: string }) {
  const ricarica = useRicarica(venditaId);
  const aziende = useAziende();
  const [aperta, setAperta] = useState(false);
  const iniziale = () => ({
    descrizione: riga.descrizione,
    codice: riga.codice ?? '',
    azienda_id: riga.azienda_id ?? '',
    quantita: String(riga.quantita),
    prezzo: String(riga.prezzo_unitario),
  });
  const [f, setF] = useState(iniziale);

  const salva = useMutation({
    mutationFn: async () => {
      const quantita = Math.floor(numeroDa(f.quantita));
      const prezzo = numeroDa(f.prezzo);
      if (!f.descrizione.trim() || !f.azienda_id || !(quantita > 0) || !(prezzo >= 0)) throw new Error('Controlla descrizione, azienda, quantità e prezzo');
      const { error } = await db().from('vendita_righe').update({
        descrizione: f.descrizione.trim(),
        codice: f.codice.trim() || null,
        azienda_id: f.azienda_id,
        quantita,
        prezzo_unitario: prezzo,
      }).eq('id', riga.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setAperta(false);
      ricarica();
      toast.success('Articolo corretto');
    },
    onError: (e) => toast.error(e instanceof Error && e.message.startsWith('Controlla') ? e.message : messaggioErrore(e)),
  });

  const elimina = useMutation({
    mutationFn: async () => {
      const { error } = await db().from('vendita_righe').delete().eq('id', riga.id);
      if (error) throw error;
    },
    onSuccess: () => {
      ricarica();
      toast.success('Articolo tolto dalla vendita');
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const daMagazzino = riga.origine !== 'da_ordinare';

  return (
    <div className="flex gap-1">
      <Finestra
        aperta={aperta}
        setAperta={(v) => {
          if (v) setF(iniziale());
          setAperta(v);
        }}
        trigger={<Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Correggi ${riga.descrizione}`}><Pencil className="h-4 w-4" /></Button>}
        titolo="Correggi articolo"
        descrizione={daMagazzino
          ? 'Se cambi la quantità, la giacenza di magazzino/expo si aggiorna da sola.'
          : 'La correzione resta nel registro modifiche.'}
        onSalva={() => salva.mutate()}
        inCorso={salva.isPending}
      >
        <Campo id="cr-desc" label="Descrizione"><Input id="cr-desc" value={f.descrizione} readOnly={daMagazzino} onChange={(e) => setF({ ...f, descrizione: e.target.value })} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo id="cr-azienda" label="Azienda">
            <select id="cr-azienda" className={SELECT_CLASSE} value={f.azienda_id} onChange={(e) => setF({ ...f, azienda_id: e.target.value })}>
              <option value="">Scegli…</option>
              {aziende.data?.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </Campo>
          <Campo id="cr-codice" label="Codice"><Input id="cr-codice" value={f.codice} onChange={(e) => setF({ ...f, codice: e.target.value })} /></Campo>
          <Campo id="cr-qta" label="Quantità"><Input id="cr-qta" type="number" min={1} value={f.quantita} onChange={(e) => setF({ ...f, quantita: e.target.value })} /></Campo>
          <Campo id="cr-prezzo" label="Prezzo cad. €"><Input id="cr-prezzo" type="number" min={0} step="0.01" value={f.prezzo} onChange={(e) => setF({ ...f, prezzo: e.target.value })} /></Campo>
        </div>
      </Finestra>
      <ConfirmDialog
        trigger={<Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label={`Togli ${riga.descrizione}`}><Trash2 className="h-4 w-4" /></Button>}
        title={`Togliere “${riga.descrizione}” dalla vendita?`}
        description={daMagazzino && !riga.consegnato ? 'Il pezzo torna disponibile in magazzino/expo.' : 'Resta traccia nel registro modifiche.'}
        confirmLabel="Togli"
        destructive
        onConfirm={() => elimina.mutateAsync().catch(() => undefined)}
      />
    </div>
  );
}

export function AggiungiRiga({ venditaId, prossimaPosizione }: { venditaId: string; prossimaPosizione: number }) {
  const ricarica = useRicarica(venditaId);
  const aziende = useAziende();
  const articoli = useArticoli();
  const [aperta, setAperta] = useState(false);
  const vuoto = { origine: 'da_ordinare' as 'da_ordinare' | 'magazzino' | 'expo', articolo_id: '', descrizione: '', codice: '', azienda_id: '', quantita: '1', prezzo: '' };
  const [f, setF] = useState(vuoto);
  const disponibili = (articoli.data ?? []).filter((a) => f.origine !== 'da_ordinare' && a.ubicazione === f.origine && a.quantita > 0);
  const scelto = disponibili.find((a) => a.id === f.articolo_id);

  const salva = useMutation({
    mutationFn: async () => {
      const quantita = Math.floor(numeroDa(f.quantita));
      const prezzo = f.prezzo === '' && scelto ? Number(scelto.prezzo_vendita ?? 0) : numeroDa(f.prezzo);
      const azienda = scelto?.azienda_id ?? f.azienda_id;
      const descrizione = scelto ? scelto.descrizione : f.descrizione.trim();
      if (!descrizione || !azienda || !(quantita > 0) || !(prezzo >= 0)) throw new Error('Controlla articolo, azienda, quantità e prezzo');
      const { error } = await db().from('vendita_righe').insert({
        vendita_id: venditaId,
        posizione: prossimaPosizione,
        origine: f.origine,
        articolo_id: scelto?.id ?? null,
        codice: scelto?.codice ?? (f.codice.trim() || null),
        descrizione,
        azienda_id: azienda,
        quantita,
        prezzo_unitario: prezzo,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setAperta(false);
      setF(vuoto);
      ricarica();
      toast.success('Articolo aggiunto');
    },
    onError: (e) => toast.error(e instanceof Error && e.message.startsWith('Controlla') ? e.message : messaggioErrore(e)),
  });

  return (
    <Finestra
      aperta={aperta}
      setAperta={setAperta}
      trigger={<Button size="sm" variant="outline"><Plus className="mr-1.5 h-4 w-4" /> Aggiungi articolo</Button>}
      titolo="Aggiungi articolo alla vendita"
      descrizione="La merce di magazzino/expo viene scalata subito. L’aggiunta resta nel registro modifiche."
      onSalva={() => salva.mutate()}
      inCorso={salva.isPending}
    >
      <Campo id="ag-origine" label="Tipo">
        <select id="ag-origine" className={SELECT_CLASSE} value={f.origine} onChange={(e) => setF({ ...vuoto, origine: e.target.value as typeof f.origine })}>
          <option value="da_ordinare">Da ordinare</option>
          <option value="magazzino">Dal magazzino</option>
          <option value="expo">Expo</option>
        </select>
      </Campo>
      {f.origine === 'da_ordinare' ? (
        <>
          <Campo id="ag-desc" label="Descrizione"><Input id="ag-desc" value={f.descrizione} onChange={(e) => setF({ ...f, descrizione: e.target.value })} /></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo id="ag-azienda" label="Azienda">
              <select id="ag-azienda" className={SELECT_CLASSE} value={f.azienda_id} onChange={(e) => setF({ ...f, azienda_id: e.target.value })}>
                <option value="">Scegli…</option>
                {aziende.data?.filter((a) => a.attivo).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
              </select>
            </Campo>
            <Campo id="ag-codice" label="Codice"><Input id="ag-codice" value={f.codice} onChange={(e) => setF({ ...f, codice: e.target.value })} /></Campo>
          </div>
        </>
      ) : (
        <Campo id="ag-articolo" label="Articolo">
          <select id="ag-articolo" className={SELECT_CLASSE} value={f.articolo_id} onChange={(e) => setF({ ...f, articolo_id: e.target.value })}>
            <option value="">{disponibili.length ? 'Scegli…' : 'Nessun articolo disponibile'}</option>
            {disponibili.map((a) => <option key={a.id} value={a.id}>{a.descrizione} ({a.quantita} disp.)</option>)}
          </select>
        </Campo>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Campo id="ag-qta" label="Quantità"><Input id="ag-qta" type="number" min={1} value={f.quantita} onChange={(e) => setF({ ...f, quantita: e.target.value })} /></Campo>
        <Campo id="ag-prezzo" label="Prezzo cad. €">
          <Input id="ag-prezzo" type="number" min={0} step="0.01" placeholder={scelto?.prezzo_vendita != null ? String(scelto.prezzo_vendita) : ''} value={f.prezzo} onChange={(e) => setF({ ...f, prezzo: e.target.value })} />
        </Campo>
      </div>
    </Finestra>
  );
}

// ---------------------------------------------------------------------------
// Dati della vendita
// ---------------------------------------------------------------------------
export function CorreggiVendita({ vendita }: { vendita: VenditaRiepilogo }) {
  const ricarica = useRicarica(vendita.id);
  const sedi = useSedi();
  const [aperta, setAperta] = useState(false);
  const iniziale = () => ({
    data: vendita.data,
    sede_id: vendita.sede_id,
    indirizzo_consegna: vendita.indirizzo_consegna ?? '',
    citta_consegna: vendita.citta_consegna ?? '',
    piano: vendita.piano ?? '',
    ascensore: vendita.ascensore === null ? '' : vendita.ascensore ? 'si' : 'no',
    autoscala: vendita.autoscala == null ? '' : vendita.autoscala ? 'si' : 'no',
    note: vendita.note ?? '',
    trasporto: String(vendita.trasporto ?? 0),
    sconto: String(vendita.sconto ?? 0),
  });
  const [f, setF] = useState(iniziale);

  const salva = useMutation({
    mutationFn: async () => {
      const trasporto = numeroDa(f.trasporto || '0');
      const sconto = numeroDa(f.sconto || '0');
      if (!(trasporto >= 0) || !(sconto >= 0)) throw new Error('Controlla trasporto e sconto');
      const { error } = await db().from('vendite').update({
        data: f.data,
        sede_id: f.sede_id,
        indirizzo_consegna: f.indirizzo_consegna.trim() || null,
        citta_consegna: f.citta_consegna.trim() || null,
        piano: f.piano.trim() || null,
        ascensore: f.ascensore === '' ? null : f.ascensore === 'si',
        autoscala: f.autoscala === '' ? null : f.autoscala === 'si',
        note: f.note.trim() || null,
        trasporto,
        sconto,
      }).eq('id', vendita.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setAperta(false);
      ricarica();
      toast.success('Vendita corretta');
    },
    onError: (e) => toast.error(e instanceof Error && e.message.startsWith('Controlla') ? e.message : messaggioErrore(e)),
  });

  return (
    <Finestra
      aperta={aperta}
      setAperta={(v) => {
        if (v) setF(iniziale());
        setAperta(v);
      }}
      trigger={<Button variant="outline" size="sm"><Pencil className="mr-1.5 h-4 w-4" /> Correggi dati vendita</Button>}
      titolo={`Correggi vendita ${vendita.numero}`}
      descrizione="Data, sede, consegna, trasporto e sconto. La correzione resta nel registro modifiche."
      onSalva={() => salva.mutate()}
      inCorso={salva.isPending}
    >
      <div className="grid grid-cols-2 gap-3">
        <Campo id="cv-data" label="Data"><Input id="cv-data" type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
        <Campo id="cv-sede" label="Sede">
          <select id="cv-sede" className={SELECT_CLASSE} value={f.sede_id} onChange={(e) => setF({ ...f, sede_id: e.target.value })}>
            {sedi.data?.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </Campo>
      </div>
      <Campo id="cv-ind" label="Indirizzo di consegna"><Input id="cv-ind" value={f.indirizzo_consegna} onChange={(e) => setF({ ...f, indirizzo_consegna: e.target.value })} /></Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo id="cv-citta" label="Città"><Input id="cv-citta" value={f.citta_consegna} onChange={(e) => setF({ ...f, citta_consegna: e.target.value })} /></Campo>
        <Campo id="cv-piano" label="Piano"><Input id="cv-piano" value={f.piano} onChange={(e) => setF({ ...f, piano: e.target.value })} /></Campo>
        {(['ascensore', 'autoscala'] as const).map((campo) => (
          <Campo key={campo} id={`cv-${campo}`} label={campo === 'ascensore' ? 'Ascensore' : 'Autoscala'}>
            <select id={`cv-${campo}`} className={SELECT_CLASSE} value={f[campo]} onChange={(e) => setF({ ...f, [campo]: e.target.value })}>
              <option value="">—</option><option value="si">Sì</option><option value="no">No</option>
            </select>
          </Campo>
        ))}
        <Campo id="cv-trasp" label="Trasporto €"><Input id="cv-trasp" type="number" min={0} step="0.01" value={f.trasporto} onChange={(e) => setF({ ...f, trasporto: e.target.value })} /></Campo>
        <Campo id="cv-sconto" label="Sconto €"><Input id="cv-sconto" type="number" min={0} step="0.01" value={f.sconto} onChange={(e) => setF({ ...f, sconto: e.target.value })} /></Campo>
      </div>
      <Campo id="cv-note" label="Note"><Textarea id="cv-note" rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Campo>
    </Finestra>
  );
}
