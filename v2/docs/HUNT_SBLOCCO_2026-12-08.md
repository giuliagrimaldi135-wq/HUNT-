# HUNT — Piano per lo sblocco di Supabase (8 dicembre 2026)

Preparato il 04/12/2026. Obiettivo: l'8/12 l'utente deve solo **guardare l'app**. Tutto ciò che si può preparare prima è già pronto; restano una sola approvazione e alcuni controlli.

## Cosa è già pronto

| Cosa | Stato |
|---|---|
| Migrazioni di protezione dei consumi (#66, #67) | **applicate in produzione il 24/11** (con autorizzazione) |
| 13 Edge Functions aggiornate | **pubblicate il 24/11** (con autorizzazione), non ancora verificate a runtime perché bloccate dal 402 |
| Watchdog e ripartenza graduale | automatici: dopo due controlli riusciti gli scanner ripartono in `economy`, poi `balanced` e `fast` solo se i consumi lo permettono |
| Allarme consumi | workflow `hunt-supabase-guard.yml` 4 volte al giorno: apre/chiude da solo l'issue «HUNT · protezione consumi Supabase» (#76) |
| Offerte senza database | radar pubblico (40 fonti ufficiali) aggiornato da solo ogni 6 ore, con tentativi di riserva; sito ripubblicato da solo dopo ogni giro |
| Opportunità con account il giorno dello sblocco | la sezione «Dalle fonti ufficiali del radar» mostra offerte per aree e città del profilo anche se le offerte del database sono scadute (PR #104) |
| Prova del percorso con account | `hunt2-preview/e2e/run-e2e.mjs`: 31/31 su dati finti, in CI a ogni modifica; versione reale in sola lettura nel workflow manuale `hunt-e2e-live.yml` |

## Cosa succede da solo l'8/12

1. Supabase rinnova la quota del ciclo (5 GB) e toglie il blocco 402. L'ora esatta la decide Supabase.
2. Il watchdog registra due controlli riusciti e riattiva gli scanner al livello `economy` (ATS ogni 15 minuti).
3. Il workflow di guardia, al primo giro dopo lo sblocco, aggiorna o chiude l'issue #76.
4. Le offerte del database tornano a essere riverificate; finché non lo sono, le card del radar pubblico riempiono la pagina Opportunità.

**Nessuno deve riavviare gli scanner a mano** (regola del §2).

## L'unica cosa che serve dall'utente prima dell'8/12 (5 minuti, facoltativa ma consigliata)

Un **account di prova** per il controllo automatico in sola lettura:

1. Sulla HUNT (`https://giuliagrimaldi135-wq.github.io/HUNT-/hunt2-preview/`), **dopo lo sblocco**, premi «Crea account» con un indirizzo email di prova (non quello personale) e completa onboarding e personalizzazione. Facoltativo: carica un CV finto, senza dati reali.
2. Su GitHub: repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Crea `HUNT_E2E_EMAIL` (l'email di prova) e `HUNT_E2E_PASSWORD` (la sua password). I segreti non sono visibili a nessuno, nemmeno a Claude.
3. Avvisa Claude: lancerà il workflow «HUNT E2E live (read-only)» e riferirà il risultato.

Senza account di prova, il controllo si fa a mano: accesso con il proprio account e giro delle sezioni.

## Controlli di Claude l'8/12 (sola lettura, nessuna modifica)

Con il connettore Supabase, solo query di lettura (già documentate in `HUNT_EGRESS_GUARD_2026-11-24.md`):

```sql
select suspended, last_http_status, consecutive_successes, resumed_at from hunt_ops.quota_control;
select current_level, level_since, ramp_started_at from hunt_ops.scan_control;
select hunt_ops.egress_status();
select function_name, sum(bytes) bytes, sum(runs) runs from hunt_ops.function_usage_hourly
 where bucket > now() - interval '24 hours' group by 1 order by 2 desc;
```

Cosa deve risultare:
- `quota_control.suspended = false` dopo lo sblocco, livello `economy` all'inizio;
- prime righe in `function_usage_hourly`: dimostrano che le 13 funzioni pubblicate il 24/11 girano (prima verifica a runtime);
- stima dei consumi sotto i **100 MB al giorno** (obiettivo della Fase 1).

Poi: prova end-to-end in sola lettura (se c'è l'account di prova) e registrazione dei risultati nel §12.

## Se qualcosa va storto

| Problema | Cosa fare |
|---|---|
| Nuovo 402 o consumi alti | nulla a mano: il watchdog sospende da solo; Claude legge lo stato e propone correzioni con una PR |
| Una funzione fallisce a runtime | rollback documentato nel §6 (ripubblicare il file d'avvio al commit `1e59482…`), **solo con autorizzazione** |
| Feed con account vuoto | normale nelle prime ore: le card del radar pubblico restano visibili; le offerte del database tornano dopo la riverifica |
| Prova end-to-end fallita | schermate dei passi falliti nell'artefatto del workflow (3 giorni); Claude corregge con una PR |

## Cosa resta una decisione dell'utente

- Tenere o togliere il pulsante «Esplora le opportunità senza account» dalla pagina di accesso.
- Qualsiasi servizio a pagamento (Supabase Pro, chiave OpenAI): mai senza consenso.
