# CLAUDE.md — Gestionale Soft Comfort

Leggi questo file per primo. Lo stato aggiornato del lavoro, le decisioni prese e da dove ripartire sono in
**[docs/STATO_PROGETTO.md](docs/STATO_PROGETTO.md)**: leggilo all'inizio di ogni sessione, prima di proporre lavoro.

## Cos'è

Nuovo gestionale web di Soft Comfort Arredamenti (React 18 + TypeScript + Vite + Tailwind v4).

**Cambio di direzione (12/12/2026):** il vecchio gestionale (backend legacy Spring Boot) è servito solo come
riferimento per capire come lavorano. Il nuovo gestionale ha un **backend proprio su Supabase** (schema, regole e
prove in `supabase/`). Si parte con dati da zero dal nuovo anno: nessuna migrazione dal vecchio.
Gli adapter in `src/services/api/` verso il legacy e la modalità demo restano finché le pagine non sono portate su
Supabase. Dettagli e stato: [docs/STATO_PROGETTO.md](docs/STATO_PROGETTO.md).

## Chi è l'utente

Il titolare/gestore, non uno sviluppatore. Parla in italiano. Spiega in modo semplice cosa stai facendo e perché,
senza gergo tecnico non necessario; tieni i dettagli tecnici per commit e PR.

## Requisiti di business da rispettare sempre

1. **Più sedi, in contemporanea.** Almeno 3 PC in sedi diverse, sugli stessi dati nello stesso momento.
2. **Tre livelli di accesso, ognuno con il proprio account personale** (password mai condivisa):
   - **Livello 1 – dipendenti:** nuova vendita (Magazzino / Da ordinare / Expo), anagrafica clienti, acconto
     "da incassare" (rosso). Non modificano una vendita dopo averla salvata. Vedono il residuo da saldare di una
     vendita, mai i riepiloghi economici (fatturato, totali acconti, assegni, provvigioni, acquisti).
   - **Livello 2 – logistica (Tiziana):** come livello 1 + ordinato / arrivato / consegnato, date di consegna,
     magazzino. Riceve gli avvisi delle nuove vendite dentro il gestionale.
   - **Livello 3 – amministrazione (Ester):** tutto. Unica che mette un acconto "incassato" (verde), corregge le
     vendite e vede il registro modifiche. Riceve le notifiche su Telegram.
3. La merce da magazzino/expo si scala **al salvataggio della vendita** (è "a riferimento" del cliente), non alla
   consegna. Annullando la vendita torna disponibile.

## Regole di sicurezza e correttezza (dal README, non negoziabili)

- Mai committare credenziali, token o dati cliente.
- Le azioni senza undo (conferma incasso, consegna, annullamento vendita) richiedono conferma nell'interfaccia.
- Stato pagamento e stato operativo della vendita restano distinti; `settlement` non è un incasso.
- Il documento stampato è un "Documento di vendita gestionale", non una fattura fiscale.
- Un controllo fatto solo nell'interfaccia **non è** sicurezza: ogni regola dei livelli va imposta dal database
  (RLS e funzioni in `supabase/migrations`) e coperta da una prova in `supabase/tests/regole_livelli.test.sql`.

## Come si lavora

- Un branch per ogni blocco → build/typecheck → lint → unit test → e2e → PR → CI verde → merge (squash).
- Comandi: `npm run build`, `npm run lint`, `npm test`, `npm run test:e2e` (Playwright, usa la modalità demo),
  `supabase/tests/esegui.sh` (prove del database su un PostgreSQL locale; variabili PGHOST/PGPORT/PGUSER).
- La CI (`.github/workflows/ci.yml`) blocca anche su `npm audit --omit=dev --audit-level=high`.
- Su GitHub l'auto-merge è disattivato: si unisce a mano dopo la CI verde.
- Alla fine di ogni sessione **aggiorna [docs/STATO_PROGETTO.md](docs/STATO_PROGETTO.md)** (fatto, stato, prossimi
  passi) così il prossimo PC riparte da lì.
