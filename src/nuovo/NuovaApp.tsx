import { AttivaVerificaPage, CodiceVerificaPage } from '@/nuovo/auth/VerificaDuePassaggi';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SessioneProvider, useSessione } from '@/nuovo/auth/Sessione';
import {
  AccessoPage,
  AccountNonAttivoPage,
  CambioPasswordPage,
  CaricamentoPage,
  ErroreProfiloPage,
} from '@/nuovo/auth/SchermateAccesso';
import { NuovoLayout } from '@/nuovo/layout/NuovoLayout';
import { InizioPage } from '@/nuovo/pagine/InizioPage';
import { InPreparazione } from '@/nuovo/pagine/InPreparazione';
import { UtentiPage } from '@/nuovo/pagine/UtentiPage';
import { AziendePage } from '@/nuovo/pagine/AziendePage';
import { MagazzinoPage } from '@/nuovo/pagine/MagazzinoPage';
import { NuovaVenditaPage } from '@/nuovo/pagine/NuovaVenditaPage';
import { VenditePage } from '@/nuovo/pagine/VenditePage';
import { VenditaDettaglioPage } from '@/nuovo/pagine/VenditaDettaglioPage';
import { LogisticaPage } from '@/nuovo/pagine/LogisticaPage';
import { AccontiDaConfermarePage } from '@/nuovo/pagine/AccontiDaConfermarePage';
import { RiepiloghiPage } from '@/nuovo/pagine/RiepiloghiPage';
import { StampaVenditaPage } from '@/nuovo/pagine/StampaVenditaPage';
import { ClienteDettaglioPage, ClientiPage } from '@/nuovo/pagine/ClientiPage';
import { RegistroPage } from '@/nuovo/pagine/RegistroPage';
import { SEZIONI_MENU, livelloMinimoPer } from '@/nuovo/livelli';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: true } },
});

/** Pagina per un livello inferiore? Si torna all'inizio (i dati li blocca comunque il database). */
function RichiedeLivello({ children }: { children: ReactNode }) {
  const { profilo } = useSessione();
  const { pathname } = useLocation();
  if (!profilo || profilo.livello < livelloMinimoPer(pathname)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function Instradamento() {
  const { stato } = useSessione();
  if (stato === 'caricamento') return <CaricamentoPage />;
  if (stato === 'anonimo') return <AccessoPage />;
  if (stato === 'cambio_password') return <CambioPasswordPage />;
  if (stato === 'non_attivo') return <AccountNonAttivoPage />;
  if (stato === 'errore') return <ErroreProfiloPage />;
  if (stato === 'attiva_verifica') return <AttivaVerificaPage />;
  if (stato === 'codice_verifica') return <CodiceVerificaPage />;

  const PAGINE_PRONTE: Record<string, ReactNode> = {
    '/utenti': <UtentiPage />,
    '/aziende': <AziendePage />,
    '/magazzino': <MagazzinoPage />,
    '/vendite/nuova': <NuovaVenditaPage />,
    '/vendite': <VenditePage />,
    '/logistica': <LogisticaPage />,
    '/incassi': <AccontiDaConfermarePage />,
    '/riepiloghi': <RiepiloghiPage />,
    '/clienti': <ClientiPage />,
    '/registro': <RegistroPage />,
  };
  const voci = SEZIONI_MENU.flatMap((s) => s.voci).filter((v) => v.to !== '/');

  return (
    <Routes>
      <Route path="vendite/:id/stampa" element={<StampaVenditaPage />} />
      <Route element={<NuovoLayout />}>
        <Route index element={<InizioPage />} />
        {voci.map((voce) => (
          <Route
            key={voce.to}
            path={voce.to.slice(1)}
            element={
              <RichiedeLivello>
                {PAGINE_PRONTE[voce.to] ?? <InPreparazione titolo={voce.label} descrizione={voce.descrizione} />}
              </RichiedeLivello>
            }
          />
        ))}
        <Route path="vendite/:id" element={<VenditaDettaglioPage />} />
        <Route path="clienti/:id" element={<ClienteDettaglioPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function NuovaApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <SessioneProvider>
          <BrowserRouter useTransitions={false}>
            <Instradamento />
          </BrowserRouter>
        </SessioneProvider>
        <Toaster position="bottom-right" richColors closeButton />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
