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
