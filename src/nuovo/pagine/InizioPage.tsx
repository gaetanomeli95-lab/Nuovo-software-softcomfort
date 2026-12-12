import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { useSessione } from '@/nuovo/auth/Sessione';
import { NOME_LIVELLO, sezioniPerLivello } from '@/nuovo/livelli';

export function InizioPage() {
  const { profilo } = useSessione();
  if (!profilo) return null;
  const sezioni = sezioniPerLivello(profilo.livello);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Ciao ${profilo.nome.split(' ')[0]}`}
        description={`Livello ${profilo.livello} · ${NOME_LIVELLO[profilo.livello]}`}
      />
      {profilo.sedeNome && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-[#7b5920]">
          <MapPin className="h-4 w-4" /> Stai lavorando per la sede: {profilo.sedeNome}
        </p>
      )}
      {sezioni.map((sezione) => (
        <section key={sezione.titolo} className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">{sezione.titolo}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {sezione.voci.filter((v) => v.to !== '/').map((voce) => (
              <Link key={voce.to} to={voce.to} className="group">
                <Card className="h-full p-4 transition-shadow group-hover:shadow-md">
                  <voce.icona className="h-5 w-5 text-primary" />
                  <p className="mt-2 font-semibold">{voce.label}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{voce.descrizione}</p>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
