import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { db } from '@/nuovo/supabase';
import { SELECT_CLASSE } from '@/nuovo/dati';
import { descriviModifica } from '@/nuovo/registro';

interface VoceRegistro {
  id: number;
  tabella: string;
  record_id: string | null;
  azione: 'insert' | 'update' | 'delete';
  utente_nome: string | null;
  quando: string;
  prima: Record<string, unknown> | null;
  dopo: Record<string, unknown> | null;
}

const TABELLE: Record<string, string> = {
  vendite: 'Vendita',
  vendita_righe: 'Articolo di vendita',
  acconti: 'Pagamento',
  clienti: 'Cliente',
  articoli: 'Magazzino',
  impegni: 'Merce impegnata',
  profili: 'Utente',
  vendita_allegati: 'Allegato',
  vendita_note: 'Nota vendita',
};

const AZIONI = { insert: 'Inserito', update: 'Modificato', delete: 'Eliminato' } as const;

function idVendita(v: VoceRegistro): string | null {
  if (v.tabella === 'vendite') return v.record_id;
  const d = (v.dopo ?? v.prima) as { vendita_id?: string } | null;
  return d?.vendita_id ?? null;
}

export function RegistroPage() {
  const [tabella, setTabella] = useState('');
  const [testo, setTesto] = useState('');
  const registro = useQuery({
    queryKey: ['registro', tabella],
    queryFn: async () => {
      let q = db().from('registro_modifiche').select('id, tabella, record_id, azione, utente_nome, quando, prima, dopo').order('id', { ascending: false }).limit(300);
      if (tabella) q = q.eq('tabella', tabella);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as VoceRegistro[];
    },
  });

  const elenco = useMemo(() => {
    const t = testo.trim().toLowerCase();
    return (registro.data ?? [])
      // Le modifiche automatiche di stato (fatte dal sistema, senza utente) si nascondono per non fare rumore.
      .filter((v) => v.utente_nome || v.azione !== 'update')
      .map((v) => ({ v, righe: descriviModifica(v) }))
      .filter(({ v, righe }) => !t || (v.utente_nome ?? '').toLowerCase().includes(t) || righe.join(' ').toLowerCase().includes(t));
  }, [registro.data, testo]);

  return (
    <div className="space-y-5">
      <PageHeader title="Registro modifiche" description="Chi ha inserito, corretto o eliminato cosa, e quando. Non si può modificare né cancellare." />
      <Card className="flex flex-wrap items-center gap-3 p-3">
        <select aria-label="Tipo" className={cn(SELECT_CLASSE, 'w-56')} value={tabella} onChange={(e) => setTabella(e.target.value)}>
          <option value="">Tutto</option>
          {Object.entries(TABELLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <Input placeholder="Cerca persona, importo, articolo…" value={testo} onChange={(e) => setTesto(e.target.value)} aria-label="Cerca nel registro" className="max-w-xs" />
      </Card>
      <Card className="divide-y">
        {elenco.map(({ v, righe }) => {
          const vid = idVendita(v);
          return (
            <div key={v.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
              <span className="w-36 shrink-0 text-muted-foreground">{new Date(v.quando).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}</span>
              <span className="w-32 shrink-0 font-semibold">{v.utente_nome ?? 'Sistema'}</span>
              <span className={cn('w-44 shrink-0', v.azione === 'delete' && 'text-red-700', v.azione === 'update' && 'text-amber-800')}>
                {AZIONI[v.azione]} · {TABELLE[v.tabella] ?? v.tabella}
                {vid && <> · <Link to={`/vendite/${vid}`} className="underline">apri</Link></>}
              </span>
              <span className="min-w-0 flex-1">{righe.length ? righe.join(' · ') : '—'}</span>
            </div>
          );
        })}
        {registro.data && elenco.length === 0 && <p className="px-4 py-6 text-center text-muted-foreground">Nessuna modifica.</p>}
      </Card>
    </div>
  );
}
