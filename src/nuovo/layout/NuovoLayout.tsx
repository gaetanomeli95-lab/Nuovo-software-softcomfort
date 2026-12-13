import { NavLink, Outlet } from 'react-router-dom';
import { LogOut, MapPin, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SoftComfortBrand } from '@/components/common/SoftComfortBrand';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useSessione } from '@/nuovo/auth/Sessione';
import { useUscitaAutomatica } from '@/nuovo/auth/useUscitaAutomatica';
import { useAvvisiTempoReale } from '@/nuovo/auth/useAvvisiTempoReale';
import { NOME_LIVELLO, sezioniPerLivello } from '@/nuovo/livelli';

const MINUTI_INATTIVITA = 30;

export function NuovoLayout() {
  const { profilo, esci } = useSessione();
  const online = useOnlineStatus();
  useUscitaAutomatica(MINUTI_INATTIVITA, () => void esci(), Boolean(profilo));
  useAvvisiTempoReale(Boolean(profilo && profilo.livello >= 2));

  if (!profilo) return null;
  const sezioni = sezioniPerLivello(profilo.livello);
  const voci = sezioni.flatMap((s) => s.voci);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      <aside className="softcomfort-shell hidden h-full w-64 shrink-0 flex-col border-r border-black/20 text-[#f8f4ee] lg:flex">
        <div className="px-4 pb-3 pt-4">
          <SoftComfortBrand className="text-[#f8f4ee]" imageClassName="h-11 w-11 rounded-[14px]" />
          <div className="brand-divider mt-4 h-px w-full opacity-80" />
        </div>
        <nav className="flex-1 overflow-y-auto px-2.5 py-2 scrollbar-thin" aria-label="Menu principale">
          {sezioni.map((sezione, i) => (
            <div key={sezione.titolo} className={cn(i > 0 && 'mt-5')}>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#d9a858]/80">
                {sezione.titolo}
              </p>
              <ul className="space-y-1">
                {sezione.voci.map((voce) => (
                  <li key={voce.to}>
                    <NavLink
                      to={voce.to}
                      end={voce.to === '/' || voce.to === '/vendite'}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-all',
                          isActive
                            ? 'border-white/10 bg-white/[0.075] font-semibold text-white shadow-[inset_3px_0_0_#f20f1f]'
                            : 'border-transparent text-[#c8bfba] hover:bg-white/[0.045] hover:text-white',
                        )
                      }
                    >
                      <voce.icona className="h-4 w-4 shrink-0 text-[#d9a858]" />
                      <span className="truncate">{voce.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mx-4 h-px bg-white/[0.08]" />
        <div className="space-y-2 p-3">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-[#f8f4ee]">{profilo.nome}</p>
            <p className="mt-0.5 text-[11px] text-[#c8bfba]">
              Livello {profilo.livello} · {NOME_LIVELLO[profilo.livello]}
            </p>
            {profilo.sedeNome && (
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#d9a858]">
                <MapPin className="h-3 w-3" /> {profilo.sedeNome}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void esci()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-[#c8bfba] hover:bg-white/[0.06] hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Esci
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Menu compatto per telefono e tablet */}
        <header className="softcomfort-shell flex shrink-0 items-center gap-2 overflow-x-auto px-3 py-2 text-[#f8f4ee] lg:hidden scrollbar-thin">
          {voci.map((voce) => (
            <NavLink
              key={voce.to}
              to={voce.to}
              end={voce.to === '/' || voce.to === '/vendite'}
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs',
                  isActive ? 'bg-white/10 font-semibold text-white' : 'text-[#c8bfba]',
                )
              }
            >
              <voce.icona className="h-3.5 w-3.5" /> {voce.label}
            </NavLink>
          ))}
          <button type="button" onClick={() => void esci()} className="ml-auto shrink-0 rounded-lg px-2.5 py-1.5 text-xs text-[#c8bfba]">
            Esci
          </button>
        </header>
        {!online && (
          <div role="status" className="flex items-center justify-center gap-2 border-b border-[#ead4a8] bg-[#fff8e9] px-4 py-2 text-xs font-bold text-[#7b5920]">
            <WifiOff className="h-4 w-4" />
            Connessione assente: non salvare nulla finché non torna internet.
          </div>
        )}
        <main className="softcomfort-workspace relative flex-1 overflow-y-auto scrollbar-thin">
          <div className="relative mx-auto w-full max-w-[1480px] p-4 sm:p-6 lg:px-8 lg:py-7">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
