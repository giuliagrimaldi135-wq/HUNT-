## Backup e ripristino di HUNT: situazione e proposta (23/12/2026)

Documento del piano di stabilizzazione. Misure in sola lettura del 23/12/2026; nessuna esportazione eseguita, nessun segreto creato, nessuna impostazione cambiata.

### Situazione

Il progetto Supabase `dfiokxjfgqoboxckcuut` è sul piano Free. Dalla documentazione di Supabase (Database Backups): i backup giornalieri automatici e consultabili ci sono solo dal piano Pro; per il piano Free Supabase raccomanda di esportare i dati con il comando `supabase db dump` e di tenerne copie fuori da Supabase. I backup del database non contengono i file caricati con Storage (per HUNT i CV), solo i loro dati descrittivi. Oggi HUNT non ha nessuna copia propria dei dati.

Dimensioni (23/12/2026): database 150 MB, su 500 MB del piano Free. Tabelle più grandi: `job_observations` 76.503 righe, 38 MB; `jobs` 12.003 righe, 28 MB; `source_scan_runs` 55.158 righe, 11 MB; `world_news_items` 7.516 righe, 9,8 MB.

Dati degli utenti, gli unici che non si possono ricostruire: 3 account Auth, 3 `profiles`, 3 `user_cvs` con 3 file nello spazio `cvs` (1,8 MB), 3 `career_preferences`, 2 `user_personalization`, 11 `applications`, 39 `user_job_feedback`, 0 `user_job_dossiers`, 0 `push_subscriptions`.

Cosa si ricostruisce senza backup: lo schema, le funzioni e i permessi, dalle migrazioni in `v2/supabase/migrations/`; le Edge Functions, dal repository, fissate a un commit; le offerte attive, dai giri di radar e scanner (in parte e in alcuni giorni). Non si ricostruiscono le offerte storiche chiuse, che la regola del progetto chiede di non cancellare.

### Rischi

1. Errore umano o di una migrazione che cancella o altera righe degli utenti: senza copia la perdita è definitiva.
2. Perdita del progetto (cancellazione, sospensione prolungata, problema dell'account): si perdono anche i CV.
3. Una copia fatta male è peggio di nessuna copia: il repository è pubblico e anche gli artefatti dei workflow di un repository pubblico sono scaricabili da utenti GitHub, quindi i dati personali non devono mai finire lì in chiaro.

### Proposta (non attivata)

**Priorità alta per i dati degli utenti, media per le offerte.**

1. **Copia settimanale dei soli dati degli utenti**, con un workflow GitHub: `pg_dump` delle tabelle degli utenti e degli account (pochi KB) più i 3 file CV scaricati con la chiave di servizio, tutto **cifrato con una chiave pubblica** prima di lasciare il runner (per esempio `age`); la chiave privata resta solo all'utente, fuori dal repository. Il file cifrato va conservato come artefatto con scadenza (per esempio 90 giorni) oppure in uno spazio privato scelto dall'utente. Costo stimato su Supabase: circa 2 MB alla settimana, trascurabile rispetto a 5 GB al mese.
2. **Copia mensile completa** (`supabase db dump` di schema e dati, circa 150 MB non compressi), anch'essa cifrata. Costo stimato: circa 150 MB al mese di egress, il 3% della quota mensile, quindi una volta al mese e fuori dai giorni di ricalcolo.
3. **Prova di ripristino** ogni tre mesi in un PostgreSQL locale o nella CI (come già fanno i test SQL), mai sul progetto di produzione, controllando che le righe degli utenti e i permessi RLS tornino uguali.

Cosa serve dall'utente, perché è un cambio di accesso e riguarda dati personali: l'autorizzazione; il salvataggio della stringa di connessione al database come segreto del repository; la scelta di dove tenere la chiave privata di cifratura. Senza questi passi la proposta non può partire, e nessuno dei due è un costo.

**Alternativa a pagamento:** il piano Pro (backup giornalieri per 7 giorni) risolverebbe anche la protezione dalle password compromesse, ma è un costo mensile ed è da valutare insieme alle altre ragioni per passare al Pro.

### Ripristino (procedura, da usare solo con autorizzazione)

1. Fermare gli scanner con il livello `paused` del controllo dei consumi, non toccando i cron a mano.
2. Ripristinare su un database di prova e controllare righe e permessi prima di toccare la produzione.
3. Ricreare lo schema dalle migrazioni del repository, se il progetto è nuovo (creare un progetto nuovo richiede l'autorizzazione dell'utente).
4. Reinserire i dati degli utenti dalla copia decifrata, poi i file CV nello spazio `cvs` con lo stesso percorso (`<id utente>/...`).
5. Ripubblicare le Edge Functions dai commit registrati nel §12 e riattivare i livelli del controllo dei consumi.
6. Registrare ogni passo nel §12.
