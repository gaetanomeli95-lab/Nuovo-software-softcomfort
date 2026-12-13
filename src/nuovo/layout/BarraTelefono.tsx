import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SezioneMenu, VoceMenu } from '@/nuovo/livelli';

/** Le voci sempre visibili in basso sul telefono; tutto il resto sta in "Menu". */
const VOCI_FISSE = ['/', '/vendite/nuova', '/vendite', '/clienti'];
const ETICHETTA_CORTA: Record<string, string> = { '/': 'Inizio', '/vendite/nuova': 'Nuova', '/vendite': 'Vendite', '/clienti': 'Clienti' };

/** Barra in basso per telefono e tablet, come nelle app: 4 voci principali + "Menu" con tutte le altre. */
export function BarraTelefono({ voci, sezioni, onEsci }: { voci: VoceMenu[]; sezioni: SezioneMenu[]; onEsci: () => void }) {
  const [aperto, setAperto] = useState(false);
  const { pathname } = useLocation();
  const fisse = voci.filter((v) => VOCI_FISSE.includes(v.to));
  const altroAttivo = !fisse.some((v) => (v.to === '/' || v.to === '/vendite' ? pathname === v.to : pathname.startsWith(v.to)))
    && !pathname.startsWith('/vendite/') && !pathname.startsWith('/clienti/');

  return (
    <>
      <nav
        aria-label="Menu principale"
        className="softcomfort-shell relative z-50 grid shrink-0 grid-cols-5 border-t border-black/20 pb-[env(safe-area-inset-bottom)] text-[#c8bfba] lg:hidden"
      >
        {fisse.map((voce) => (
          <NavLink
            key={voce.to}
            to={voce.to}
            end={voce.to === '/' || voce.to === '/vendite'}
            onClick={() => setAperto(false)}
            className={({ isActive }) =>
              cn('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold', isActive && !aperto ? 'text-white' : '')
            }
          >
            {({ isActive }) => (
              <>
                <span className={cn('grid h-7 w-12 place-items-center rounded-full', isActive && !aperto && 'bg-[#f20f1f]')}>
                  <voce.icona className="h-[18px] w-[18px]" />
                </span>
                {ETICHETTA_CORTA[voce.to] ?? voce.label}
              </>
            )}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setAperto((a) => !a)}
          className={cn('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold', (aperto || altroAttivo) && 'text-white')}
          aria-expanded={aperto}
        >
          <span className={cn('grid h-7 w-12 place-items-center rounded-full', (aperto || altroAttivo) && 'bg-[#f20f1f]')}>
            {aperto ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
          </span>
          Menu
        </button>
      </nav>

      {aperto && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-background px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] lg:hidden">
          {sezioni.map((sezione) => (
            <div key={sezione.titolo} className="mt-4">
              <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#9f1018]">{sezione.titolo}</p>
              <ul className="overflow-hidden rounded-2xl border bg-card">
                {sezione.voci.map((voce) => (
                  <li key={voce.to} className="border-b last:border-b-0">
                    <NavLink
                      to={voce.to}
                      end={voce.to === '/' || voce.to === '/vendite'}
                      onClick={() => setAperto(false)}
                      className={({ isActive }) => cn('flex items-center gap-3 px-4 py-3.5 active:bg-muted', isActive && 'bg-muted/60')}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f3ece4] text-[#9f1018]">
                        <voce.icona className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold">{voce.label}</span>
                        <span className="block truncate text-xs text-muted-foreground">{voce.descrizione}</span>
                      </span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <button
            type="button"
            onClick={onEsci}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border bg-card px-4 py-3.5 font-semibold text-[#9f1018]"
          >
            <LogOut className="h-4 w-4" /> Esci
          </button>
        </div>
      )}
    </>
  );
}
