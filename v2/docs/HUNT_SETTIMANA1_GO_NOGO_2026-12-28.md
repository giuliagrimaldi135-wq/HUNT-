# Settimana 1: evidenze per la decisione GO/NO-GO del 29/12/2026

Preparato da Claude il 28/12/2026, aggiornato alle 14:30 UTC dopo le due modifiche autorizzate dall'utente. **Concluso** vuol dire fatto e verificato in produzione. **Aperto** vuol dire che resta da fare.

## Riepilogo

| Punto | Stato | Evidenza |
|---|---|---|
| Consumi delle funzioni sotto 60 MiB al giorno | Concluso | MiB misurati (`hunt_ops.function_usage_hourly`): 22/12 41,1; 23/12 50,8; 24/12 52,8; 25/12 53,1; 26/12 52,7; 27/12 51,7; 28/12 34,0 alle 14:22 (giorno incompleto). Ciclo di fatturazione 08/12-08/01: 1,54 GB su 5 GB alle 05:09 del 28/12. |
| Supabase attivo | Concluso | Controllo quota HTTP 200 (ChatGPT, 28/12); le funzioni rispondono. |
| Telemetria senza falsi allarmi | Concluso | Migrazione `20261228100000_hunt_telemetry_hour_window` applicata alle 14:17 UTC (dettagli sotto). Alle 14:22 nessun allarme e nessuna funzione inaffidabile; livello `minimal` invariato. |
| Un giro mancato viene ancora segnalato | Concluso | Prova in transazione annullata (sotto). |
| Import del Radar v6 | Concluso | Primo giro con la versione 6 alle 08:52 UTC: riuscito, 1,71 MB (i tre giri precedenti fra 1,78 e 1,79 MB), 319 offerte chiuse perché uscite dal radar pubblico. Il giro delle 14:52 non era ancora avvenuto al momento del controllo. |
| Offerte vecchie chiuse con prova | Concluso | 20 chiuse, 9 già chiuse dall'import v6 (sotto). Offerte con verifica più vecchia di 7 giorni: da 271 a 203. |
| Doppioni ATS | Concluso | 42 annunci SmartRecruiters doppi uniti il 28/12 su autorizzazione dell'utente (migrazione `20261229100000`, fusione `918b8e3f-56c4-4794-a9c4-c29b2852c8bc`, `hunt-ats-board-scan` v16). Piano di fusione 0. Scansione e import verificati dopo la fusione (sotto). |
| Uncached Egress reale | Aperto | `days_recorded = 0`. Supabase mostra il valore solo nella pagina Usage del pannello. |
| Fonti degradate | Aperto | Moncler non risponde dal 17/12 (#285). Pandora, Puma, AllSaints e Aeffe non sono raggiungibili da questo ambiente, quindi le loro offerte vecchie restano senza verifica. Il 26-27/12 GitHub ha lanciato pochi giri programmati: radar riavviato a mano 5 volte. |

## Telemetria

**Prima della modifica.** Funzione del 22/12 (md5 del sorgente `c2430c1ae6ba188c3cc4d577912546fa`). Rifatti i controlli agli orari degli allarmi del 26/12 06:33, 27/12 06:20 e 28/12 06:20: in tutti e tre `hunt-push-notify` risultava `stale`.

**Modifica.** Applicato il file della PR #333, identico a quello su `main` (sha256 `63dae3e4…48b4`). Contiene anche la regola della PR #321. Cambia solo `hunt_ops.function_telemetry`. Verificato dopo l'applicazione:
- i 20 job di pg_cron hanno orari e stato invariati;
- `budget_config` è invariato (quota 5 GB, budget giornaliero 100 MB, margine 0,7);
- i permessi sono quelli di prima, perché `create or replace` li mantiene.

**Dopo la modifica.** Agli stessi orari, e alle 05:09 e 07:19 del 28/12, nessuna funzione risulta inaffidabile.

**Un giro mancato è ancora visibile.** Ho tolto una misura dentro una transazione e poi l'ho annullata. Dopo l'annullamento le due righe risultano al loro posto.
- Senza la misura del 24/12 di `hunt-brand-website-repair`, la funzione risulta con `too_few_runs` e `missing_runs_vs_cron`.
- Senza il giro delle 7:31 del 27/12 di `hunt-push-notify`, alle 10:00 la funzione risulta `stale`.

**Correzione rispetto alla prima versione di questo documento.** La "misura persa del 24/12" non esiste: il giro era stato misurato. L'errore veniva dalla mia lettura, che tagliava la finestra con lo stesso difetto appena corretto.

**Ritorno indietro.** Riapplicare la funzione di `20261222110000_hunt_telemetry_coverage.sql`.

## Offerte vecchie

Il 28/12 mattina c'erano 271 offerte attive con verifica più vecchia di 7 giorni. Le prove sono state ricontrollate alle 14:20 UTC, prima di chiudere.

- **9 H&M Group** (SmartRecruiters `active=false`): chiuse dall'import del Radar v6 alle 08:52:21, prima del mio intervento.
- **12 Max Mara** (SmartRecruiters `active=false`): chiuse. Prima di chiuderle ho cercato per ognuna un annuncio attivo con lo stesso titolo:
  - "Floor Manager - Max Mara Flagship Store - Milano" esiste in due copie vecchie (REF2033U, chiuse) e in una nuova pubblicazione attiva (744000168174654, REF2360V), già in HUNT. Lo segnalo nella nota di chiusura, senza unire le righe, perché il riferimento è diverso;
  - H&M "Sales Associate": l'annuncio attivo con lo stesso titolo è un altro posto (Los Angeles contro Brooklyn, riferimento diverso).
- **3 Kering** (Bottega Veneta, Gucci ×2): la pagina ufficiale rimanda ancora all'elenco delle offerte, e nel radar pubblico non c'è nessun annuncio con lo stesso titolo. Chiuse.
- **5 Prada**: `jobs.pradagroup.com` rimanda a `jobs.1913group.com` con lo stesso numero. La pagina nuova risponde 200 ed è già attiva in HUNT. Chiuse come doppioni con `merged_into`.
- **1 Prada** ("Director, Procurement", New York): anche le due copie sul nuovo dominio sono chiuse, ma per la vecchia manca una prova diretta. Lasciata invariata.

Ogni riga chiusa ha `state = closed_verified` e `closed_at`, e in `metadata.closed_reason` sono salvati:
- il motivo e la prova;
- la fonte;
- l'autorizzazione;
- lo stato precedente, il `closed_at` precedente e il `last_verified_at` precedente;
- le istruzioni per il ripristino.

Nessuna riga cancellata. Candidature, dossier e abbinamenti degli utenti non sono stati toccati. La tabella `applications` ha il vincolo `on delete set null`, ma non c'è stata nessuna cancellazione.

**Segnalato e non toccato.** L'annuncio H&M di Chambourcy 744000168475664 è attivo in HUNT, ma su SmartRecruiters risulta già `active=false`. Non faceva parte delle 24 offerte autorizzate. Probabilmente lo chiuderà l'import al prossimo giro.

**Restano 203 offerte vecchie:**
- 35 sono ancora nel radar pubblico, quindi aperte;
- le altre sono soprattutto Pandora, Puma, AllSaints e Aeffe (siti non raggiungibili da qui), più le pagine Kering, Valentino e Prada che rispondono 200 senza rimando.

## Doppioni ATS: 42 annunci SmartRecruiters registrati due volte

Causa (verificata il 28/12). Il radar scrive `jobs.smartrecruiters.com/<bacheca>/<numero>`, mentre `hunt-ats-board-scan` scrive `/<bacheca>/<numero>-<titolo>?oga=true`. La normalizzazione del 21/12 lasciava titolo e `?oga=true`, quindi `job_url_merge_plan()` restituiva 0.
- 34 coppie Max Mara: la riga del radar è sotto "Max Mara Fashion Group", quella della scansione sotto "Max Mara". Le due aziende leggono la stessa bacheca ufficiale `MaxMaraFashionGroup`.
- 8 coppie Frette, sotto la stessa azienda.

Correzione preparata nella PR #346 (unita nel codice, **non applicata in produzione**):
- **Migrazione `20261229100000_hunt_smartrecruiters_identity.sql`:**
  - normalizza i link SmartRecruiters a `/<bacheca>/<numero>`;
  - ricalcola la colonna salvata `canonical_apply_url` ricreandola insieme al suo indice, senza far scattare i trigger di riga;
  - limita il piano di fusione alla stessa azienda o alle coppie dichiarate in `hunt_ops.job_company_merge_aliases`. È dichiarata solo Max Mara -> Max Mara Fashion Group, cercata per slug;
  - aggiunge `hunt_ops.job_url_cross_company_duplicates()`, che mostra i doppioni lasciati separati.

  Le aziende non vengono unite. Ogni offerta che resta tiene la propria azienda: per Max Mara è la riga del radar, "Max Mara Fashion Group".
- **Fusione:** resta manuale (`hunt_ops.merge_duplicate_job_urls(true)`), con il registro e il ritorno indietro del 21/12. Candidature, dossier, abbinamenti, feedback, collegamenti alle sorgenti, osservazioni e ripubblicazioni passano alla riga che resta. Quando la stessa persona è collegata a entrambe le righe, la copia rimane sul doppione e viene salvata intera nel registro.
- **`hunt-ats-board-scan`:** prima di creare un'offerta cerca il link normalizzato, così il doppione non ricompare. La regola JavaScript è identica in quattro funzioni e un test lo verifica.

Simulazione locale (PostgreSQL 16, `v2/supabase/tests/job_url_merge/run.sh`, eseguita anche nella CI):
- con la regola del 21/12 il piano è vuoto;
- dopo la migrazione cambia solo `canonical_apply_url`: metadata, date, stato e `updated_at` restano identici e le tabelle collegate non si muovono. La seconda esecuzione non riscrive niente;
- il piano trova Max Mara (coppia dichiarata) e Frette (stessa azienda). Un annuncio uguale sotto due aziende non dichiarate resta separato e viene segnalato;
- la fusione non cancella righe e sposta candidature, dossier e link;
- import successivi:
  - la scansione ritrova il suo link sulla riga che resta;
  - il radar riscrive la propria riga senza doppioni;
  - uno scanner che prova a riattivare un doppione viene fermato dalla guardia;
  - una nuova riga con il titolo nell'indirizzo viene vista subito dal piano;
- il ritorno indietro rende le 8 tabelle identiche a prima (impronta md5), e ripeterlo non fa niente;
- su una copia delle 84 righe reali, con identificativi delle persone anonimi e conservata solo in locale, il piano trova 42 coppie. Fusione e ritorno indietro superano tutte le verifiche.

Produzione, letture del 28/12:
- la regola nuova cambierebbe il link normalizzato di 705 righe SmartRecruiters su 2.886;
- tra le righe attive troverebbe esattamente 42 gruppi di 2;
- dalla colonna dipende solo il suo indice;
- PostgreSQL 17.11.

**Eseguito il 28/12/2026** su autorizzazione dell'utente:
- migrazione applicata con il file identico a quello della PR #346 (sha256 `b0adce7d…9835`);
- subito dopo: piano 42 (Frette <- Frette 8, Max Mara Fashion Group <- Max Mara 34, la riga che resta è sempre quella del radar), doppioni tra aziende diverse 0, colonna ricalcolata su tutte le righe, indice presente;
- fusione `918b8e3f-56c4-4794-a9c4-c29b2852c8bc`: 42 copie chiuse con `merged_into`, 42 offerte rimaste attive, aziende invariate, 42 collegamenti alla sorgente spostati, nessuna candidatura, dossier o abbinamento da spostare, nessun riferimento rimasto sulle copie chiuse; piano tornato a 0, nessun allarme, cron invariati;
- `hunt-ats-board-scan` pubblicata come versione 16, dal commit `597ce069`;
- verificato il 29/12 alle 00:58 UTC: 7 giri della scansione v16 riusciti (138-382 kB, come prima), nessuna nuova riga doppia; import del Radar delle 14:52 e 20:52 riusciti (1,71 e 1,73 MB), nessuna chiusura in massa (1.113 offerte SmartRecruiters del radar attive); piano 0; i 42 doppioni restano chiusi.

Procedura seguita:
1. applicare la migrazione;
2. controllare che il piano dia 42 righe e che `job_url_cross_company_duplicates()` sia vuoto;
3. eseguire `hunt_ops.merge_duplicate_job_urls(true)` e salvare il `run_id`;
4. pubblicare `hunt-ats-board-scan` dal commit `597ce069`;
5. dopo il giro successivo della scansione e dell'import, controllare che il piano sia 0.

Rischi:
- per qualche secondo la tabella `jobs` è bloccata mentre viene riscritta (13.125 righe);
- fra il passo 1 e il passo 4 una nuova offerta SmartRecruiters può ancora entrare doppia, ma il piano la vede;
- il ritorno indietro va fatto in quest'ordine:
  1. `hunt_ops.rollback_job_url_merge(<run_id>)`;
  2. riapplicare la funzione e il piano di `20261221120000`;
  3. ricreare la colonna.

**H&M Chambourcy (744000168475664), solo documentato.** Il 28/12 alle 14:43 UTC l'API pubblica ufficiale SmartRecruiters (`api.smartrecruiters.com/v1/companies/HMGroup/postings/744000168475664`) risponde `active=false`. L'annuncio è "Vendeurs (f/h) - CDI 25h - Chambourcy", REF135547S, pubblicato il 22/12. Cercando "Chambourcy" non c'è nessun annuncio attivo con lo stesso nome. In HUNT è la riga `dd6d1320-80e4-4df2-9cc3-1344ded88a50` del radar: attiva, verificata l'ultima volta il 23/12, senza candidature né abbinamenti. Il radar pubblico la mostra ancora perché tiene gli annunci fino a 7 giorni dopo l'ultima verifica. Dovrebbe toglierla da solo dopo il 30/12 alle 12:38 UTC, e l'import la chiuderebbe al giro successivo. Non modificata.

## Proposta di decisione

Dedotta dalle evidenze. La decisione è dell'utente.

- **GO sui consumi e sulla stabilità.** Sei giorni completi sotto 60 MiB, telemetria affidabile dopo la correzione, import del Radar v6 riuscito, nessuna sospensione.
- **Restano da fare prima di aumentare la frequenza degli scanner:**
  1. una mattina senza allarme `telemetry_untrusted` (la prima utile è il 29/12, 06:00-07:30 UTC);
  2. almeno un valore reale di Uncached Egress dalla pagina Usage;
  3. la fusione dei 42 doppioni SmartRecruiters.
- Gli scanner restano al livello attuale e i backup reali restano spenti.

## Chiusura formale della settimana 1 (29/12/2026)

- **Consumi:** 7 giorni su 7 sotto la soglia interna di 60 MiB di traffico misurato delle funzioni (22-28/12, fra 41,1 e 53,1 MiB).
- **Egress ufficiale** letto dall'utente nel pannello Supabase: **0,722 GB** per il ciclo dall'08/12, cioè il 14 % dei 5 GB del piano Free. Alla stessa data la stima del monitor era 1,54 GB: è prudente di circa 2 volte. Il valore non è scritto in `hunt_ops.observed_egress`. Quella tabella accetta solo valori giornalieri, e un totale di ciclo registrato come un solo giorno alzerebbe di circa 12 volte il fattore di calibrazione (`egress_calibration`). Serve una piccola modifica per salvare il totale del ciclo, da proporre all'utente.
- **Telemetria del 29/12, mattina:** nessuna issue `telemetry_untrusted` aperta dal monitor. I controlli delle 02:28 e delle 07:37 UTC sono riusciti senza allarmi. L'ultima issue del monitor, #349, riguardava il radar fermo e si è chiusa alle 06:58. **Ricalcolo nel database (29/12, 15:03 UTC, sola lettura): positivo.** `hunt_ops.function_telemetry` dà tutte le funzioni affidabili alle 05:10, 05:40, 06:00, 06:15, 06:30, 06:45, 07:00, 07:15 e 07:30. `compute_alert` alle 06:20 e alle 07:20: `ok`, nessun allarme, livello `minimal`. Dalle 05:00 alle 08:00 nessun giro di pg_cron fallito su 53, e nessun giro vuoto nella giornata. `hunt-brand-website-repair` (05:36) e `hunt-push-notify` (17:31, 07:31, 11:31) hanno girato e sono stati misurati. La funzione in produzione è quella della migrazione `20261228100000` (md5 `24b26cb0cb454dcc8d147246197651f9`). Nessuna modifica a database, cron o soglie.
- **Doppioni:** i 42 doppioni SmartRecruiters sono uniti e verificati dopo la fusione.

Esito: **settimana 1 chiusa** per consumi, stabilità, telemetria e doppioni.
