# HUNT — Settimana 1: verifica parziale del 28 dicembre 2026 (UTC)

**Stato: NO-GO alla chiusura ufficiale.** Audit di sola lettura eseguito durante il 28 dicembre; il giorno non è terminato. **Non** è una decisione definitiva sul periodo 22–28 dicembre. Riesaminare dal **29 dicembre UTC**.

## Fonte dei numeri

Letture aggregate in sola lettura del progetto Supabase `dfiokxjfgqoboxckcuut` tramite `hunt_ops.function_usage_hourly`, `hunt_ops.scan_control`, `hunt_ops.quota_control`, `hunt_ops.observed_egress`, snapshot qualità `public.hunt_quality_snapshots` e aggregati `public.jobs`. Nessun CV, dato identificativo, token o candidatura letto. I risultati di queste query rappresentano il momento del controllo, non un valore live aggiornato automaticamente.

| Giorno UTC | Traffico misurato funzioni, MiB | Giri | Errori funzioni | Ore con campioni | Sotto 60 MiB? |
| --- | ---: | ---: | ---: | ---: | --- |
| 22/12 | 41,07 | 84 | 0 | 24 | sì |
| 23/12 | 50,80 | 82 | 1 | 24 | sì (con errore) |
| 24/12 | 52,83 | 81 | 0 | 24 | sì |
| 25/12 | 53,07 | 81 | 0 | 24 | sì |
| 26/12 | 52,69 | 82 | 0 | 24 | sì |
| 27/12 | 51,65 | 82 | 0 | 24 | sì |
| 28/12 | 10,49 | 24 | 0 | **6** | **parziale** |

**Attenzione:** byte registrati dalle funzioni != Supabase Uncached Egress totale della pagina Usage; il budget di prodotto di 60 MiB/giorno non implica automaticamente che la quota di 5 GB sia rispettata. In `hunt_ops.observed_egress` **nessuna riga per 22–28 dicembre**: il confronto con l'egress ufficiale è **non verificato**. Nessuna stima deve essere descritta come dato ufficiale.

## Verifiche ulteriori

- `hunt_ops.quota_control`: `suspended=false`, ultimo probe HTTP `200`, ultimo controllo **28/12 05:09 UTC**.
- `hunt_ops.scan_control`: livello `minimal`, **alert `telemetry_untrusted`** e informazione `no_recent_observed_egress` al controllo delle 05:09 UTC. Telemetria non affidabile specifica per `hunt-brand-website-repair` (`too_few_runs`, `missing_runs_vs_cron`); non dichiarare assenza di allarmi.
- Ultimo snapshot qualità **28/12 04:28 UTC**: 6.567 offerte attive in DB (6.546 `active_verified`, 21 `active_likely`); 906 offerte fresche/azionabili secondo il controllo aggregato, 271 verifiche oltre 7 giorni, 28 fonti degradate, 33 duplicati ATS condivisi attivi, 0 URL ufficiali ripetuti e 0 suggerimenti senior impropri ai profili junior. 1.592 offerte attive con descrizione ≥250 caratteri (SQL aggregato). Il Radar **pubblico** è una fonte distinta, non confrontare direttamente questi conteggi.
- Alighieri: **0 offerte attive** nelle due categorie attive del database.
- Matcher: engine di produzione nell'ultimo stato `match-engine-2026-12-20.1|eligibility-v2`; ultimo salvataggio **28/12 03:43 UTC**. La candidata .6 è congelata, la .7-Ticino è staged: **nessun ricalcolo/deploy** autorizzato in questo audit.
- Funzione `hunt-radar-import` v5 ACTIVE: il codice con retry delle letture (PR #316) è unito, ma non risultava pubblicato alla verifica. Non trasformare questa difformità in un deploy non pianificato.
- Backup utente cifrato (PR #308/#309): codice e test su dati fittizi esistono, **backup reali non attivi**; servono chiavi private e configurazione del proprietario. Non generare/gestire chiavi private in CI o chat.

## Gate per il 29 dicembre

1. Misurare tutte le **24 ore del 28 dicembre**, confermare ogni giorno ≤60 MiB di traffico delle funzioni, assenza di sospensione e investigare il singolo `error_run` del 23/12.
2. Ricavare la misura **ufficiale di Uncached Egress** dall'Usage Supabase o da altra fonte verificabile, non inventarla se la tabella `observed_egress` è vuota.
3. Verificare e risolvere la causa dell'allerta `telemetry_untrusted` per `hunt-brand-website-repair`; non disattivare gli allarmi solo per avere un verde.
4. Verificare i giri pubblicati del Radar e il loro SLA (<6h), incluso il problema di GitHub Actions schedule saltate e la fonte Moncler (#285). Non aumentare frequenza se non è stata misurata la riserva di budget.
5. Esaminare 271 offerte con verifica oltre 7 giorni, 28 fonti degradate e 33 duplicati ATS attivi; distinguere quanto già correttamente quarantinato dal materiale che giunge agli utenti.
6. Mantenere matcher .6/.7, migrazioni telemetria e backup reali fuori produzione fino a preflight/approvazioni appropriate.

## Decisione

**NO-GO temporaneo per chiusura della settimana 1 e lancio commerciale**: 6/7 giorni misurati sotto il limite delle funzioni, ma il settimo è incompleto; mancano la misura ufficiale egress e gli ultimi controlli di affidabilità. Non è un fallimento totale del progetto: si sono verificate condizioni positive significative, documentate qui. Nessuna variazione alla produzione, ai cron, al matcher o ai segreti eseguita da questo audit.

## Aggiornamento indipendente ChatGPT — 28 dicembre 2026, 14:30 UTC

Nuova verifica aggregata **read-only**, successiva alle correzioni Claude #333/#339 e alla distribuzione v6 dell'import. Conserviamo i valori dell'audit originario sopra come **istantanea storica**, non come dati attuali.

| Giorno UTC | Misura funzioni in MiB | Ore misurate | Errori |
| --- | ---: | ---: | ---: |
| 22/12 | 41,07 | 24/24 | 0 |
| 23/12 | 50,80 | 24/24 | 1 (`hunt-radar-import`, 02 UTC, correzione v6 successiva) |
| 24/12 | 52,83 | 24/24 | 0 |
| 25/12 | 53,07 | 24/24 | 0 |
| 26/12 | 52,69 | 24/24 | 0 |
| 27/12 | 51,65 | 24/24 | 0 |
| 28/12 | **34,04** | **15/24** | 0 |

- In produzione `hunt_ops.scan_control` alle **14:09 UTC**: `alert.ok=true`, `alerts=[]`, livello `minimal`. Correzione della telemetria dichiarata provata da Claude su orari con precedenti falsi allarmi; la verifica con cron in tempo reale delle **06:00–07:30 UTC del 29/12** non è ancora avvenuta.
- `hunt_ops.quota_control`: `suspended=false`, HTTP 200, controllo 14:09 UTC.
- `hunt_ops.observed_egress`: ancora **0 righe in totale**, quindi **nessuna verifica diretta** del valore ufficiale `Uncached Egress` della pagina Usage. La stima del ciclo non sostituisce quel dato.
- Snapshot qualità **14:28 UTC**: 6.339 offerte attive DB, 897 fresche/azionabili, 203 oltre 7 giorni senza verifica, 28 fonti degradate, 33 duplicati ATS condivisi attivi. Il controllo più approfondito di Claude conta **42 coppie SmartRecruiters** per numero posizione: sono un criterio diverso dal conteggio aggregato 33 e non va trattato come contraddizione automaticamente.
- Il 28/12 rimane **parziale per definizione** fino alla chiusura UTC, indipendentemente dall'ottimo andamento delle prime 15 ore.

### Decisione disponibile adesso

**GO provvisorio per la traiettoria dei consumi misurati**, perché 6/6 giorni completi rispettano il target; **NON ancora GO definitivo per chiudere la settimana e aumentare lo scanning**. Restano: 24/24 ore 28/12, campione ufficiale Uncached Egress, prova al prossimo controllo del monitor reale e validazione della migrazione dei 42 gruppi ATS prima di qualunque applicazione. Il rilascio commerciale e l'attivazione dei backup sono *un gate distinto*, non conseguiti da questo audit.

Nessuna scrittura database, cambio cron, deploy Edge o modifica a dati utenti in questo aggiornamento.

## Chiusura del periodo UTC — rilevazione del 29/12/2026 alle 01:02 UTC

L'ultima giornata, **28/12**, è conclusa e ora possiede 24 ore misurate:

| Giorno UTC | MiB attribuiti alle funzioni | Ore | Errori |
| --- | ---: | ---: | ---: |
| 22/12 | 41,07 | 24 | 0 |
| 23/12 | 50,80 | 24 | 1 (`hunt-radar-import` prima della release v6) |
| 24/12 | 52,83 | 24 | 0 |
| 25/12 | 53,07 | 24 | 0 |
| 26/12 | 52,69 | 24 | 0 |
| 27/12 | 51,65 | 24 | 0 |
| 28/12 | **49,38** | **24** | **0** |

**Gate misurazione funzione: SUPERATO, 7/7 giorni sotto 60 MiB.** Non confondere con l'indicatore di fatturazione Supabase `Uncached Egress`.

Il controllo Supabase delle 00:39 UTC del 29/12 riporta `scan_control.current_level=minimal`, `alert.ok=true`, `alerts=[]`, `quota_control.suspended=false` e ultimo probe HTTP 200. La tabella `hunt_ops.observed_egress` resta vuota (0 campioni), perciò nessuna verifica diretta dei byte ufficiali Uncached Egress è disponibile.

Lo snapshot qualità delle 00:28 UTC riporta **0 duplicati ATS condivisi attivi**, **6.300 offerte attive** e **249 offerte oltre sette giorni senza verifica** (dato dinamico diverso dai 203 del pomeriggio precedente). La verifica dettagliata Claude del 29/12 00:58 UTC conferma sette giri riusciti del `hunt-ats-board-scan` v16, nessun nuovo SmartRecruiters doppio, zero righe nel piano di fusione, 42 vecchie copie ancora chiuse e 42 originali attivi, import Radar regolari senza chiusura di massa (1.113 offerte SmartRecruiters ancora attive nel radar).

**Decisione circoscritta:** GO tecnico sui gate dei consumi misurati, scanner in regime corrente e duplicati SmartRecruiters. **Non ancora via libera all'aumento della frequenza, al lancio commerciale o ai backup reali**. Il controllo di affidabilità nella finestra reale del **29/12 06:00–07:30 UTC** e una misura ufficiale `Uncached Egress` dal pannello Usage restano aperti; non considerarli automaticamente superati.

Questa è solo documentazione verificata in sola lettura, senza mutazioni del database o dei cron.
