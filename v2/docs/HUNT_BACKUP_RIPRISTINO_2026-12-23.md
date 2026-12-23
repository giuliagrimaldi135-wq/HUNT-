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

### Implementazione (23/12/2026, autorizzata dall'utente: solo codice, test su dati fittizi e prova di ripristino)

Nessuna modifica alla produzione, nessun backup reale. Componenti:

- `v2/supabase/migrations/20261223130000_hunt_user_backup_export.sql` (**non applicata**): funzione `hunt_ops.backup_user_export()` (SECURITY DEFINER, `search_path` vuoto) che restituisce un solo documento JSON con tutte le righe delle 8 tabelle degli utenti, gli account Auth senza token temporanei (conferma, recupero, cambio email e telefono, riautenticazione) e l'elenco dei file dello spazio `cvs`. La può eseguire solo il ruolo `hunt_backup_reader`, creato senza accesso (`NOLOGIN`), che non può leggere nessuna tabella direttamente. Tolta l'esecuzione a `public`, `anon`, `authenticated` e `service_role`. Test `v2/supabase/tests/user_backup_export_test.sql`.
- `v2/supabase/backup/hunt_backup.py`: esportazione, download dei CV, archivio con manifesto (SHA-256 di ogni file), cifratura con `age` per una o più chiavi pubbliche, verifica e prova di ripristino. Nel log finiscono solo conteggi, dimensioni e hash. I file in chiaro stanno in una cartella temporanea con permessi 700 e vengono sovrascritti e cancellati dopo la cifratura. La prova di ripristino rifiuta gli indirizzi Supabase e cancella lo schema di prova alla fine.
- `v2/supabase/backup/fixtures/`: due utenti inventati e un CV finto, con il marcatore `FIXTURE-PRIVATO`.
- `v2/supabase/backup/test_hunt_backup.py` (9 test): cartella privata e cancellata; nessun marcatore nel file cifrato né nel log; verifica con la chiave principale e con quella di emergenza; chiave sbagliata rifiutata; file alterato rifiutato; solo chiavi `age1…`; ripristino mai verso la produzione; ripristino in un PostgreSQL di prova con conteggi uguali e schema rimosso; nome dello schema controllato. Aggiunti al job SQL della CI.
- `.github/workflows/hunt-user-backup.yml`: solo avvio manuale, nessuna pianificazione. La modalità `fixture`, predefinita, esegue i test e un giro completo con chiavi usa e getta. La modalità `real` si ferma subito se la variabile `HUNT_BACKUP_ENABLED` non è `true`. Quando sarà attiva, salva la copia cifrata nelle release di un repository **privato**, dopo aver controllato via API che lo sia, e cancella le release più vecchie di 91 giorni (13 settimane). Nessun artifact.

### Chiave di cifratura: procedura per Giulia

1. Sul proprio computer, mai su GitHub né in chat, generare due chiavi con `age-keygen -o hunt-backup-principale.key` e `age-keygen -o hunt-backup-emergenza.key`.
2. Conservare la chiave principale nel gestore di password. Stampare la chiave di emergenza su carta, o salvarla su una chiavetta, e tenerla in un luogo diverso.
3. Comunicare solo le due chiavi pubbliche, le righe `age1…` mostrate da `age-keygen -y <file>`. Vanno nella variabile del repository `HUNT_BACKUP_AGE_RECIPIENTS`. Una chiave pubblica non permette di leggere le copie.
4. Per leggere una copia: `age --decrypt -i hunt-backup-principale.key copia.age > copia.tar`, oppure con la chiave di emergenza. Se una delle due va persa, si genera una coppia nuova e da quel momento le copie nuove usano la chiave nuova.

### Passi per l'attivazione (tutti da autorizzare, nessuno fatto)

1. Applicare la migrazione dell'esportazione.
2. Dare l'accesso a `hunt_backup_reader` con una password generata e salvata solo come segreto `HUNT_BACKUP_DB_URL` (connessione tramite pooler).
3. Creare una chiave S3 di Storage per scaricare i CV e salvarla come segreti `HUNT_BACKUP_S3_KEY_ID` e `HUNT_BACKUP_S3_SECRET`. Limite noto: le chiavi S3 di Supabase valgono per tutti gli spazi, e lo script le usa solo in lettura.
4. Creare il repository privato delle copie e un token con permessi di scrittura solo su quel repository (`HUNT_BACKUP_REPO_TOKEN`, `HUNT_BACKUP_REPO`).
5. Registrare le chiavi pubbliche. Fare un primo giro reale manuale, misurare il consumo effettivo, eseguire la prova di ripristino sulla copia reale da un computer di Giulia, poi aggiungere la pianificazione settimanale.

### Costi stimati (misure in sola lettura del 23/12/2026, nessuna esportazione)

Le righe degli utenti occupano circa 22 KB, i file CV 1,9 MB. Ogni copia settimanale leggerebbe circa 2 MB da Supabase: circa 8,5 MB al mese, lo 0,17% della quota mensile di 5 GB. Il repository privato terrebbe 13 copie da circa 2 MB. Nessun costo su GitHub né su Supabase. Il consumo effettivo va misurato al primo giro reale.
