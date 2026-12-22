# Matcher .6 — scheda di decisione prima e dopo una prova in produzione

**Solo lettura e valutazione offline; nessuna connessione, invocazione, modifica a DB/cron, pubblicazione o rollback.** Non è un sistema di autorizzazione. Il risultato migliore del preflight è `READY_FOR_EXPLICIT_APPROVAL`, non GO al deploy. La prova reale e l'eventuale ripristino richiedono l'autorizzazione specifica di Giulia e il coordinamento con Claude. Il monitor esistente e la sua competenza sul budget restano invariati.

## Prima della prova

1. Il candidato è ancorato al merge #262 e ai 10 blob di codice in `release-manifest.json`; il motore completo è `match-engine-2026-12-22.6|cv-evidence-v3`. La versione attiva v30 contiene la logica v28 del merge #224, engine `match-engine-2026-12-20.1|eligibility-v2`. Verificare anche la provenienza del pacchetto di rollback. Il checker ricalcola gli hash Git dei file locali: una modifica richiede aggiornamento motivato del manifesto e nuova CI/qualità, non disabilitare il test.
2. CI verde sul codice identico al manifesto (anche se il commit della PR è diverso dal merge). Conservare risultato del corpus: almeno 30 coppie applicabili, tutte superate e nessun critico, almeno 20 CV fittizi. La prova non garantisce qualità su CV non osservati.
3. Per gli ultimi due giri schedulati consecutivi del cron `43 */3 * * *`: correlare invio `cron.job_run_details`, propria risposta `net._http_response` (non confondere il solo succeeded con HTTP 200), log Edge v30 POST 200 e ricerca di Shutdown nel ristretto intervallo, telemetria del bucket della funzione e stato catturato dopo quel giro. Il checker attende 20 minuti dal momento schedulato, anche per la chiusura del bucket orario. HTTP 200 con `ok:true`, incremental e stateSaved:true richiede timestamp aggiornato; skipped/no_input_changed ha uno stato precedente, non deve fingere di averlo aggiornato. Un'impossibilità di ricostruire lo stato storico va lasciata come dato mancante: non si ricrea per supposizione.
4. Ultime 24 ore UTC *chiuse* della tabella `hunt_ops.function_usage_hourly`: sommare i byte, run, error_runs, empty_runs e contare bucket distinti. Verificare quota non sospesa e probe 200 recente, stato della guardia e egress ufficiale rispetto al budget complessivo. Segnare le revisioni come true solo dopo essere state realmente compiute. **La telemetria delle funzioni non è egress totale.**
5. Politica prudenziale proposta solo per questa prova: mantenere il target settimanale di **meno di 60 MB misurati/giorno** e riservare **25 MB** aggiuntivi per un singolo full (19,02 MB letture nella simulazione più margine di circa 6 MB, non un tetto garantito del runtime). Non sottrarre neppure il giro incrementale che sarebbe sostituito. Pertanto 46,28 + 25 = 71,28 MB previsti, non sufficienti. Non sospendere funzioni, alterare la guardia o chiedere upgrade per far passare il gate; rivedere la riserva con Claude alla luce di misure migliori e documentare qualsiasi modifica del criterio.
6. Coordinare una singola prova sul cron ordinario, nessun full manuale; avere il pacchetto v30 di ritorno verificato e il piano di ripristino concordato. Eventuali nuovi cambi di versione o altri deploy devono attendere.

## Dopo una prova autorizzata

Usare `phase:"trial"`: associarla a SHA candidato e versione Edge effettiva, ora del deploy, ultimo full prima del deploy, ordine dei due giri successivi. Primo giro: full atteso per `no_valid_state` (cambio engine, digest disponibili), stato salvato con engine e nuovo full_at, telemetria positiva entro riserva; secondo: normale incremental o skipped senza un secondo full. Stato e aggregati delle sole raccomandazioni: numero match, non attivi, righe con model_version diverso da cv-evidence-v3. Se i totali differiscono per chiusure concorrenti, registrare causa verificata (non leggere utenti/CV); la differenza non spiegata blocca. Quota e probe recenti. Se uno dei giri non completa o l'evidenza è insufficiente: `HOLD_AND_REVIEW_ROLLBACK`, fermare ulteriori modifiche e verificare/loggare, eventualmente chiedere il ripristino; il checker non lo esegue. Prima della scadenza del primo giro restituisce `SCHEDULED_TRIAL_PENDING`, dopo il primo buon giro restituisce `FIRST_FULL_VERIFIED_FOLLOWUP_PENDING`, dopo due `TWO_SCHEDULED_RUNS_VERIFIED`: nessuno dichiara pronto il SaaS.

## Settimana 1

Finestra distinta dalla prova del candidato: sette giorni UTC chiusi consecutivi *successivi* all'incidente del 21 dicembre, 24 bucket per giorno, misurati sotto 60 MB, egress ufficiale verificato sotto 100 MB (target generale del piano), zero pause di quota/402 e nessuna allerta senza spiegazione. Il primo intervallo completo possibile è 22–28 dicembre UTC, quindi **non prima del 29 dicembre alle 01:00 italiane**, anche se tutti i giorni riescono. Il 27/12 può chiudersi la parte qualità e iniziare lavoro della settimana 2 in parallelo; non si può anticipare artificialmente l'osservazione. Evidenze non disponibili restano incomplete. Il test non certifica disponibilità futura, autorizzazioni RLS, account reali o conformità commerciale.

## Uso

Nel checkout (Node, nessuna dipendenza aggiuntiva):

```sh
cd v2/supabase/functions/hunt-match-refresh
node --test release-gate/release-evidence.test.mjs
node release-gate/release-evidence.mjs release-gate/evidence-2026-12-22.json
```

L'esempio del 22/12 contiene solo aggregati e dati operativi già osservati in SELECT/log. Il risultato al momento della lettura è **BLOCKED** con tre motivi, sette giorni incompleti. È uno snapshot storico: dopo 30 minuti il checker aggiunge `observation_fresh`. Non sostituire i timestamp per farlo sembrare corrente; raccogliere un nuovo snapshot reale. Anche le prove trial richiedono evidenza fresca. I test illustrano gli schemi per le due fasi e simulano fallimenti, skip legittimo e assenza di dati. Il codice non interroga il database, non si autentica, non solleva il budget e non rende attendibili dichiarazioni non verificate inserite dall'operatore. Exit 2 per preflight bloccato o trial da rivedere, 0 per gli altri stati (mai "autorizzato").
