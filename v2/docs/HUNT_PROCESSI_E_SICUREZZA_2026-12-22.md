## Inventario dei processi automatici, consumi e verifica di sicurezza (22/12/2026)

Controlli in sola lettura del 22/12/2026, tra le 21:30 e le 23:00 UTC: tabelle `cron.job` e `cron.job_run_details`, `hunt_ops.function_usage_hourly`, l'elenco dei workflow GitHub con i loro giri dal 15/12, gli avvisi di sicurezza di Supabase, le regole RLS e i log di Supabase. Nessuna modifica a cron, permessi, database o matcher.

### Processi su Supabase (pg_cron)

Tutti i 20 processi sono attivi. Nessun giro fallito negli ultimi 7 giorni. I nomi riportano la frequenza originale («-5m», «-30m»), ma l'orario reale lo decide il controllo dei consumi (`hunt_ops.scan_levels`, livello minimal dal 21/12). MB = byte delle risposte API lette dalla funzione nei 7 giorni fino al 22/12 alle 22:00 UTC (`function_usage_hourly`).

| Processo | Orario (UTC) | Tipo | MB in 7 giorni | Giri in 7 giorni | Area |
|---|---|---|---|---|---|
| hunt-match-refresh-5m | 43 */3 | Edge Function | 360,21 | 56 | ChatGPT (matching) |
| hunt-radar-import-6h | 52 2,8,14,20 | Edge Function | 87,43 | 28 | Claude |
| hunt-description-repair-30m | 35 */8 | Edge Function | 37,60 | 21 | Claude |
| hunt-ats-board-scan-5m | 7 * | Edge Function | 27,61 | 154 | Claude |
| hunt-source-discovery-5m | 6 */4 | Edge Function | 4,55 | 37 | Claude |
| hunt-outreach-signals-6h | 43 1,7,13,19 | Edge Function | 4,17 | 27 | Claude (dati), ChatGPT (logica outreach) |
| hunt-ats-discovery-15m | 11 */8 | Edge Function | 3,97 | 20 | Claude |
| hunt-global-news-5m | 12 */12 | Edge Function | 1,62 | 14 | Claude |
| hunt-vacancy-monitor-10m | 17 */4 | Edge Function | 1,10 | 40 | Claude |
| hunt-news-source-sync-5m | 22 */12 | Edge Function | 1,02 | 14 | Claude |
| hunt-successfactors-public-10m | 4 */4 | Edge Function | 0,35 | 42 | Claude |
| hunt-brand-website-repair-30m | 36 5 | Edge Function | 0,07 | 7 | Claude |
| hunt-company-intelligence-5m | 14 */12 | Edge Function | 0,05 | 14 | Claude |
| hunt-intelligence-source-discovery-15m | 25 3 | Edge Function | 0,03 | 7 | Claude |
| hunt-fashion-brand-discovery-30m | 38 4 | Edge Function | 0,02 | 7 | Claude |
| hunt-push-notify | 31 7,11,17 | Edge Function | 0,00 | 20 | ChatGPT (notifiche) |
| hunt-quality-audit-hourly | 28 * | SQL nel database | non misurato | 24 al giorno | Claude |
| hunt-quota-watchdog-30m | 9,39 * | SQL (`hunt_ops.quota_watchdog`) | non misurato | 48 al giorno | Claude |
| hunt-recommendations-cleanup-5m | */5 * | SQL (cancella abbinamenti di offerte chiuse) | non misurato | 288 al giorno | ChatGPT (dati del matching) |
| hunt-world-coverage-audit-6h | 49 0,6,12,18 | SQL | non misurato | 4 al giorno | Claude |

Totale misurato in 7 giorni: 529,8 MB, di cui `hunt-match-refresh` 360,2 MB (68%). I processi SQL lavorano dentro il database e non producono egress verso l'esterno; il loro costo è solo CPU del database e non è misurato. Gli errori registrati (`error_runs`) sono 0 per tutte le funzioni.

### Processi su GitHub Actions

Il repository è pubblico, quindi i minuti di GitHub Actions non hanno costo. Nessuno di questi workflow chiama le API di Supabase, a parte il guardiano dei consumi (1 chiamata per giro). Giri dal 15/12 al 22/12:

| Workflow | Pianificazione | Giri | Esito | Nota |
|---|---|---|---|---|
| hunt-public-radar.yml | 47 * e 17 */6 (soglia di freschezza 5,5 ore) | 71 (49 programmati, 14 push, 8 manuali) | 69 riusciti, 0 falliti, 2 senza esito (annullati) | Radar pubblico; nessuna chiamata a Supabase |
| hunt-radar-discovery.yml | 23 5 | 9 | 9 riusciti | Scoperta di bacheche ufficiali |
| hunt-supabase-guard.yml | 41 */6 | 21 (18 programmati) | 21 riusciti | Monitor OIDC dei consumi |
| pages.yml | push e avvio manuale | 84 | 84 riusciti | Pubblicazione del sito |
| hunt-v2-tests.yml | PR e push | 100 | 100 riusciti | CI |
| hunt-radar.yml | */5 | 3 giri il 22/12 (GitHub salta quasi tutti i giri da 5 minuti) | riusciti | Vecchio scanner v1 (`scripts/scan_jobs.py`, `scan_news.py`), scrive `data/` |
| hunt-health.yml | 13 */3 | 3 giri il 22/12 | riusciti | Controlla la freschezza di `hunt-radar.yml` (lo scanner v1), non del radar pubblico |

Gli altri sei workflow (`hunt-e2e-live`, `hunt-preview-syntax`, `hunt-radar-diagnose`, `hunt-supabase-deploy`, `hunt-v2-web`, `push-test`) partono solo con push, PR o avvio manuale.

Punti aperti, nessuno con costi: `hunt-health.yml` sorveglia il vecchio scanner invece di `hunt-public-radar.yml`; i nomi dei cron non dicono più la frequenza reale; il guardiano dei consumi ha girato 2 volte il 22/12 invece di 4 (GitHub salta giri programmati).

### Sicurezza (sola lettura)

**Avvisi di Supabase** (`get_advisors`, sicurezza, 22/12 21:56 UTC):
- 6 tabelle interne con RLS attiva e nessuna regola (`ats_discovery_runs`, `hunt_ai_request_events`, `hunt_quality_snapshots`, `hunt_world_coverage_snapshots`, `intelligence_scan_runs`, `intelligence_sources`): nessun utente dell'app può leggerle, solo le funzioni del server. Livello INFO, va bene così.
- `public.hunt_egress_alert()` eseguibile da `anon` e `authenticated`: è il vecchio accesso del monitor, lasciato apposta come ripiego su richiesta dell'utente. Restituisce solo livello e codici di allerta. Revocarlo richiede l'autorizzazione dell'utente.
- `hunt_delete_my_account`, `hunt_save_push_subscription`: SECURITY DEFINER per utenti autenticati, usano `auth.uid()` e hanno `search_path` fissato; agiscono solo sull'account di chi le chiama. `hunt_vapid_public_key`: restituisce la chiave pubblica delle notifiche, pubblica per definizione.
- Protezione dalle password compromesse di Supabase Auth disattivata: decisione dell'utente (impostazione di Auth), non modificata.

**Dati personali.** Tutte le tabelle di `public` hanno RLS attiva (0 senza). Profili, CV, preferenze, personalizzazione, candidature, dossier, abbinamenti, feedback, iscrizioni alle notifiche e registro notifiche hanno regole «solo il proprietario» (`auth.uid() = user_id`). `anon` ha i permessi di tabella standard di Supabase, ma nessuna regola RLS glieli apre. Lo spazio `cvs` è privato: lettura, modifica e cancellazione solo del proprietario, caricamento solo nella cartella con il proprio id. La lettura aperta a tutti c'è solo su dati pubblici (aziende, fonti, offerte, notizie, `outreach_auto_signals` con brand, città e data).

**Monitor OIDC.** Gli ultimi 4 giri programmati di `hunt-supabase-guard.yml` (21/12 06:12 e 16:05, 22/12 00:58 e 14:32 UTC) hanno usato l'identità GitHub; il messaggio di ripiego sul vecchio accesso compare solo nel giro manuale del 21/12 alle 01:15 UTC, prima del deploy di `hunt-egress-status`. I log di Supabase confermano 2 POST a `hunt-egress-status` con risposta 200 il 22/12 (00:58 e 14:32 UTC), ciascuno seguito da una chiamata a `hunt_egress_alert` con la chiave di servizio (dal server), non con la chiave pubblica. Il giro delle 14:32 ha chiuso da solo la segnalazione dei consumi. Nelle 24 ore fino alle 23:00 UTC del 22/12 non risultano chiamate a `hunt_egress_alert` con la chiave pubblica.

### Revoca del vecchio accesso pubblico a `hunt_egress_alert` (22/12/2026, 22:16–22:22 UTC)

Autorizzata dall'utente il 22/12/2026. Controlli prima della revoca: nel repository la funzione è chiamata solo da `hunt-egress-status` (con la chiave di servizio, lato server) e dal ripiego in `hunt-supabase-guard.yml`; nessuna funzione, vista o processo pg_cron la richiama; l'app non la usa; nei log disponibili di Supabase (circa 24 ore) ci sono solo chiamate con la chiave di servizio; i 4 giri programmati del monitor dal 21/12 non hanno usato il ripiego.

Modifica: migrazione `20261223100000_hunt_egress_alert_private.sql`, che toglie `EXECUTE` a `public`, `anon` e `authenticated` e lo lascia a `service_role`. Il corpo della funzione non cambia. Nel workflow del monitor è stato tolto il ripiego con la chiave pubblica; restano 3 tentativi sullo stesso accesso OIDC per gli errori temporanei, e con 401, 403 o 404 la segnalazione non viene toccata.

Verifiche dopo la revoca: permessi `{postgres, service_role}`; una chiamata con la chiave pubblica riceve HTTP 401 «permission denied for function hunt_egress_alert»; il giro manuale del monitor 51185057895 (22:20 UTC) è riuscito con l'identità GitHub e i log Supabase mostrano `hunt-egress-status` 200 e `hunt_egress_alert` 200 con la chiave di servizio; gli avvisi di sicurezza di Supabase non segnalano più la funzione. Test: `egress_alert_private_test.sql` (SQL), 9 test del workflow del monitor. Dopo l'unione (PR #290) il giro manuale 51185927253 del nuovo workflow è riuscito al primo tentativo con l'identità GitHub.

### Proposte per le altre criticità (non applicate)

**1. Monitor dei consumi con giri saltati. Priorità alta. Applicata il 22/12/2026 su autorizzazione dell'utente (vedi §12).** Il 22/12 il workflow programmato `41 */6` doveva girare alle 00:41, 06:41, 12:41 e 18:41 UTC; ha girato alle 00:58 e alle 14:32. GitHub non garantisce i giri programmati, quindi tra due controlli possono passare fino a 14 ore. Rischio: un consumo anomalo, o un blocco 402, resta senza avviso per mezza giornata. Soluzione consigliata: alla fine di ogni giro del radar pubblico (9–10 al giorno, già affidabili) il workflow del radar avvia il monitor con `gh workflow run hunt-supabase-guard.yml`, come fa già per il sito. L'evento è `workflow_dispatch`, già accettato dalla funzione OIDC, quindi non cambiano né la funzione né i permessi; il monitor salta il controllo se l'ultimo giro riuscito ha meno di 3 ore. Costo stimato: al massimo 8 controlli al giorno, ciascuno una chiamata alla funzione e una lettura di poche centinaia di byte, quindi meno di 10 KB al giorno; nessun costo su GitHub.

**2. HUNT Health sorveglia il vecchio scanner. Priorità media. Applicata il 23/12/2026 su autorizzazione dell'utente (vedi §12).** `hunt-health.yml` considera il radar sano se `hunt-radar.yml` (scanner v1, `scripts/scan_jobs.py`) ha avuto un giro riuscito nelle ultime 6 ore; il radar pubblico usato dall'app (`hunt-public-radar.yml`, `jobs.json`) non è controllato. Controlla anche `https://hunt-nine-nu.vercel.app/` e la pagina `hunt2-preview` su GitHub Pages. Rischio: se il radar pubblico si ferma, HUNT Health resta verde; se si ferma il vecchio scanner apre un avviso per un componente secondario. Soluzione consigliata: controllare il `generated_at` di `hunt2-preview/radar/jobs.json` (avviso oltre 8 ore) e lo stato dell'ultimo giro di `hunt-public-radar.yml`; tenere il controllo di GitHub Pages; tenere il vecchio scanner solo come informazione e verificare se l'indirizzo Vercel serve ancora all'app ufficiale. Nessun costo e nessuna chiamata a Supabase.

**3. Protezione dalle password compromesse. Priorità bassa, con alternativa gratuita.** Secondo la documentazione di Supabase («Leaked password protection is available on the Pro Plan and above») la funzione richiede il piano Pro, a pagamento; il progetto è sul piano Free. Rischio: un utente può scegliere una password già trapelata altrove; oggi gli utenti sono 3 e l'app chiede almeno 8 caratteri. Soluzione consigliata senza costi: nelle impostazioni Auth di Supabase portare la lunghezza minima a 10 caratteri e richiedere lettere e cifre (modifica delle impostazioni, da autorizzare; gli utenti già registrati entrano ancora e ricevono l'avviso solo al cambio password). Da valutare con ChatGPT, che si occupa dell'app: un controllo nel browser con l'API pubblica Pwned Passwords, che riceve solo i primi 5 caratteri dell'hash della password. Il piano Pro va considerato solo insieme alle altre ragioni per passarci.
