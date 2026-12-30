# Stato del progetto — da dove ripartire

Ultimo aggiornamento: **30 dicembre 2026**. Aggiorna questo file alla fine di ogni sessione di lavoro.

## In due righe

**Nuova direzione (12/12/2026):** il gestionale avrà un **backend proprio su Supabase**, con **3 livelli di accesso**
(vedi CLAUDE.md). Il vecchio gestionale era solo un riferimento: niente collegamento e niente dati da trasferire,
si parte da zero col nuovo anno. Il database è progettato e provato; manca il progetto Supabase vero e il
collegamento delle schermate.

## Magazzino: modifica e merce impegnata (30/12/2026)

- **ATTENZIONE: i dati in magazzino sono veri** (caricati da Tiziana, titolare: non cancellarli e non modificarli).
- Ogni riga ha **Modifica** (tutti i campi; la quantità si corregge come differenza) e **Impegna** (livelli 2 e 3).
- **Impegno** (`impegni`, migrazione `20261230130000_impegni_magazzino.sql`): i pezzi escono dai disponibili e restano
  gialli con il nome del cliente; `impegna_articolo`, `libera_impegno`. La vendita allo stesso cliente chiude l'impegno
  da sola (`private.usa_impegni`, chiamata da `giacenza_righe`). Articolo o cliente con impegni attivi non si tolgono.
- Annullando una vendita la merce torna libera, non impegnata.

## Accesso e copie (27/12/2026)

- **Livello 3: codice dal telefono una volta per dispositivo.** Dopo il codice il dispositivo viene ricordato
  (`private.dispositivi_fidati`, solo l'impronta del segreto) e poi basta la password; scade dopo 90 giorni senza uso.
  Senza codice il database lo tratta come livello 2 (`private.livello()`, `mio_livello()` usato anche dalle Edge
  Functions). "Azzera codice telefono" e "Reimposta password" dimenticano i dispositivi. File: `src/nuovo/auth/dispositivo.ts`.
- **Copia notturna** nel database (`private.copie_notturne`, ultime 7 notti, ore 2:17 UTC): protegge dagli errori,
  NON dalla perdita del progetto Supabase; non comprende registro modifiche e file allegati. Le prove verificano che si
  ripristini identica. Il ripristino si fa a mano con `jsonb_populate_recordset`.
- **Copia scaricata** (ZIP): comprende anche `vendita_note`. È l'unica fuori da Supabase finché non c'è il piano Pro.
- Aperto: Partita IVA in `src/config/company.ts`; NON azzerare i dati (il magazzino è vero; di prova restano solo 2 vendite del 20/12);
  Supabase Pro; repository privato; password del database.

## Feedback operativo Bagheria (20/12/2026)

- Nuova vendita: piano obbligatorio (anche Terra), autoscala sì/no obbligatoria; suggerimenti articoli simili in magazzino con quantità, posizione e scelta esplicita.
- Vendite: ricerca anche per descrizione/codice articolo, filtro venditore, cliente, intervallo date, ordinamento colonne, ritorno dalla scheda con filtri e posizione.
- Clienti: ricerca estesa, filtri città/acquisti/saldo, ordinamento colonne, conteggio cliccabile.
- Note: tutti i livelli possono aggiungere e modificare note senza altri permessi sulla vendita. Stato dell'incasso non mostrato al livello 1, conferma riservata al livello 3.
- Eliminazione definitiva: solo livello 3, due conferme, restituzione delle sole giacenze non consegnate una sola volta, audit e rimozione allegati. Merce già consegnata non rientra automaticamente.

## Stato al 13/12/2026 — pronto per l'uso nelle sedi

Il gestionale nuovo (cartella `src/nuovo`, backend Supabase `vlvmwlwzxnnizwhscvfn`) è completo per il lavoro
quotidiano sui 3 livelli. Pagine: Inizio, Nuova vendita (Magazzino / Da ordinare / Expo, azienda, autoscala,
allegati, avviso clienti doppi), Vendite, scheda vendita (acconti/saldo, logistica, correzioni del livello 3,
allegati, stampa), Clienti, Ordini e consegne, Magazzino ed expo, Aziende, Acconti da confermare, Riepiloghi
(CSV), Registro modifiche, Utenti e sedi (account, password provvisorie, Telegram).
Stampa: **riusa il modello scelto** (`FamiliarSalesDocument` "Documento vendita" e `LegacyDeliveryNote` "Bolla")
tramite `src/nuovo/stampaAdattatore.ts`; caratteri +25%, logo a colori. Non sostituire con un altro layout.

**Da fare / aperto**
- Telegram: Gaetano crea il bot con @BotFather e mette il token nei segreti Edge Functions (`TELEGRAM_BOT_TOKEN`);
  poi Ester collega il suo Telegram da Utenti e sedi. Il pianificatore (pg_cron, ogni minuto) è già attivo.
- Supabase a pagamento prima di gennaio (backup giornalieri),
  repository GitHub privato.
- Domanda aperta: Tiziana deve vedere i prezzi di acquisto? (oggi solo livello 3)
- Le vecchie pagine demo (`src/features`, backend legacy) restano solo come modello di stampa e per i test e2e.

## Dati di prova cancellati (13/12/2026, 19:00)

Su richiesta del titolare: cancellati vendite, righe, acconti, clienti, aziende, articoli, notifiche, registro
modifiche, coda Telegram e contatori (la numerazione riparte da 0001). Restano i 4 account, le 2 sedi e il
collegamento Telegram di Ester. Le aziende eliminando i livelli 2/3 ora possono cancellarle se non usate.

## Sicurezza

- **Avvisi Telegram di sicurezza** (sempre, chiunque sia): nuovo account, attivato/disattivato, livello cambiato,
  password reimpostata.
- **Intestazioni di sicurezza** in `vercel.json` (CSP, niente inserimento in altri siti, nosniff, ecc.). Caratteri
  ospitati in locale (`@fontsource`), niente più Google Fonts.
- **Copia di riserva**: in Utenti e sedi un pulsante scarica uno ZIP con tutte le tabelle (JSON + CSV per Excel)
  e tutti gli allegati (`src/nuovo/copiaRiserva.ts`). Promemoria Telegram ogni lunedì alle 9:07.
- Da fare dal titolare: verifica in due passaggi su Supabase, GitHub, Vercel e email; cambiare la password del
  database; piano Pro Supabase (backup giornalieri e controllo password rubate); repository privato.

## DDT, telefono e Telegram (13/12/2026 sera)

- La "Bolla" è ora un vero **Documento di trasporto (DDT, D.P.R. 472/1996)** senza prezzi né acconti:
  numero e data, mittente, destinatario, luogo di destinazione (piano, ascensore, autoscala), causale VENDITA,
  trasporto a cura di, beni con quantità e casella "consegnato", colli/aspetto/inizio trasporto/incaricato da
  compilare a mano, firme conducente e destinatario (`src/features/selling-bills/DocumentoTrasporto.tsx`).
  **Manca la P.IVA di SoftComfort S.R.L.S.**: va messa in `src/config/company.ts` (`vatNumber`).
- Telefono: barra in basso come un'app (Inizio, Nuova, Vendite, Clienti, Menu), spazi per tacca e barra
  dell'iPhone, campi a 16px (niente zoom), elenchi a schede su Vendite, Clienti, Magazzino, Acconti.
- Telegram attivo: bot configurato, Ester collegata. Gli avvisi ora partono subito al salvataggio
  (migrazione `20261213130000_telegram_subito.sql`); il controllo ogni minuto resta come riserva.

## Correzioni del 13/12/2026 (PR #45, in produzione)

- Livelli 2 e 3 possono eliminare un cliente dalla rubrica, solo se non ha vendite
  (regola nel database: migrazione `20261213120000_eliminazione_clienti.sql`, con prova).
- Nuova vendita: dopo ogni articolo c'è un grande pulsante tratteggiato "Aggiungi articolo n. X".
- "Riepiloghi" visibile anche al livello 2 (Tiziana).
- Stampa (Documento di vendita e Bolla): stesso modello di prima, ma intestazione su una riga, dati cliente e
  totali in un rettangolo largo con QR, testo circa +40%. Fino a 10 articoli stanno in un foglio solo.
  Parti comuni in `src/features/selling-bills/stampaParti.tsx`.

## Sessione 12/12/2026 (branch `feat/backend-supabase-livelli`)

- `supabase/migrations/`: schema completo (sedi, profili con livello, clienti, aziende (cataloghi), articoli magazzino/expo,
  costi solo livello 3, vendite, righe, acconti rosso/verde, registro modifiche, notifiche interne, coda Telegram),
  regole RLS per livello e funzioni: `crea_vendita`, `registra_acconto`, `conferma_acconto` (solo 3),
  `aggiorna_logistica_riga` e `pianifica_consegna` (2+).
- Magazzino: la merce si scala al salvataggio con blocco di riga → due sedi non vendono lo stesso pezzo (provato con
  due collegamenti in contemporanea). La consegna non tocca la giacenza; l'annullamento la restituisce.
- Stato vendita calcolato dalle righe (da ordinare → ordinato → pronta → consegnata); chiusa/annullata le decide il
  livello 3.
- Telegram: le azioni di livello 1 e 2 finiscono in `private.coda_telegram`; le azioni di Ester no.
- `supabase/tests/regole_livelli.test.sql` (+ `esegui.sh`, job CI `database`): tutte verdi.

## Prossimi passi

1. **Progetto Supabase: FATTO (12/12).** Organizzazione "softcomfort gestionale" (account dedicato), progetto
   `vlvmwlwzxnnizwhscvfn`, regione eu-west-1 (Irlanda). Migrazioni 0000–0300 applicate; advisor di sicurezza: restano
   solo avvisi voluti (funzioni RPC con controllo di livello interno, tabelle `private` senza accesso).
   Da fare: **disattivare le iscrizioni libere** (Authentication → Sign In / Providers), creare sedi e account
   (password provvisoria, cambio al primo accesso).
2. **Schermate (in corso).** Fatto: `src/nuovo/` (si attiva solo con `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_PUBLISHABLE_KEY`, altrimenti resta la demo), accesso con **nome utente** (email interna
   `@utenti.softcomfort.invalid`, nessuna casella condivisa) o email vera per il livello 3, cambio password
   obbligatorio al primo accesso, uscita dopo 30 minuti di inattività, menu per livello, pagina **Utenti e sedi**
   (edge function `gestisci-utenti`: crea account / nuova password provvisoria; l'ultimo admin non si può
   disattivare). Variabili Supabase impostate su Vercel solo per l'anteprima del branch.
   Da fare: Nuova vendita (Magazzino / Da ordinare / Expo, azienda, acconto), Vendite + saldo, Clienti,
   Logistica (incl. "venduto, da consegnare"), Magazzino/Aziende, Acconti da confermare, Registro, Riepiloghi.
   **Verificato in reale (12/12):** Gaetano entra come livello 3 (email vera); creato dalla pagina l'account
   livello 1 di Virginia Saccone (sede Bagheria), che è entrata col solo nome utente e ha cambiato la password.
   Lezione: i progetti Supabase recenti **non danno GRANT automatici** sulle tabelle nuove → migrazione 0600 e
   stub di prova allineato. Ogni tabella nuova va aggiunta ai GRANT espliciti.
   **Fatte dopo:** Aziende, Magazzino/Expo (rettifica +1/−1 atomica via `rettifica_giacenza`, migrazione 0700),
   **Nuova vendita** (cliente cerca/crea, Magazzino/Da ordinare/Expo, azienda anche nuova al volo, acconto rosso,
   conferma prima del salvataggio). Da provare in reale sull'anteprima (da qui la rete verso Supabase è bloccata).
   **Fatte poi (12/12 pomeriggio):** Vendite (filtri sede/stato/da saldare), scheda vendita con azioni per livello,
   Ordini e consegne di Tiziana (Da ordinare per azienda / In arrivo / Da consegnare), Acconti da confermare (livello 3),
   avvisi in tempo reale per livello 2+. Corretti: pulsante Salva che bloccava senza spiegare (database vuoto), sede
   della vendita per il livello 3. Restano: Clienti (con avviso doppioni), Registro modifiche, Riepiloghi, Telegram.
   **13/12:** correzioni del livello 3 nella scheda vendita (pagamenti, articoli, dati vendita), stampa A4 del documento
   di vendita, Riepiloghi con esportazione CSV ed etichetta SALDO. Mancano: Clienti (doppioni), Registro modifiche, Telegram,
   dati aziendali sulla stampa (ragione sociale, P.IVA, indirizzo, telefono: da chiedere a Gaetano).
   **Ordine concordato per le pagine:** 1) Aziende + Magazzino/Expo (livello 2), 2) Nuova vendita,
   3) Vendite + scheda cliente con residuo, 4) Ordini e consegne di Tiziana con avvisi in tempo reale,
   5) Acconti da confermare, Registro, Riepiloghi (livello 3), 6) Telegram.
3. **Telegram:** bot per Ester + funzione del server che svuota `private.coda_telegram`. Il token del bot lo inserisce
   Gaetano nelle impostazioni segrete di Supabase, mai nel codice.
4. Decidere cosa tenere delle sezioni ereditate dal vecchio (assegni, provvigioni, fatture di acquisto): oggi non
   sono nel nuovo database.

- **Azienda obbligatoria** su ogni articolo venduto (tabella `aziende`, i cataloghi: ALP, Frappi…). Per magazzino/expo
  si prende dall'articolo; il venditore può aggiungere un'azienda nuova al volo, i doppioni sono bloccati.
- Deciso: il livello 1 vede le vendite di **tutte** le sedi; nelle schermate la sede va mostrata ben in evidenza.

## Domande aperte

- I prezzi di acquisto oggi li vede solo il livello 3: Tiziana, che fa gli ordini, deve vederli?
- Quante sedi e quanti dipendenti per sede?

## Storico precedente (frontend sul backend legacy, fino al 27/11/2026)

## Cosa è stato fatto (27/11/2026)

| PR | Cosa | Commit in main |
|---|---|---|
| #37 | Scheda cliente: storico vendite, situazione pagamenti, "Nuova vendita" con telefono e indirizzo già compilati. Test e2e offline reso stabile. zod 4.6.7 (vulnerabilità alta). | `edea4f7` |
| #39 | react-router-dom 7.18.7 (chiude 2 vulnerabilità). `BrowserRouter useTransitions={false}` per mantenere il caricamento visibile al cambio pagina come in v6. | `d31561b` |
| #40 | Sei aggiornamenti Dependabot (jest-dom 7, recharts 3, sonner 2, tailwind-merge 3, react-hooks 7, react-refresh 0.5). `useOnlineStatus` con `useSyncExternalStore`. Corretto bug: il cellulare precompilato, se svuotato, si riempiva di nuovo. Nuovi e2e per questo e per il grafico della dashboard. | `257f1de` |

Stato verificato a fine giornata: `npm audit --omit=dev` 0 vulnerabilità; build, lint (3 warning preesistenti
`react-refresh/only-export-components`), 56 unit test, 10 e2e verdi.

## Da fare su GitHub (pulizia, non urgente)

- Chiudere le PR Dependabot ormai superate da main: **#30, #31, #32, #33, #34, #35, #36, #38**.
- Restano aperte, da trattare ognuna in un blocco a parte:
  - **#28** React 19 (+ react-dom 19, react-query patch).
  - **#29** strumenti di build: Vite 8, TypeScript 7, ESLint 10, Vitest 5, @vitejs/plugin-react 6.

## Requisito principale: più sedi + un PC admin

Richiesta del titolare: il programma girerà su **almeno 3 PC in sedi diverse, in contemporanea**. **Uno solo** sarà
il PC principale/admin, l'unico con accesso alla **contabilità e alle cose più delicate**.

### Come funziona oggi

- **Login e ruoli**: il backend legacy restituisce token e ruoli. Se il ruolo contiene `ROLE_ADMIN` l'utente è admin
  (`src/features/auth/AuthContext.tsx`).
- **Cosa è riservato all'admin**: solo la pagina **Amministrazione** (`RequireAdmin` in `src/App.tsx`, voce
  `adminOnly` in `src/app/nav.ts`) e un'azione nel dettaglio fattura di acquisto (`BuyingBillDetailPage.tsx`).
- **Tutto il resto è visibile a qualsiasi utente loggato**, comprese le aree economiche: Dashboard (fatturato), Fatture
  di acquisto, Assegni, Acconti, Provvigioni.
- Il blocco admin è **solo nell'interfaccia**. Non è verificato se il backend legacy rifiuta davvero quei dati a un
  utente non admin.
- **Collegamento al backend**: in sviluppo il proxy Vite punta a `VITE_LEGACY_BACKEND` (rete locale). In produzione
  serve `VITE_API_BASE_URL` (backend HTTPS) oppure la stessa origine. Oggi il backend è pensato **in rete locale**.
- **Uso in contemporanea**: l'app non ha controlli sui conflitti (due PC che modificano la stessa vendita). Dipende da
  come si comporta il backend legacy.

### Cosa manca (in ordine)

1. **Raggiungere il backend da tutte le sedi.** Il server deve essere accessibile in modo sicuro anche fuori dalla
   rete del negozio: VPN tra le sedi, oppure backend esposto in HTTPS. Decisione da prendere con chi gestisce il server.
2. **Rendere solo-admin le aree delicate** già decise (vedi "Decisione presa" sotto): menu, route (`RequireAdmin`),
   azioni e ogni punto dove quei dati compaiono indirettamente.
3. **Verificare la sicurezza lato backend.** Accedere con un utente non admin e controllare che le API delle aree
   delicate rispondano 401/403. Se il backend legacy non lo fa, il blocco solo-interfaccia **non basta**.
4. **"Solo il PC principale".** Un'app web non può riconoscere in modo sicuro un PC specifico. La soluzione abituale:
   un **account admin** usato solo su quel PC, eventualmente con l'accesso admin consentito dal backend solo dalla rete
   della sede principale. Da decidere col titolare.
5. **Collaudo in contemporanea** con 2-3 PC sugli stessi dati, su un database di prova
   (vedi `docs/PRODUCTION_READINESS.md`, sezione "Collaudo delle mutazioni").

### Decisione presa (27/11/2026)

Il titolare ha stabilito che sono **riservate solo all'admin**:

- **Fatture di acquisto**
- **Assegni**
- **Provvigioni**
- **Acconti**
- **Fatturato** (importi e grafici economici, anche se compaiono in Dashboard, Home, "Da fare" o ricerca)
- **Amministrazione** (già riservata)

I PC operativi **non devono vederle nemmeno in sola lettura**. Va controllato ogni punto dove questi dati compaiono
anche indirettamente: menu, route, dashboard, home, inbox "Da fare", ricerca globale, scheda cliente, esportazioni.

### Domande aperte per il titolare

- Gli operatori in negozio devono comunque poter **registrare un acconto** al momento della vendita (senza vedere
  l'elenco acconti), oppure lo fa solo l'admin?
- Quante sedi e quanti PC per sede? Gli utenti degli altri PC hanno ognuno il proprio account?
- Dove sta il server del vecchio gestionale (sede principale? PC dedicato?) e chi lo gestisce?
- Quali account esistono già nel backend legacy e con quali ruoli?

## Altri punti aperti (da docs/PRODUCTION_READINESS.md)

- Chiusura vendita: il contratto di `PUT /sellingBill/update` non è dimostrato. Non collegare pulsanti di chiusura.
- Collaudo di tutte le operazioni che scrivono dati su un ambiente di prova.
- Dati fiscali aziendali da verificare prima di usare i documenti in modo definitivo.

## Prossimo passo consigliato

In un branch dedicato: rendere solo-admin le aree delicate decise (punto 2), poi preparare la verifica sul backend
(punto 3). In parallelo, raccogliere le risposte alle domande aperte.
