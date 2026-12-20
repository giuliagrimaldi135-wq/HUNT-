# HUNT: analisi dello stato e piano verso il prodotto (20/12/2026)

Analisi fatta sul repository (main al 20/12/2026, dopo il commit 7a349ce), sul radar pubblico (`hunt2-preview/radar/jobs.json` delle 20:19 UTC) e sul database Supabase `dfiokxjfgqoboxckcuut` in sola lettura. Per ogni punto è indicato se l'ho **verificato** (dato letto o codice eseguito), se è una **deduzione** o se resta **da verificare**.

Frontend ufficiale: `hunt2-preview/`. `v2/web/` (Next.js) è un frontend alternativo e qui non è stato toccato.

## 1. Numeri di partenza (verificati)

| Voce | Valore |
|---|---|
| Utenti registrati | 3 (uno è l'account di prova) |
| CV caricati | 3 (bucket `cvs` privato) |
| Offerte nel database | 10.821 in totale; 7.315 attive (`active_verified` + `active_likely`) |
| Offerte nel radar pubblico | 6.293 |
| Aziende nel database | 377 |
| Dimensione del database | 139 MB su 500 MB del piano Free |
| Consumo stimato di egress nel ciclo 8/12-8/1 | 1,09 GB su 5 GB (stima interna di `hunt_ops`, non il dato reale della pagina Usage) |
| Funzioni Edge | 22 |
| Cron attivi | 20 |
| Test | 180 test Node, 86 test Python del radar, E2E simulato 34/34 |

## 2. Problemi trovati, in ordine di priorità

### P1. Annunci falsi di Alighieri ancora attivi (corretto nel codice, da verificare sui dati)

- **Cosa**: la fonte `sitemap_jsonld:Alighieri` era il sito di annunci generico jobs.co.uk. È stata disattivata il 20/12, ma i suoi annunci restavano: 462 in `jobs.json` e 472 attivi nel database (verificato).
- **Dove**: `hunt2-preview/radar/discover.py` (`career_origins`, `same_site`, `registered_root`) e `hunt2-preview/radar/refresh.py` (fonti con `enabled: false`).
- **Perché**: `registered_root("www.alighieri.co.uk")` restituiva `co.uk`, quindi la scoperta provava `https://jobs.co.uk` come «sottodominio carriere» del brand e `same_site` lo considerava suo. Inoltre `refresh.py` saltava le fonti disattivate ma ne teneva gli annunci fino a 7 giorni.
- **Soluzione (fatta, PR #218)**: suffissi di secondo livello riconosciuti (.co.uk, .com.au…); un sito carriere fuori dal dominio del brand è accettato solo se il JobPosting nomina il brand come datore di lavoro (`employer_is_brand`); gli annunci delle fonti disattivate escono subito. Test nuovi in `test_discover.py`.
- **Rischi**: un brand che usa un dominio carriere diverso e non scrive il proprio nome nel JobPosting non verrà più scoperto in automatico; si aggiunge a mano in `boards.json`.
- **Verifica**: al prossimo giro del radar `jobs.json` deve avere 0 annunci Alighieri; dopo l'import successivo (cron `hunt-radar-import-6h`) la query `jobs` attivi con azienda Alighieri deve dare 0. **Da verificare**.

### P2. Lo stesso annuncio entra due volte nel database

- **Cosa**: 92 gruppi di annunci attivi con lo stesso indirizzo, 171 righe in più (verificato). Esempio: «BOTTEGA VENETA EMEA HR Intern» inserito da `hunt-radar-import-v1` senza barra finale e da `hunt-source-discovery-v3` con la barra finale. Contando anche brand + titolo + città, i gruppi sono 396.
- **Dove**: due catene di raccolta separate scrivono nella tabella `jobs`: il radar GitHub (`hunt-radar-import`, 6.210 annunci attivi) e gli scanner Supabase (`hunt-ats-board-scan`, `hunt-source-discovery`, `hunt-successfactors-public`, circa 1.100 attivi). Ognuna normalizza l'indirizzo a modo suo.
- **Perché**: l'utente vede lo stesso annuncio due volte; gli abbinamenti e le notifiche si duplicano.
- **Soluzione proposta**: una sola funzione di normalizzazione dell'indirizzo (minuscole nell'host, niente barra finale, niente parametri di tracciamento), condivisa da `v2/supabase/shared` e da `refresh.py`; un indice unico su una colonna `canonical_url` generata; una migrazione che fonde i doppioni esistenti tenendo la riga più vecchia.
- **Rischi**: è una migrazione sul database di produzione: **serve la tua autorizzazione**. Prima va provata con `v2/supabase/tests/run_sql_tests.sh`.
- **Verifica**: la query sui gruppi con lo stesso indirizzo normalizzato deve dare 0.

### P3. Il controllo dei consumi ferma tutto a metà giornata

- **Cosa**: `hunt_ops.scan_control` è in stato `paused` dalle 15:09 UTC del 20/12 per «daily allowance reached» (tetto 100 MB al giorno). L'import delle 20:52 e i ricalcoli degli abbinamenti delle 15:43, 18:43 e 21:43 non sono partiti (verificato su `cron.job_run_details`).
- **Dove**: cron `hunt-quota-watchdog-30m`; stime per funzione in `scan_control.last_decision`.
- **Perché**: le offerte del database possono restare indietro di 12 ore rispetto al radar. I maggiori consumi stimati per giro sono `hunt-match-refresh` (7,6 MB), `hunt-radar-import` (4,0 MB) e `hunt-description-repair` (2,4 MB).
- **Soluzione proposta**: ridurre i dati letti invece di alzare il tetto. `hunt-match-refresh` legge tutte le offerte a ogni giro: dovrebbe leggere solo quelle cambiate dall'ultimo calcolo e solo le colonne usate. `hunt-radar-import` dovrebbe confrontare un'impronta di `jobs.json` e saltare se non è cambiato. Il cron `hunt-recommendations-cleanup-5m` gira 288 volte al giorno: può passare a ogni ora.
- **Rischi**: nessun costo; meno freschezza solo se il tetto resta raggiunto.
- **Verifica**: per 3 giorni di fila `scan_control` non deve passare a `paused` prima delle 23:00 UTC. Il dato reale dell'egress va letto ogni settimana nella pagina Usage di Supabase, perché `observed.days_recorded` è 0: oggi nessuno lo inserisce.

### P4. L'abbinamento distingue poco

- **Cosa**: i punteggi hanno solo 4 valori (72, 77, 82, 87) per l'utente con 165 abbinamenti, e uno solo (72) per gli altri due utenti (verificato). Il campo `gaps` è vuoto in tutti i casi controllati. «Assistant Manager, Amazon Merchandising» a New York riceve 77 per una persona che cerca uno stage. `model_version` nel database è `eligibility-v2`.
- **Dove**: `v2/supabase/functions/hunt-match-refresh/` (server); l'app riordina poi con `rank-fit.mjs`, `user-learning.mjs` e `member-preferences.mjs`.
- **Perché**: la percentuale mostrata («77% compatibilità stimata») sembra precisa ma non lo è; le differenze vere le fa l'ordinamento dell'app, che l'utente non vede.
- **Soluzione proposta**: (a) penalità esplicite e scritte in `gaps`: seniority oltre il livello dell'utente, città fuori dalle scelte, lingua richiesta non presente nel CV, settore da evitare; (b) togliere la percentuale dalla card finché la scala non distingue davvero, sostituendola con le 2 ragioni principali; (c) portare nel server le regole che oggi stanno solo nell'app (`requiresSeniorExperience`, `hiddenReason`), così notifiche e app dicono la stessa cosa.
- **Rischi**: cambia l'ordine delle offerte di tutti; da provare prima con `feed-audit.mjs` sui dati reali.
- **Verifica**: almeno 10 valori diversi di punteggio per un utente con più di 100 abbinamenti; nessun titolo con manager, director o senior tra i primi 20 per chi cerca uno stage; `gaps` non vuoto dove serve.

### P5. Il radar è sbilanciato su negozi e grandi catene

- **Cosa**: delle 6.293 offerte del radar, 3.107 sono in Retail & Retail Operations (in gran parte vendita in negozio) e 1.049 non hanno un'area. I primi brand per numero sono Sephora (766), H&M (733), Pandora (661), L'Oréal (651). Per paese: 1.882 negli Stati Uniti e 524 in Italia (verificato). Nelle aree di una persona che cerca uno stage a Milano, Roma, Firenze o Lugano arrivano circa 5 annunci al giorno, quasi tutti di vendita o beauty (verificato il 17/12).
- **Perché**: il prodotto si chiama ricerca nel lusso, ma i brand italiani del lusso pubblicano su sistemi chiusi (Workday, Oracle, ADP, Altamira) o non pubblicano online. Provati senza risultato 45 marchi italiani su SmartRecruiters e Lever e altre 150 combinazioni su Greenhouse, Lever e Ashby.
- **Soluzione proposta**: (a) lettori per i formati pubblici già usati da più brand (Altamira: fatto per Zegna; SuccessFactors: Prada, Tod's, Canali, Moncler); (b) avvisi email per paese invece che solo per il Regno Unito (oggi l'avviso BoF della casella HUNT ha `countrycode=GB`); (c) il canale «Brand da contattare» con email ufficiali per i brand che non pubblicano (27 email trovate finora su 208 siti).
- **Rischi**: nessun aggiramento di blocchi: i siti che bloccano i programmi restano fuori.
- **Verifica**: conteggio settimanale degli annunci attivi in Italia nelle aree non di negozio (Merchandising, Buying, Planning, E-commerce, Product).

### P6. Classificazione incompleta

- **Cosa**: nel radar 1.049 offerte senza area, 3.854 con livello «unspecified», 431 senza data di pubblicazione, 436 senza paese (verificato).
- **Dove**: `role_family` e `seniority` in `refresh.py`; le stesse regole sono riscritte negli scanner Supabase (`ats-role-family.mjs`) e nell'app (`preview-preference-policy.mjs`).
- **Perché**: un'offerta senza area non entra negli abbinamenti per area; tre copie delle stesse regole divergono nel tempo.
- **Soluzione proposta**: un solo file di regole (per esempio `v2/supabase/shared/roles.mjs`), letto anche da `refresh.py` tramite un file JSON generato; test con i 1.049 titoli oggi senza area come casi reali.
- **Verifica**: meno di 300 offerte senza area dopo il cambio.

### P7. Sicurezza: punti piccoli ma da chiudere

Verificato con gli advisor di Supabase e su `pg_policies`:

- RLS attiva su tutte le 34 tabelle `public`; tabelle personali (`user_cvs`, `applications`, `profiles`, `career_preferences`, `user_job_feedback`, `user_outreach_drafts`) leggibili solo dal proprietario; bucket `cvs` privato con cartella per utente. Questo è a posto.
- `public.hunt_egress_alert()` è `SECURITY DEFINER` ed eseguibile anche da chi non ha fatto l'accesso: espone lo stato interno dei consumi. Soluzione: revocare `EXECUTE` ad `anon`. Serve una migrazione: **chiedo autorizzazione**.
- «Leaked password protection» è spenta in Supabase Auth. Si attiva dal pannello; nel piano Free potrebbe non essere disponibile: **da verificare**, nessun costo da attivare senza tuo ok.
- 6 tabelle interne hanno RLS senza policy: corretto (le leggono solo le funzioni), nessuna azione.
- GitHub Pages pubblica tutta la radice del repository (`path: "."` in `pages.yml`), comprese `v2/` e `data/`. Il repository è già pubblico, quindi non c'è un'esposizione nuova; per un prodotto conviene pubblicare solo `hunt2-preview/` e `data/`.

### P8. Architettura e codice

- **Tre frontend**: radice (`app.js` e `index.html` della versione 1, 42 KB), `hunt2-preview/` (ufficiale, `app.js` 174 KB in 2.252 righe molto lunghe) e `v2/web/`. Rischio di confusione e di deploy sbagliati. Proposta: spostare la versione 1 in un archivio e far puntare la radice a `hunt2-preview/`, dopo tua conferma.
- **`hunt2-preview/app.js` è un unico file** con viste, dati e regole insieme. Le regole testabili sono già in moduli separati (`member-preferences.mjs`, `rank-fit.mjs`, `cover-letter.mjs`…). Proposta: estrarre una vista alla volta (Opportunità, Brand, Candidature, Profilo), ognuna coperta dall'E2E esistente.
- **Due catene di raccolta** (vedi P2): radar su GitHub senza costi Supabase e scanner Supabase che consumano egress. Proposta: tenere il radar GitHub come fonte unica per le bacheche leggibili e usare gli scanner Supabase solo per ciò che il radar non copre; da decidere insieme, perché tocca il prodotto.
- **Tabelle che crescono senza limite**: `job_observations` 38 MB (76.000 righe dall'8/11, circa 200 al giorno, tutte con il campo `raw`), `source_scan_runs` 11 MB. Proposta: tenere `raw` solo 30 giorni.

### P9. Esperienza d'uso (dalle prove con l'account di prova, 15-17/12)

Funziona da capo a fondo: registrazione, domande iniziali, caricamento e conferma del CV, offerte, dossier, lettera in italiano e in inglese con download Word, «Già candidata» e diario, Brand da contattare con «Ignora», Fashion News, notifiche. Restano:

- la percentuale di compatibilità poco credibile (P4);
- le offerte senza data compaiono come «rilevata», ma non è spiegato cosa vuol dire;
- nessuna spiegazione del perché un'offerta è nascosta, tranne nel conteggio del Profilo;
- notifiche sul telefono non provate su un dispositivo reale (**da verificare**).

## 3. Cosa manca per un SaaS vendibile

1. **Copertura credibile nel lusso italiano** (P5): senza Armani, Ferragamo, Chanel, Tiffany e le offerte LVMH complete (oggi solo quelle ritrovate con la ricerca web), la promessa non regge. Serve un piano di fonti per brand, con lo stato scritto (leggibile, bloccato, solo email).
2. **Un solo motore di abbinamento, spiegabile** (P4 e P6).
3. **Privacy e condizioni d'uso**: informativa, base giuridica per il trattamento dei CV, conservazione e cancellazione documentate, registro dei trattamenti. La cancellazione dell'account esiste (`hunt_delete_my_account`); va descritta all'utente.
4. **Piano Supabase**: con 3 utenti il Free regge a fatica (pausa giornaliera, P3). Con 100 utenti il calcolo degli abbinamenti per utente farà crescere i consumi in modo lineare: prima va ridotto (P3), poi si valuta il piano a pagamento. **Decisione tua, non presa**.
5. **Modello di ricavo**: abbonamento per chi cerca lavoro (dossier, lettere, Brand da contattare) e, più avanti, scuole di moda come clienti. Da validare con 10-20 utenti reali prima di scrivere altro codice per la vendita.
6. **Misure**: oggi non si misura quante offerte vengono aperte, salvate, candidate. Serve una tabella eventi minima, senza dati personali in chiaro, per sapere se HUNT è utile.

## 4. Piano operativo

| Settimana | Lavoro | Autorizzazione |
|---|---|---|
| 1 | Verificare P1 sui dati; ridurre le letture di `hunt-match-refresh` e `hunt-radar-import` (P3) | no per il codice; il deploy delle funzioni **richiede ok** |
| 1 | Cron di pulizia da ogni 5 minuti a ogni ora (P3) | **sì, cron di produzione** |
| 1 | Revoca di `hunt_egress_alert` ad `anon` (P7) | **sì, migrazione** |
| 2 | Normalizzazione unica degli indirizzi e fusione dei doppioni (P2) | **sì, migrazione** |
| 2-3 | Regole uniche per area e livello; penalità e `gaps` nel matcher; percentuale tolta dalla card (P4, P6) | no per il codice; il deploy della funzione **richiede ok** |
| 3 | Lettori SuccessFactors e Altamira per altri brand; avvisi email per Italia e Francia (P5) | no |
| 4 | Una sola radice pubblicata, archivio della versione 1, prime viste estratte da `app.js` (P8) | **sì, cambio di cosa è pubblicato** |
| 4+ | Privacy, condizioni, misure d'uso, prova con 10-20 utenti; poi decisione sul piano Supabase | **sì** |

## 5. Cosa ho cambiato oggi

- PR #217: 7 brand italiani nella scoperta automatica.
- PR #218: causa della falsa fonte Alighieri e uscita immediata degli annunci delle fonti disattivate (dettagli in P1). Unita con tutte le verifiche automatiche verdi; il giro del radar che la applica era in corso alla chiusura di questo documento.

Nessuna modifica al database, alle funzioni Edge o ai cron.
