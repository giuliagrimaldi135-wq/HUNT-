# Collaudo end-to-end di HUNT

Il runner apre HUNT in Chromium e verifica accesso, Opportunità, Dossier,
Brand da contattare, Fashion News, Candidature, Profilo e uscita.

## Modalità

| Modo | Quando | Cosa usa |
|---|---|---|
| `--mode=fake` (predefinito) | Sempre, anche in CI | Supabase simulato e dati sintetici. Prova con CV e senza CV, iscrizione, radar di riserva, navigazione desktop/mobile e risposte tardive fra due account. Le schermate di errore sono salvate **solo** in questa modalità. |
| `--mode=live` | Solo dopo autorizzazione esplicita e coordinamento con Claude | Sito ufficiale HUNT, due account di test già esistenti, con dati esclusivamente inventati. A: CV confermato e almeno un dossier disponibile (desktop); B: nessun CV (mobile). Non crea account, non carica CV, non salva candidature o lettere. |

```bash
node hunt2-preview/e2e/run-e2e.mjs --mode=fake
node --test hunt2-preview/e2e/live-read-only.test.mjs
```

## Gate obbligatorio per il live

Prima di qualsiasi prova reale, Giulia deve autorizzare la prova e Claude deve
confermare che i due account dedicati esistono, contengono esclusivamente dati
sintetici, hanno onboarding completato e che il consumo è sostenibile.
Questa procedura **non** autorizza creazione di utenti, migrazioni, deploy Edge,
invocazioni di funzioni o caricamento di dati. Non riutilizzare account di persone reali.

Configurare in un ambiente privato le variabili `HUNT_E2E_EMAIL`,
`HUNT_E2E_PASSWORD`, `HUNT_E2E_USER_ID` per il profilo A e
`HUNT_E2E_EMAIL_2`, `HUNT_E2E_PASSWORD_2`, `HUNT_E2E_USER_ID_2` per il
profilo B (ID Supabase dei due account di test). Solo dopo le verifiche di
autorizzazione, impostare `HUNT_E2E_TEST_ACCOUNTS_CONFIRMED=synthetic-only`.
Il runner rifiuta credenziali/ID mancanti o duplicati, un URL alternativo e
la variabile `HUNT_SHOT`. Non inserire mai credenziali nel repo, nei log o in chat.

```bash
node hunt2-preview/e2e/run-e2e.mjs --mode=live --out=/tmp/hunt-live-qa
```

Il runner live isola ciascun profilo in un nuovo contesto browser e consente
solo le risorse statiche del sito ufficiale/CDN, le GET/HEAD delle tabelle
consentite del progetto Supabase e le operazioni di sessione di autenticazione
(login, refresh, logout). Verifica l'identità di test restituita dal login,
il bearer della sessione e il filtro esplicito `user_id` per le letture delle
tabelle private. Blocca scritture, RPC, Edge Functions, Storage, signup,
WebSocket, worker di servizio e reindirizzamenti HTTP. Una richiesta bloccata
o un errore della guardia fa fallire il report. Il logout revoca la sessione
secondo il comportamento del client Supabase, quindi usare **solo** identità
di test dedicate.

Il report live contiene nomi generici dei controlli, esiti, tempi e contatori
aggregati della guardia; non include screenshot, URL delle richieste, token,
credenziali, testi del CV o messaggi di errore grezzi. Le prove saltate sono
distinte da quelle eseguite. Conservare il report in una posizione privata.

**Limiti:** questa è una protezione del collaudo browser e non una prova di
sicurezza/RLS completa o un test indipendente del backend. La verifica live
non può essere dichiarata riuscita finché non è stata realmente eseguita su
profili dedicati; eventuali blocchi legittimi devono essere analizzati, non
aggirati. La prova iniziale è limitata a due accessi (desktop A, mobile B);
le combinazioni incrociate e l'isolamento RLS vanno verificati separatamente.

Serve Playwright con Chromium (`npm install playwright@1.63.0` e
`npx playwright install chromium`). CI esegue esclusivamente il collaudo
simulato e i test della guardia, mai il live.
