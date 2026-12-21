# HUNT — incidente CPU matcher v29 (21/12/2026)

## Produzione: osservato in sola lettura
- Cron 15:43 e 18:43 UTC (16:43, 19:43 Italia): righe cron `succeeded`, **entrambe** risposte pg_net HTTP 546 WORKER_RESOURCE_LIMIT. Unified logs del matcher: Shutdown reason CPUTime, 15:43:18.905 e 18:43:12.705 UTC. Non è un 402 né un timeout delle descrizioni.
- `hunt_ops.match_refresh_state` fermo alle 12:43 UTC, engine match-engine-2026-12-20.1|eligibility-v2, 187 match / 5.827 offerte; ultima telemetria matcher 3.514.738 byte nelle 12:00 UTC. Versione 29 ACTIVE ma non ha completato il giro; guardia minimal, telemetry_untrusted/no_recent_observed_egress, quota non sospesa.
- Nessun full manuale; nessun deploy Edge né modifica DB/cron. Chiesto all'utente il permesso di ripristinare per ora v28 (#224, versione precedente funzionante), non eseguito senza autorizzazione. Coordinamento nel master. L'esatto hotspot sul server non è misurato: il log dimostra il limite CPU, non quale riga lo saturi.

## Candidato CPU: stessa qualità, meno lavoro
1. Le esclusioni indipendenti dal CV (città/modalità, area, seniority, preferenze, specialismi) precedono la scelta e i confronti CV; i controlli di esperienza/CV e le soglie restano identici. Nuovo contatore `cvSelections`, nessun dato personale.
2. Con una sola versione CV verificata non viene calcolato un ranking inutile tra versioni.
3. Regex stabili per requisiti anni/lingue invece di recompilarle per ogni clausola; skip rapido quando mancano del tutto unità di anni o nomi riconosciuti di lingue. Nessuna modifica alle etichette del corpus #246.
4. Motore candidato resta .5: cambiamenti prestazionali equivalenti, nessun ulteriore bump. Deploy eventuale unico, solo dopo autorizzazione/guardia. Nessun servizio a pagamento.

## Replay di capacità sintetico
Stesso handler vero, mock di Supabase, 5.827 offerte, 3 profili fittizi, 5 CV fittizi (anche multi-CV), 2 scenari con 40% e 100% descrizioni; prova fredda (analisi non preesistenti). Baseline **.5 staged di #246**, non runtime Supabase v29. Su Node locale 24.24.0 con shim:
| Descrizioni | CPU prima | CPU dopo | CV scelti / coppie considerate | Match prima/dopo | Identità di risultati |
|---|---:|---:|---:|---:|---|
| 40% | 3866 ms | 1703 ms | 660/7041 | 355/355 | digest identici |
| 100% | 7850 ms | 3156 ms | 1639/17481 | 881/881 | digest identici |

Digest di tutte le raccomandazioni (punteggi, motivi, gap) e di tutte le analisi hard requirements coincidono per entrambi i carichi. Il mock può essere più lento o più veloce di produzione (scritture in memoria, CPU/runtime diversi, testi sintetici); **non è una garanzia di stare nel limite Supabase né una misura di egress**. 111 test unitari verdi; 53/53 casi applicabili del holdout già verificati dopo la prima modifica e rieseguiti in CI anche con il contatore. CI Deno verifica soprattutto identità dei digest e che le selezioni CV siano minoranza, non una soglia di timing fragile. Dati `holdout/capacity-results.json`.

## Gate prima della dichiarazione "risolto"
- CI verde, approvazione di deploy, piano di ritorno alla versione funzionante, coordinamento con Claude per i consumi.
- Osservare il primo giro schedulato: HTTP 200, assenza CPUTime/546, stato con engine corretto e timestamp aggiornato, telemetria egress presente. Non avviare full manuale. Se ancora 546, mantenere/ripristinare versione funzionante con autorizzazione e progettare valutazione resumable a blocchi; non restringere arbitrariamente il bacino né aumentare cron senza valutazione del budget.
