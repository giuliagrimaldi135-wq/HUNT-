# Fusione dei doppioni: simulazione e piano di ritorno indietro (21/12/2026)

Stato: **eseguita in produzione il 21/12/2026** dopo l'autorizzazione dell'utente, con le condizioni richieste (vedi "Esecuzione" in fondo). La prima parte del documento descrive la simulazione del 21/12 mattina.

## Cosa contiene il repository

| File | Cosa fa |
|---|---|
| `v2/supabase/sql/proposed/20261221_job_url_merge.sql` | Regola di normalizzazione, piano, fusione con registro, ritorno indietro. Non è in `migrations/` e nessun processo lo esegue. |
| `v2/supabase/tests/job_url_merge/schema.sql` | Copia fedele delle 8 tabelle coinvolte: colonne, chiavi, vincoli, `ON DELETE`, trigger su `jobs`. |
| `v2/supabase/tests/job_url_merge/synthetic.sql` | Casi limite: JobID diversi, maiuscole nel percorso, parametri di tracciamento, gruppi da 3, conflitti su match, candidature e dossier. |
| `v2/supabase/tests/job_url_merge/merge_checks.sql` | Verifiche comuni (elencate sotto). |
| `v2/supabase/tests/job_url_merge/run.sh` | Esegue tutto su un PostgreSQL locale. Con un file JSON come argomento ripete le verifiche sulla copia dei dati reali. |

La copia dei dati reali (180 offerte, 85 fonti, 408 osservazioni, 12 match, 2 feedback) resta fuori dal repository. La SQL è nella migrazione `v2/supabase/migrations/20261221120000_hunt_jobs_identity_guard.sql` (prima era una proposta in `v2/supabase/sql/proposed/`). Gli id delle persone sono stati sostituiti con un hash prima di uscire dal database.

## Perché 90 gruppi e non 92 gruppi con 171 righe

Il conteggio 92/171 del report del 20/12 usava una regola troppo aggressiva: metteva in minuscolo tutto il link e scartava tutti i parametri. Con quella regola `?JobID=1` e `?JobID=2` diventano lo stesso link, e due offerte diverse verrebbero unite.

La regola prudente (`public.hunt_canonical_apply_url`) cambia solo ciò che non distingue due offerte: schema e dominio in minuscolo, barre finali, frammento dopo `#`, parametri di tracciamento (`utm_*`, `gclid`, `fbclid`, `mc_cid`, `mc_eid`) e ordine dei parametri. Il percorso conserva maiuscole e minuscole; tutti gli altri parametri restano con nome e valore (`JobID`, `jobId`, `id`, `gh_jid`...).

Con questa regola le offerte attive doppie sono **90 gruppi da 2 righe: 180 righe, 90 da unire**. In tutti i 90 casi l'unica differenza è la barra finale; nessuno dei 180 link ha parametri.

## Risultato della simulazione sui dati reali

Sopravvive sempre la riga del radar (`hunt-radar-import-v1`): in tutti i 90 gruppi una riga viene dal radar e l'altra da uno scanner Supabase (`hunt-source-discovery-v3` 80, `-v1` 5, `hunt-successfactors-public-v1` 5).

| Dato | Righe |
|---|---|
| azienda diversa nei due doppioni (lo scanner assegna "Kering Eyewear" a offerte Gucci e "Kering" a offerte Kering Eyewear; la riga radar è corretta) | 16 |
| città diversa (la riga radar è più completa, per esempio "Aventura, FL" contro "Aventura") | 46 |
| descrizione vuota sulla riga radar, copiata dal doppione | 64 |
| codice annuncio (`requisition_id`) mancante sulla riga radar, copiato dal doppione | 90 |
| data di prima osservazione più vecchia sul doppione, copiata | 46 |
| data di pubblicazione diversa | 37 |
| fonti (`job_sources`) spostate sul sopravvissuto | 85 |
| osservazioni spostate | 408 |
| match spostati (la persona era collegata solo al doppione) | 2 |
| match rimasti sul doppione (la stessa persona aveva un match su entrambe le righe) | 1 |
| feedback spostati (i 2 feedback sono già sulle righe radar) | 0 |
| candidature, dossier, ripubblicazioni collegate | 0 |

Nessuna offerta viene cancellata. Il doppione passa a `closed_verified`, con `metadata.merged_into` (id del sopravvissuto), `merged_at`, `merge_reason` e `merge_run_id`.

### Date: prima osservazione e pubblicazione restano distinte

Su indicazione dell'utente la regola finale non assume che la data più vecchia sia quella giusta.
- **Prima osservazione** (`first_seen_at`): la più vecchia tra le due righe, perché è un fatto (quando HUNT ha visto l'offerta per la prima volta).
- **Pubblicazione** (`published_at`): resta quella della riga che sopravvive, che il radar rilegge a ogni giro dalla pagina ufficiale. Solo se manca si usa quella del doppione, e solo se ha una provenienza ufficiale (`date_posted_source` o `provider_date = posted`).
- **Provenienza:** in `metadata.merge_dates` restano entrambe le date di ogni coppia, con fonte e link.

Nelle 37 coppie con date diverse la data di pubblicazione non cambia.

## Verifiche automatiche

Ogni esecuzione di `run.sh` controlla, sui dati sintetici e sulla copia reale:

1. la simulazione (`merge_duplicate_job_urls(false)`) non cambia nessuna tabella: impronta md5 identica prima e dopo, registro vuoto;
2. dopo la fusione: nessuna riga cancellata o aggiunta in nessuna delle 8 tabelle; nessun doppione rimasto; ogni riga collegata esiste ancora, identica tranne `job_id`, e punta a un'offerta dello stesso gruppo; chi aveva un match o un dossier su una riga del gruppo lo ha sul sopravvissuto; i valori copiati vengono solo da righe dello stesso gruppo; azienda, città, link, titolo e le altre colonne non previste restano invariati; le offerte fuori dai gruppi non cambiano; il registro ha la riga completa "prima" di ogni doppione;
3. dopo il cron di pulizia, che ogni 5 minuti cancella i match delle offerte chiuse: ogni match è ancora in tabella oppure salvato per intero nel registro;
4. dopo il ritorno indietro: le 8 tabelle hanno di nuovo l'impronta md5 di prima, riga per riga; un secondo ritorno indietro non fa nulla.

Esito del 21/12/2026: tutte le verifiche superate sui casi sintetici e sui 90 gruppi reali. Per controllare che le verifiche non passino per caso ho rotto il codice apposta in 8 modi (percorso in minuscolo, JobID scartato, feedback cancellati, descrizione inventata, azienda presa dal doppione, sopravvissuto sbagliato, osservazioni o match non ripristinati): ogni volta il test si è fermato con l'errore giusto.

La CI (`hunt-v2-tests.yml`, job `sql`) esegue i casi sintetici a ogni modifica.

## Prima della fusione vanno corretti tre scanner

Ho letto il codice delle tre pipeline che scrivono in `jobs`. Se si applica solo la fusione, entro 6 ore torna indietro in parte:

- **`hunt-radar-import`** riscrive ogni 6 ore le proprie righe con quello che vede il radar: `published_at`, `first_seen_at` e `metadata` del sopravvissuto tornerebbero ai valori del radar e `merged_from` sparirebbe. La descrizione e il codice annuncio copiati restano, perché il radar non li scrive.
- **`hunt-source-discovery`** trova l'offerta tramite `job_sources`. Con le fonti spostate aggiornerebbe il sopravvissuto e gli rimetterebbe l'azienda sbagliata nei 16 casi Gucci/Kering. Con le fonti lasciate sul doppione lo riattiverebbe, e il doppione tornerebbe.
- **`hunt-successfactors-public`** cerca il link esatto con la barra: riattiverebbe il doppione nei suoi 5 casi.

Correzione necessaria, prima o insieme alla fusione: le tre funzioni cercano le offerte con il link normalizzato (stessa regola in TypeScript, con un test che confronta i risultati con la funzione SQL sugli stessi esempi); se un'offerta ha `merged_into` scrivono sul sopravvissuto; `hunt-source-discovery` non cambia l'azienda di una riga del radar; `hunt-radar-import` conserva `merged_from` e la data più vecchia. Questo richiede un deploy delle Edge Functions, quindi un'autorizzazione a parte.

## Piano di esecuzione e ritorno indietro

Ordine proposto, ogni passo solo con autorizzazione:

1. deploy delle tre funzioni corrette (punto precedente), con gli scanner fermi;
2. applicazione di `20261221_job_url_merge.sql`: crea funzioni e registro, non modifica righe;
3. `select * from hunt_ops.merge_duplicate_job_urls(false);` in produzione: deve restituire gli stessi 90 gruppi della simulazione;
4. `select * from hunt_ops.merge_duplicate_job_urls(true);` restituisce il `run_id` dell'esecuzione;
5. controlli: zero righe da `hunt_ops.job_url_merge_plan()`, conteggi delle 8 tabelle uguali a prima, 90 offerte con `merged_into`.

Ritorno indietro: `select hunt_ops.rollback_job_url_merge('<run_id>');`. Rimette i `job_id` originali di fonti, osservazioni, feedback, ripubblicazioni, match, candidature e dossier; ripristina le colonne di `jobs` toccate dalla fusione; reinserisce i match, le candidature e i dossier rimasti sui doppioni se il cron di pulizia li ha cancellati. Il registro non viene mai svuotato e segna `rolled_back_at`.

Limite: il ritorno indietro rimette lo stato del momento della fusione. Se dopo la fusione uno scanner ha aggiornato una di quelle colonne, quell'aggiornamento si perde e torna al giro successivo dello scanner.

## Esecuzione del 21/12/2026

Ordine seguito, con le verifiche fatte a ogni passo:

1. Migrazione `hunt_jobs_identity_guard` applicata. Il codice delle 7 funzioni in produzione coincide con quello testato (impronta md5 senza commenti); la colonna `canonical_apply_url` è calcolata su 10.821 offerte su 10.821; il piano trova 90 doppioni.
2. Guardia su `jobs` attiva: un trigger impedisce a qualsiasi scanner di cancellare quarantena e marcatori di fusione, di riattivare un doppione unito e di spostare in avanti la prima osservazione. I test locali ripetono le riscritture che gli scanner farebbero dopo la fusione (passo 2bis): nessun doppione torna.
3. Tre scanner corretti e pubblicati (radar-import v3, source-discovery v23, successfactors-public v11), verificati all'avvio.
4. Simulazione ripetuta sulla copia aggiornata: 90 coppie, tutte le verifiche superate, compreso il ritorno indietro con impronta identica.
5. Aziende: le 42 offerte che restano sul sito Kering hanno la maison che corrisponde a titolo e link (Gucci 13, Kering Eyewear 13, Kering 7, Bottega Veneta 4, Saint Laurent 2, Pomellato 2, Brioni 1). Gli errori di attribuzione (2 Gucci segnati Kering Eyewear, 12 Kering Eyewear e 2 Pomellato segnati Kering) erano tutti sulle righe doppie, ora chiuse.
6. Prova in produzione senza scritture: stesse 90 coppie della simulazione (impronta `ae0a198eb44732d8f6de64122c5f6514`), stessi conteggi.
7. Fusione: run `675955fe-ff12-4e14-83fd-c6d3d85c9eeb`.

Risultato verificato subito dopo:

| Controllo | Esito |
|---|---|
| righe in jobs, job_sources, job_observations, repost_events, user_job_matches, user_job_feedback, applications | 10.821 / 1.709 / 76.797 / 18 / 185 / 36 / 10, uguali a prima |
| offerte attive | da 7.315 a 7.225 (−90) |
| doppioni rimasti | 0 |
| doppioni chiusi con `merged_into` corretto | 90 su 90 |
| sopravvissuti attivi con `merged_from` e due `merge_dates` | 90 su 90 |
| azienda, link, città, titolo cambiati | 0 |
| fonti e osservazioni rimaste sui doppioni | 0 |
| date di pubblicazione cambiate | 0 |
| descrizioni mancanti sul sopravvissuto quando il doppione l'aveva | 0 |

Il link originale di ogni offerta, con i suoi identificativi, non è stato modificato: la normalizzazione serve solo per confrontare, la colonna `primary_apply_url` resta com'era.

Ritorno indietro, se servisse: `select hunt_ops.rollback_job_url_merge('675955fe-ff12-4e14-83fd-c6d3d85c9eeb');`. È lo stesso codice provato in locale sulla copia reale (impronta identica dopo il ritorno).
