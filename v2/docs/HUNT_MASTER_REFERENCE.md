# HUNT 2.0 — Documento di riferimento principale

> **Questo è il punto di partenza di ogni nuova sessione di lavoro.**
> Raccoglie visione, decisioni, architettura, stato reale, problemi e roadmap.
> I documenti datati in `v2/docs/` restano come archivio storico di dettaglio; in caso di conflitto vale questo file, poi il documento datato più recente.
>
> Repository pubblico: qui **non** vanno mai nomi, email, testi di CV, bozze personali, token o chiavi.
>
> Ultimo aggiornamento: **24 novembre 2026**, a cura del responsabile tecnico (Claude). Vedi il §12 "Registro delle sessioni".

---

## Indice
1. Visione e promessa del prodotto
2. Decisioni non negoziabili
3. Decisioni di design e UX già approvate (congelate)
4. Architettura: le tre applicazioni e il backend
5. Stato reale per area (World Radar, matching CV, dossier, candidature spontanee, Fashion News, multiutente)
6. Infrastruttura: GitHub, Supabase, Vercel, accessi
7. Problemi già risolti (cronologia)
8. Problemi aperti, in ordine di priorità
9. Test, monitoraggio, costi e recupero dagli errori
10. Roadmap verso un prodotto commercializzabile
11. Regole di lavoro e continuità
12. Registro delle sessioni
13. Glossario in parole semplici

---

## 1. Visione e promessa del prodotto

HUNT è un sistema personale di *career intelligence* per **Fashion & Luxury**: non un job board generico. Cerca molto in background e mostra poco, ma con priorità chiare, all'utente.

HUNT deve:
1. scoprire la parte più ampia possibile del mercato del lavoro pertinente (**World Radar** internazionale);
2. unire i duplicati in un'unica vacancy reale;
3. stimare con prove se una vacancy è attiva oggi;
4. capire il profilo reale di ogni utente: CV verificati, preferenze, esclusioni;
5. ordinare le opportunità per pertinenza personale e urgenza;
6. aiutare ad agire: dossier, CV consigliato, lettera ed email, contatti verificati, candidature, colloquio.

**Tre punteggi distinti, da non fondere mai in un numero unico:**
- **Match**: quanto il ruolo è adatto a *questa* persona;
- **Vacancy Confidence**: quanto è forte la prova che l'annuncio sia attivo (è una prova, non un verdetto "vero o falso");
- **Priority**: cosa conviene fare adesso.

**Esito chiave per l'utente:** entro 7 giorni trovare almeno un'opportunità pertinente, attiva e che da solo non avrebbe trovato o messo in priorità.

**Promessa onesta da usare verso l'esterno:** "Scandaglia il mercato in modo ampio, verifica ciò che può e ti dice ciò che conta." Mai promettere "tutto il web" o il 100% delle offerte.

**Obiettivo finale:** una piattaforma utile e **vendibile**, multiutente, con il design luxury editoriale già approvato e un funzionamento autosufficiente a costi sostenibili.

---

## 2. Decisioni non negoziabili

Provengono dalle richieste esplicite dell'utente tra l'8 e il 24 novembre 2026.

**Prodotto e dati**
1. **La HUNT originale è `hunt2-preview/`** (versione luxury approvata). Non va sostituita con l'app Next.js `v2/web/` né con un'altra app, senza una migrazione approvata esplicitamente.
2. **Mai inventare** competenze, esperienze, titoli di studio, livelli linguistici, risultati, requisiti, date di pubblicazione, contatti, email o vacancy.
3. **Una data di pubblicazione sconosciuta resta sconosciuta.** Se manca, si usa "Rilevata il …" (`first_seen_at`) e non "Pubblicata". La data di creazione di Lever (`createdAt`) va in `metadata.provider_creation_at` e non vale come data di pubblicazione.
4. **Freschezza dei suggerimenti personali:**
   - pubblicazione (o prima rilevazione, se la pubblicazione manca) entro 20×24 ore;
   - ultima verifica entro 7 giorni;
   - stato `active_verified` o `active_likely`;
   - descrizione di almeno 250 caratteri.
5. **Nessun ruolo senior o manager ai profili early-career** senza requisiti dimostrati. Un titolo esplicitamente "Senior" non è mai entry level.
6. **CV-first:** i requisiti reali dell'annuncio (anni, lingue, software, titolo di studio, seniority, città) vanno confrontati con i CV **confermati dall'utente**. Il testo OCR e le bozze AI non sono fatti confermati.
7. **Preferenze esplicite più forti di quelle dedotte:** se l'utente esclude "Sales Associate", HUNT non deve reimpararlo dai clic.
8. **Senza CV:** si mostrano solo stage/junior nelle aree dichiarate, senza falso punteggio di compatibilità e senza dossier che presuppongano esperienze. Le offerte fuori città vanno in "Da esplorare / Altre città".
9. **Preparare non significa essersi candidati.** Solo "Già candidata / Ho inviato" sposta l'offerta in Candidature. HUNT **non invia** email in automatico.
10. **Candidature spontanee** solo con evidenza pubblica datata (apertura, espansione, lancio, wholesale…). Se esiste una vacancy reale adatta, va proposta quella. Un'email generica dell'azienda non è un contatto HR. Mai indovinare nomi o formati email.
11. **Le news non sono vacancy.** Un articolo da solo non dimostra che un brand assuma.
12. **Social (Instagram, LinkedIn, TikTok):** un link al profilo ufficiale non equivale a leggere i post. Il monitoraggio automatico richiede permessi API ufficiali o una licenza; mai aggirare login o anti-bot.

**Privacy e sicurezza**

13. CV, bozze, candidature e dati personali restano dietro Auth, Storage privato e RLS. **Mai nel repository**, che è pubblico.
14. Chiavi e token solo nei *secret* dei servizi (Supabase, GitHub, Vercel). Mai in chat, nel codice o nel browser.

**Costi e produzione**

15. **Nessun servizio a pagamento** senza autorizzazione esplicita: upgrade Supabase Pro, chiave OpenAI, Vercel Pro, provider social.
16. **Nessuna modifica al database di produzione o deploy senza autorizzazione** dell'utente, comunicando prima esattamente cosa cambia.
17. **Non cancellare** CV, account, profili, candidature, bozze o offerte storiche. Si possono rimuovere solo dati calcolati, come i suggerimenti scaduti in `user_job_matches`.
18. **Non creare un secondo progetto Supabase** per aggirare la quota e non spostare dati privati altrove.

**Metodo di lavoro**

19. Lavorare su branch separati da `main`, eseguire i test e aprire pull request. **Il merge lo approva l'utente.**
20. Distinguere sempre tre livelli: (1) pianificato, (2) codice o cron esistente, (3) **verificato end-to-end**. Una CI verde non è un deploy riuscito; un cron "succeeded" non è una scansione riuscita.
21. Non dichiarare HUNT "pronta per la vendita" finché non sono superati i quality gate del §10.

---

## 3. Decisioni di design e UX già approvate (congelate)

Lo stile è **luxury editoriale**: avorio, toni caldi e charcoal, linee sottili, tipografia misurata. Niente card decorative ripetute, badge colorati, numerazioni 01/02/03, look "generato da AI" o dashboard tecniche nella navigazione utente.

**Navigazione HUNT 2.0** (`hunt2-preview`): Opportunità · Brand da contattare (su mobile "Brand") · Fashion News · Candidature · Profilo. Registri di brand e fonti e i dati diagnostici sono solo interni.

**Dossier dell'opportunità** — approvato e congelato il 10/11, versione 155:
- titolo **"Il ruolo, in sintesi"** con una spiegazione sostanziosa, naturale e basata sulla fonte (circa 90 parole), senza mansioni inventate;
- paragrafo separato "In relazione al tuo profilo";
- due azioni orizzontali "Attività e responsabilità" e "Requisiti";
- solo **3–4 requisiti professionali verificabili**, senza soft skill o giudizi sulla personalità;
- nessun confronto numerico sugli anni basato su stime;
- etichette "Presente nel CV", "Indicato nel CV", "Presente in parte", "Non indicato nel CV";
- sidebar con il testo esatto **"Il tuo dossier / Curriculum da utilizzare"** e **"HUNT propone la versione più pertinente. La scelta finale è tua."**, la scelta CV e un unico link all'annuncio ufficiale;
- fonte e ATS in piccolo in fondo.

**Profilo e CV Hub** — approvato e congelato:
- archivio CV a sinistra, area di lavoro a destra con riepilogo "Il tuo CV, in breve";
- azione **"Verifica i dati estratti"** per i CV non verificati e "Modifica i dati del CV" per quelli verificati, con salvataggio finale "Conferma e salva";
- possibilità di avere più CV, con uno principale e uno secondario, ed eliminarli (con conferma);
- il CV caricato non viene mai modificato.

**Brand da contattare** (candidature spontanee), versioni 162–171:
- elenco come righe editoriali, non come card di vacancy;
- cartella del brand con tre schede vere ed esclusive: **Il brand / La candidatura / News & fonti**;
- "Perché candidarti adesso" con movimento documentato, datato e linkato;
- "Che cosa valorizzare" con prove dai CV confermati, raggruppate per esperienza o progetto (layout della versione 171 approvato);
- email modificabile su fondo nero, contatto verificato su fondo beige;
- news e fonti in fondo;
- niente avvisi di "da verificare" scaricati sull'utente: HUNT verifica da sé i fatti di business.

**Cover letter: RIATTIVATA su richiesta dell'utente l'11/12** («vai fatta bene»; era in pausa dal 9/11). Nel dossier: «Prepara la lettera» → testo scritto nel browser (`cover-letter.mjs`, motore `letter-editorial.js`) solo con esperienze/progetti del CV confermato collegati alle attività dell'annuncio; modificabile, «Salva» esplicito in `user_job_dossiers`, «Copia», «Riscrivi da capo» con conferma; senza prove spiega il motivo. Note storiche sulla pausa:
- Il motore deterministico `letter-editorial.js` (v11) e la funzione `hunt-application-dossier` sono conservati.
- Nessun pulsante visibile finché l'utente non chiede di riattivarla.
- Quando riprenderà: mai sovrascrivere le modifiche dell'utente e salvataggio esplicito.

**Onboarding** (PR #58):
- nomi segnaposto "Mario / Rossi";
- città di lavoro distinte dalla disponibilità al trasferimento, con aggiunta libera;
- CV facoltativo; senza CV parte comunque il secondo questionario di personalizzazione.

**Regola generale:** non riprogettare parti approvate senza una richiesta nuova o un bug essenziale. **Mai sostituire un'implementazione con un mockup o un'immagine.**

---

## 4. Architettura: le tre applicazioni e il backend

| Parte | Percorso | Ruolo | Stato |
|---|---|---|---|
| **HUNT originale (prima versione)** | radice: `index.html`, `app.js`, `data/`, `scripts/` | Prototipo PWA personale: radar via GitHub Actions → JSON → GitHub Pages, push OneSignal | Attiva. Il workflow `hunt-radar.yml` gira ogni 5 minuti e fa commit dei soli dati cambiati |
| **HUNT 2.0 luxury (UFFICIALE)** | `hunt2-preview/` | App multiutente approvata: login Supabase, onboarding, opportunità, dossier, CV, Brand, Fashion News, Candidature | Pubblicata su GitHub Pages: `https://giuliagrimaldi135-wq.github.io/HUNT-/hunt2-preview/`. Oggi **non funziona** per il blocco quota di Supabase (§6) |
| Radar pubblico temporaneo | `hunt2-preview/radar/` | Elenco offerte senza login e senza Supabase, preferenze salvate solo nel browser | Attivo durante il blocco. **Non sostituisce** HUNT 2.0 |
| App Next.js | `v2/web/` | Frontend alternativo (Vercel) | **Non è la HUNT approvata.** Non usarla al posto di `hunt2-preview` |
| Motore Python | `v2/services/` | Modelli, normalizzazione, deduplica, confidence; test pytest | Libreria e test; il lavoro operativo è nelle Edge Functions |

### Backend Supabase (progetto "Hunt 2", ref `dfiokxjfgqoboxckcuut`)
- **Database PostgreSQL** (schema in `v2/database/schema.sql` più le migrazioni in `v2/supabase/migrations/`). Livelli:
  - **mercato globale**, condiviso: `companies`, `sources`, `jobs`, `job_sources`, `job_observations`, `repost_events`, `job_candidates`, `company_signals`, `world_news_items`, `world_news_sources`, `intelligence_sources`;
  - **personale**, privato con RLS: `profiles`, `career_preferences`, `user_personalization`, `user_cvs`, `user_job_matches`, `user_job_feedback`, `applications`, `user_job_dossiers`, `user_outreach_drafts`, `user_news_reads`;
  - **operativo**, privato: schema `hunt_ops` (watchdog quota, stato del matching, registro consumi), `hunt_quality_snapshots`, `hunt_world_coverage_snapshots`, `internal_runtime_secrets`.
- **Auth** Supabase; **Storage** privato `cvs` per i file CV.
- **Edge Functions** (`v2/supabase/functions/`):

| Funzione | Cosa fa | Cron (job pg_cron) |
|---|---|---|
| `hunt-ats-board-scan` | Legge le board ATS pubbliche (Lever, Greenhouse, Ashby, SmartRecruiters, Workable), crea e aggiorna le vacancy | `hunt-ats-board-scan-5m` |
| `hunt-source-discovery` | Pagine careers ufficiali: link, JSON-LD JobPosting, microdati SuccessFactors, coda `job_candidates` | `hunt-source-discovery-5m` |
| `hunt-successfactors-public` | Cataloghi SAP SuccessFactors (es. Prada Group) a rotazione | `hunt-successfactors-public-10m` |
| `hunt-vacancy-monitor` | Ricontrolla i link delle singole vacancy (chiusura confermata, repost) | `hunt-vacancy-monitor-10m` |
| `hunt-ats-discovery` | Scopre board ATS e pagine careers dai siti dei brand | `hunt-ats-discovery-15m` |
| `hunt-brand-website-repair` | Trova il sito ufficiale dei brand che ne sono privi | `hunt-brand-website-repair-30m` |
| `hunt-fashion-brand-discovery` | Scopre nuovi brand dalla directory FashionUnited | `hunt-fashion-brand-discovery-30m` |
| `hunt-description-repair` | Recupera descrizioni complete dalla pagina ufficiale | `hunt-description-repair-30m` |
| `hunt-match-refresh` | Matching personale CV ↔ offerte → `user_job_matches` | `hunt-match-refresh-5m` (oggi orario) |
| `hunt-global-news` | Fashion News da feed RSS | `hunt-global-news-5m` |
| `hunt-news-source-sync` | Crea i feed news per i nuovi brand | `hunt-news-source-sync-5m` |
| `hunt-company-intelligence` | Segnali dalle newsroom e sezioni IR dei brand | `hunt-company-intelligence-5m` |
| `hunt-intelligence-source-discovery` | Trova sezioni stampa, IR e social dei brand | `hunt-intelligence-source-discovery-15m` |
| `hunt-cv-parser`, `hunt-cv-interpret` | Lettura e interpretazione dei CV (l'interpretazione AI richiede `OPENAI_API_KEY`, non configurata) | su richiesta |
| `hunt-application-dossier` | Dossier e lettera deterministica v11 (lettera in pausa nella UI) | su richiesta |
| `hunt-letter-polish`, `hunt-job-facts`, `hunt-ai-status` | Funzioni AI facoltative: **disattive**, perché non c'è la chiave OpenAI | — |

- **Cron solo SQL:**
  - `hunt-recommendations-cleanup-5m`: elimina i suggerimenti scaduti;
  - `hunt-quality-audit-hourly`: audit della qualità;
  - `hunt-world-coverage-audit-6h`: copertura World Radar;
  - `hunt-quota-watchdog-30m`: controllo HTTP 402 e ripartenza.
- I cron chiamano le funzioni con `net.http_post` e un token interno (`x-hunt-cron`); il suo hash è in `internal_runtime_secrets`.

### GitHub Actions (`.github/workflows/`)
| Workflow | Funzione |
|---|---|
| `hunt-radar.yml` | Radar della prima HUNT ogni 5 minuti; fa commit solo dei dati cambiati (refresh forzato ogni 12 ore) |
| `hunt-public-radar.yml` | Radar pubblico temporaneo ogni 6 ore, senza Supabase |
| `pages.yml` ("Deploy HUNT") | Unico publisher di GitHub Pages; blocca la pubblicazione se i test falliscono |
| `hunt-v2-tests.yml` ("HUNT 2.0 Core Tests") | CI principale: test node, Deno, Python, SQL, build Next.js |
| `hunt-preview-syntax.yml` | Controlli di sintassi e regressione di `hunt2-preview` sulle PR |
| `hunt-v2-web.yml` | Build dell'app Next.js |
| `hunt-health.yml` | Watchdog ogni 3 ore: freschezza del radar e sito; un'unica issue per incidente |
| `hunt-supabase-guard.yml` | Stato della protezione consumi 4 volte al giorno; un'unica issue (attivo dal merge della #67) |
| `push-test.yml` | Test delle notifiche push |

---

## 5. Stato reale per area

Le metriche sono fotografie con data, non garanzie. Supabase è bloccato dal 18/11 alle 22:13 UTC, quindi i numeri più recenti sono di quel giorno o del 19/11.

### 5.1 World Radar (copertura offerte)
- **Ultimo dato verificato** (19/11):
  - 1.414 job totali, 965 attivi;
  - 294 brand monitorati, di cui 119 con fonte careers ufficiale e **175 senza**;
  - 21 fonti ufficiali produttive; **97 fonti raggiungibili ma con 0 vacancy estratte**;
  - 188 siti brand candidati non verificati.
  - Il 18/11: 998 job con Paese verificato, 21 codici Paese tra le offerte recenti, 636 offerte "recenti, verificate e descritte".
- **ATS letti bene:** Lever (con paginazione), Greenhouse, Ashby, SmartRecruiters (con paginazione), Workable; SuccessFactors per Prada Group; JSON-LD sulle pagine careers.
- **Buchi principali:**
  - **LVMH: 0 vacancy estratte su 10 fonti**, mentre il portale ne mostra circa 5.000. È già riconosciuto il formato dei link ai singoli annunci, ma l'estrazione completa va ancora verificata;
  - **SuccessFactors di Moncler e Valentino** senza estrazione produttiva (manca `config.catalog_urls`);
  - Workday e Oracle (Hermès, Golden Goose) non supportati;
  - pagine careers renderizzate via JavaScript;
  - 26 annunci attivi con descrizione sotto i 250 caratteri, soprattutto Richemont.
- **Geografia:** il Paese si assegna solo da indicazioni esplicite o regioni univoche; le località ambigue restano senza Paese.
- **Radar pubblico, ultimo dato verificato (25/11, giro delle 18:59 UTC):** **39 fonti ufficiali su 39** funzionanti, **2.768 offerte**, **344 in Italia (92 stage)**, 516 offerte senza area (erano 1.358 prima della nuova classificazione). Fonti aggiunte il 25/11: Prada Group, OTB, Dolce&Gabbana, Valentino, Trussardi, Moncler, Burberry, Richemont, Luxottica, Hugo Boss. Giro completo in circa 20 minuti ogni 6 ore (limite 50).
- **Radar pubblico temporaneo** (dal 24/11, PR #71): 28 portali ufficiali verificati, **1.216 offerte** pubblicate al primo giro (27/28 portali risposti), 283 tra stage/junior/assistant, 147 in Italia; aggiornato ogni 6 ore senza Supabase. Corretto un difetto per cui tutte le offerte SmartRecruiters (Max Mara, Frette…) venivano scartate. Le preferenze sono locali al browser e non c'è matching CV.
- **LVMH, verificato il 24/11:**
  - la sitemap pubblica non elenca i singoli annunci;
  - l'elenco si carica solo dal motore di ricerca interno del sito, che **non va usato**, perché richiederebbe chiavi pensate per il loro sito;
  - strade corrette: portali propri delle singole maison, verifica delle pagine annuncio trovate per altre vie, in futuro un feed ufficiale per partner.
- **Lettore di feed pubblici (RSS/Atom), PR del 24/11 sera:** codice presente e testato (19 test), nessuna fonte feed ancora attiva. Ralph Lauren configurato ma disattivato per sfida anti-bot (vedi §12).
- **Lettore "sitemap + JSON-LD" (PR #75, unita il 25/11, verificato su GitHub):** prima fonte PVH (Calvin Klein, Tommy Hilfiger), 1.116 annunci nella sitemap ufficiale. Al massimo 120 pagine per giro, con memoria di ciò che è già stato controllato (`sitemap-state.json`). Il primo riempimento completo richiede circa 2–3 giorni di giri automatici.

### 5.2 Matching basato sui CV
- **Motore:** `hunt-match-refresh` con `eligibility-v2`. Considera:
  - famiglie di ruolo, regole sulla seniority (`seniority-guard`) e anni minimi letti dal testo;
  - lingue obbligatorie e segnali specialistici;
  - città e disponibilità al trasferimento;
  - esclusioni (vendita in negozio, IT, back-office…) e radar `focused` / `smart` / `explore`;
  - prove dai CV confermati (scegliendo la versione più pertinente) e specializzazione supplier risk.
- **Ultimo dato** (18–19/11): 2 account, 2 CV privati, 11 suggerimenti; 0 suggerimenti scaduti, 0 senior a profili early-career.
- **Limiti:**
  - l'analisi è lessicale e a regole, non una lettura semantica completa del CV;
  - non c'è ancora il test su 20 CV e 30 coppie CV–annuncio;
  - l'apprendimento dai feedback (salva, nascondi, "troppo senior"…) non è implementato.
- **PR #66 (unita il 24/11, non ancora in produzione):** matching incrementale. Legge solo ciò che cambia; stessi risultati dimostrati su 19 scenari.

### 5.3 Dossier, CV consigliato e cover letter
- Il dossier funziona nel codice: requisiti prioritari, prove dal CV, scelta del CV, link ufficiale, news del brand. Mancano ancora la QA autenticata end-to-end e la revisione su 30 combinazioni reali.
- **Cover letter in pausa** (vedi §3). Le funzioni AI (rifinitura lettera, interpretazione CV) sono pronte ma **disattive**: servirebbe una chiave OpenAI a pagamento, separata dall'abbonamento ChatGPT. Non attivarle senza consenso e un limite di spesa.
- **OCR dei CV:** avviene nel browser (PDF, DOCX, TXT, immagini; massimo 12 pagine e 8 MB). I dati estratti devono essere confermati dall'utente.

### 5.4 Candidature spontanee (Brand da contattare)
- Prima base funzionante: 8 brand curati con fonti datate (`data/outreach_brand_sources.json`, `data/outreach_signals_public.json`), email personalizzata per utente con i soli fatti del CV confermato, bozze private (`user_outreach_drafts`, RLS).
- **Manca la parte autonoma:**
  - scoperta automatica di brand piccoli ed emergenti con segnali datati;
  - arricchimento di dimensione e indipendenza;
  - contatti HR verificati con provenienza;
  - controllo automatico "esiste già una vacancy adatta?";
  - social con permessi ufficiali.
- Al 10/11: 0 righe in `outreach_candidates` e 0 scansioni social riuscite.

### 5.5 Fashion News
- `hunt-global-news` su circa 288 feed (il 18/11 ne risultavano 87 degradati, con cooldown introdotto), feed di brand automatici e segnali aziendali. Nel dossier e nei Brand le news si collegano solo con corrispondenza esatta del nome del brand.
- **Da fare:**
  - qualità e pertinenza per utente;
  - deduplica degli articoli ripresi da più testate;
  - sintesi senza fatti inventati;
  - riduzione delle fonti degradate.

### 5.6 Esperienza multiutente
- Auth, onboarding, RLS su tutti i dati personali e feed con o senza CV (PR #58). Il 18/11 risultano 2 account.
- Mai testato end-to-end con browser autenticato. È **il primo controllo da fare dopo lo sblocco**.

### 5.7 Notifiche
- Push OneSignal nella prima HUNT e alert tramite issue GitHub. Le notifiche personalizzate di HUNT 2.0 non sono implementate né testate. Un cron attivo non significa che le notifiche arrivino.

---

## 6. Infrastruttura: GitHub, Supabase, Vercel, accessi

### GitHub
- Repository **pubblico** `giuliagrimaldi135-wq/HUNT-`, ramo `main`.
- L'app Claude GitHub ha accesso in scrittura (dal 24/11).
- Il lavoro avviene su branch `claude/...` con PR; il merge lo fa l'utente.
- **Rendere privato il repository** ridurrebbe il rischio, ma prima va verificato l'impatto su GitHub Pages e Vercel (decisione aperta).

### Supabase
- Organizzazione su **piano Free**:
  - 5 GB di Uncached Egress per ciclo, ciclo dall'8 al 8 del mese;
  - database circa 118 MB su 500 MB; Storage circa 1,8 MB.
- **Blocco attivo:** `exceed_egress_quota` (HTTP 402) dal 18/11. Nel ciclo 8/11–8/12 sono stati usati 20,02 GB contro 5 GB.
  - **Causa:** traffico PostgREST generato dalle funzioni automatiche, con centinaia di migliaia di PATCH e DELETE inutili al giorno e il download completo delle descrizioni.
  - **Sblocco atteso:** rinnovo della quota l'**8 dicembre 2026**, oppure upgrade a pagamento (non autorizzato).
  - Il watchdog `hunt_ops.quota_watchdog` ha sospeso i 13 cron di rete; riparte da solo dopo due controlli riusciti.
- Già corretti: niente scritture inutili nel matching (PR #60), watchdog (PR #61), ATS senza riletture entro 6 ore (PR #64).
- **PR #66 e #67 unite il 24/11. Migrazioni applicate in produzione il 24/11** (autorizzate dall'utente): `hunt_incremental_matching_state_20261124` e `hunt_egress_budget_guard_{1_tables,2_logic,3_alerts_watchdog}_20261124`. Verificato dopo l'applicazione: nessuno scanner riattivato, blocco 402 ancora attivo, permessi corretti, 52 livelli di scansione collegati a job esistenti.
- **Edge Functions aggiornate il 24/11** (autorizzate dall'utente), tutte e 13 dal codice di `main` al commit `81a8e3e6b008dc66b058c5a467fbd0950212cbad`.
  - Nuove versioni: `hunt-match-refresh` v23, `hunt-ats-board-scan` v13, `hunt-ats-discovery` v11, `hunt-source-discovery` v20, `hunt-successfactors-public` v8, `hunt-vacancy-monitor` v4, `hunt-global-news` v5, `hunt-company-intelligence` v6, `hunt-intelligence-source-discovery` v7, `hunt-fashion-brand-discovery` v5, `hunt-description-repair` v3, `hunt-brand-website-repair` v3, `hunt-news-source-sync` v2.
  - **Metodo:** tramite il connettore Supabase, ogni funzione contiene un `index.ts` di una riga che importa il codice da `raw.githubusercontent.com` **bloccato a quel commit**; Supabase lo incorpora nel pacchetto al momento della pubblicazione.
  - **Verificato:** i test di equivalenza danno risultati identici eseguiti tramite questo file d'avvio, e il pacchetto è stato costruito (quindi tutte le importazioni sono state risolte).
  - **Non ancora verificato a runtime**, perché ogni chiamata è bloccata dal 402: va controllato dopo lo sblocco (prime righe in `hunt_ops.function_usage_hourly`).
  - **Rollback:** ripubblicare lo stesso `index.ts` d'avvio puntando al commit `1e59482f1149b628369501eb7a3031610d8bbb72` (codice precedente a #66/#67).
  - Il workflow `hunt-supabase-deploy.yml` resta disponibile per il futuro, se verrà aggiunto il segreto GitHub `SUPABASE_ACCESS_TOKEN` con permesso di scrittura sulle funzioni. Il token salvato nell'ambiente cloud il 24/11 ha solo permessi di lettura e non è servito.
- **21/12/2026, modifiche applicate in produzione con autorizzazione dell'utente** (dettagli in `HUNT_DOPPIONI_SIMULAZIONE_2026-12-21.md`):
  - migrazioni `hunt_jobs_identity_guard` (colonna `jobs.canonical_apply_url`, guardia `hunt_jobs_identity_guard`, RPC `hunt_radar_close_missing`, fusione e ritorno indietro) e `hunt_match_light_jobs` (lettura compatta del matcher). Verificato: il codice delle 7 funzioni in produzione coincide con quello testato (impronta md5 senza commenti);
  - Edge Functions pubblicate con l'`index.ts` d'avvio bloccato al commit: `hunt-radar-import` v3, `hunt-source-discovery` v23, `hunt-successfactors-public` v11 (commit `aa1558181d93e9112726f2f0f54b832bb2ba0658`), `hunt-match-refresh` v28 (commit `0be60495cc101d885946c589c26eab306e7fd64a`). Verificato che si avviano (risposta 401 senza token);
  - rollback delle funzioni: ripubblicare l'avvio ai commit precedenti `654ce82bba993e40f4597fde7f53677e9a4cac47` (radar-import), `ad9be712099555e46420e86e5802706739862023` (source-discovery, successfactors), `327468531f819215e8385e2bda07176fedafcdf8` (match-refresh);
  - `hunt-radar-import` v4 (commit `7441dd1e6343bafb0e6afedcc24fdaa00e779717`, con `level_source`);
  - `hunt-egress-status` v1 (commit `3bc750f988e4c9b0105b9e7d8dcec9b558c6566f`), `verify_jwt` disattivato di proposito: il chiamante presenta un token OIDC di GitHub, non di Supabase, e la funzione ne verifica firma (chiavi pubbliche di GitHub), emittente, audience `hunt-egress-status`, repository e relativi id numerici, branch main, `workflow_ref` e `job_workflow_ref` del file `hunt-supabase-guard.yml`, evento schedule o workflow_dispatch;
  - fusione dei 90 doppioni eseguita (run `675955fe-ff12-4e14-83fd-c6d3d85c9eeb`); ritorno indietro: `select hunt_ops.rollback_job_url_merge('675955fe-ff12-4e14-83fd-c6d3d85c9eeb');`.
- **Accesso di Claude:** connettore Supabase **collegato dal 24/11** (lettura del database, migrazioni e funzioni, sempre con autorizzazione dell'utente).

### Vercel
- Progetto `hunt` (`prj_kJf0Md4aMDzqaEI9GnTvWDnv3nri`) nel team `andreottistefano-1365` (`team_0oAQMNmQt8EUdkA7pdAxGQaI`), URL `https://hunt-nine-nu.vercel.app/`. Connettore Vercel **collegato e autorizzato per il team dal 24/11**. Ospita l'app Next.js `v2/web`, **che non è la HUNT approvata**.
- `vercel.json` con `ignoreCommand` (`scripts/hunt-vercel-ignore.sh`): niente build per i commit di soli dati, documenti o backend.
- In passato il piano Hobby ha restituito `build-rate-limit`.
- **Decisione dell'utente (18/11):** prima completare backend e copertura, poi riprendere Vercel.

### Collegamenti da completare (guida passo passo, nessuna chiave in chat)
1. **Connettore Supabase (ufficiale)**
   - apri https://claude.ai/customize/connectors e cerca **Supabase**;
   - premi **Connect** e accedi a Supabase con il tuo account; autorizza l'organizzazione che contiene "Hunt 2";
   - apri una **nuova** sessione di Claude Code sul repository: i connettori si caricano all'avvio della sessione.
   - Con il connettore Claude può leggere lo stato del database, i log e le Edge Functions. Ogni modifica a produzione, migrazioni e deploy compresi, resta soggetta alla tua approvazione esplicita (§2.16).
2. **Connettore Vercel (ufficiale)**: stesso percorso, cercando **Vercel**. Autorizza lo scope dove si trova il progetto `hunt`. In passato il connettore vedeva lo scope ma non il progetto, quindi va controllato quale account Vercel possiede il progetto.
3. **Alternativa senza connettore** (se servirà, per esempio per un controllo automatico dell'egress): un token personale Supabase si salva **solo** dal modulo sicuro dell'ambiente cloud, che Claude apre con la funzione apposita; mai incollarlo in chat.

---

## 7. Problemi già risolti (cronologia sintetica)

- **9–11/11:**
  - dossier che non si apriva (`normalizeVacancyFacts`, variabile `companyName`);
  - tempesta di email di CI dovuta a deploy concorrenti su Pages;
  - Excel "in un altro CV" anche quando presente in entrambi;
  - test di regressione obsoleti che bloccavano Pages;
  - privacy del feed pubblico delle spontanee;
  - redesign approvati di dossier, CV, Brand (versioni 152–171).
- **16/11:** deduplica SmartRecruiters Max Mara/Sportmax; regola dei 20 giorni e dei 7 giorni; pulizia dei suggerimenti scaduti (PR #10, #11).
- **17/11:**
  - date Lever (`provider_creation_at`);
  - quarantena dei falsi candidati (link di navigazione);
  - siti ufficiali di 16 brand;
  - separazione fra scanner e salute delle fonti;
  - backoff SuccessFactors.
- **18/11:**
  - specializzazione supplier risk (#45);
  - news con cooldown e limite per host (#46);
  - distribuzione delle fonti (#47);
  - careers sul dominio del brand e multilingua (#48–#52);
  - Lever paginato e Paese (#53);
  - JSON-LD (#54, #56);
  - ricerca alternativa per fonti senza annunci (#55);
  - filtro build Vercel (#57);
  - multiutente, onboarding e feed senza CV, guardia senior (#58);
  - audit World Web ogni 6 ore e metriche di prontezza.
- **19/11:**
  - **incidente egress:** fix delle scritture inutili (#60), watchdog 402 e scanner più leggeri (#61);
  - messaggi chiari sul 402 nella UI (#62);
  - radar pubblico temporaneo (#63–#65).
- **24/11:** analisi completa; PR #66 (matching incrementale) e #67 (protezione preventiva dei consumi), con revisione della telemetria e allerta automatica. Vedi §12.
- **20–21/12:**
  - falsa fonte Alighieri: causa nel radar (#218) e nell'import, che riscriveva i metadata e cancellava la quarantena (guardia #221);
  - 90 offerte doppie per la barra finale del link unite senza cancellare righe (#220, #221, #222); i tre scanner cercano le offerte per link normalizzato;
  - matcher con lettura compatta (#224); classificazione multilingue del radar (#225).

---

## 8. Problemi aperti, in ordine di priorità

0. **Aggiornamento 21/12.** Doppioni per link: risolti e protetti. Alighieri: 472 annunci attivi nel database da chiudere con l'import del radar (verifica programmata). Egress: la pausa di budget del 20/12 viene dal matcher (circa 8 MB a giro, 75% del budget); corretti il ciclo radar/matcher sulla classificazione (#221, #222) e il formato di lettura (#224), da misurare nei giorni seguenti. Classificazione: 744 annunci del radar senza area su 5.920 (erano 982).

1. **Supabase bloccato fino all'8/12.**
   - #66 e #67 sono già unite: con autorizzazione, applicare le migrazioni e ridistribuire le funzioni.
   - Dopo lo sblocco misurare l'egress reale delle prime 24 ore (obiettivo: meno di 100 MB al giorno).
2. **Test end-to-end autenticato** con 2 account, con e senza CV, desktop e mobile. Script pronto: `hunt2-preview/e2e/run-e2e.mjs --mode=live` (sola lettura), provato su dati finti il 26/11:
   - onboarding;
   - upload e verifica del CV;
   - feed e dossier;
   - Brand;
   - candidature.
3. **Copertura World Radar:**
   - LVMH (circa 5.000 annunci, 0 estratti);
   - ~~SuccessFactors di Moncler~~: Moncler aggiunto al radar pubblico il 25/11 tramite il nuovo sito jobs.monclergroup.com (il vecchio jobs.moncler.com ha il certificato HTTPS scaduto). Valentino aggiunto lo stesso giorno;
   - Workday e Oracle (Hermès, Golden Goose…);
   - 97 fonti senza annunci estratti e 175 brand senza fonte;
   - benchmark su 20–30 portali (obiettivo: almeno 90% degli annunci accessibili).
4. **Qualità del matching:** test su 20 CV e 30 coppie; lettura più profonda dei requisiti; feedback che modificano il ranking; spiegazioni.
5. **Candidature spontanee autonome:** scoperta di brand emergenti, segnali datati, contatti verificati, controllo "vacancy già esistente".
6. **Fashion News:** pertinenza per utente, deduplica, fonti degradate.
7. **Cover letter, interpretazione CV e AI:** decisione di prodotto e di costo (chiave OpenAI con limiti) quando l'utente lo chiederà.
8. **Notifiche personalizzate** HUNT 2.0 e test di consegna reale.
9. **Sicurezza:**
   - repository pubblico, da valutare se renderlo privato;
   - protezione contro le password compromesse in Supabase Auth, da verificare;
   - la funzione pubblica `hunt_egress_alert` espone solo codici di stato. Dal 21/12 il monitor usa `hunt-egress-status` v1 (identità OIDC di GitHub, nessuna chiave salvata, #223 e #228), verificato in produzione; il vecchio accesso con `anon` resta come ripiego. Revoca di `anon` solo dopo alcuni giri programmati riusciti e con autorizzazione.
10. **Vercel:** chiarire account e progetto, `build-rate-limit`, ruolo di `v2/web`. Rimandato per decisione dell'utente.

---

## 9. Test, monitoraggio, costi e recupero dagli errori

### Test (tutti in CI, file `hunt-v2-tests.yml`)
- **Node** (`node --test`): oltre 170 test su matching, guardia senior, fonti, ATS, LVMH/SuccessFactors, news, onboarding, radar, preferenze e workflow di allerta.
- **Deno:** typecheck di `hunt-match-refresh`, test di equivalenza del matching incrementale, test del misuratore dei consumi con il vero client supabase-js.
- **SQL:** il job `sql` usa PostgreSQL 16 con `pg_cron` e `pg_net` simulati (`v2/supabase/tests/run_sql_tests.sh`) e applica ogni migrazione due volte.
- **Python:** `pytest` in `v2/services`. **Next.js:** typecheck e build.
- **Frontend HUNT 2.0:** `hunt-preview-syntax.yml` e il gate di `pages.yml`, che non pubblica se i test falliscono.
- Comandi locali principali:
  - `node --test` nella cartella della funzione;
  - `deno test --allow-run --allow-env --allow-read equivalence/equivalence.test.ts`;
  - `v2/supabase/tests/run_sql_tests.sh` con le variabili `PG*`.

### Monitoraggio automatico (senza controlli quotidiani)
- **Issue GitHub uniche**, che si aprono e si chiudono da sole:
  - "HUNT · radar o sito non aggiornati";
  - "HUNT · aggiornamento dati o notifiche bloccato";
  - "HUNT · pubblicazione bloccata dai controlli";
  - "HUNT · protezione consumi Supabase" (con #67).
- **Nel database:** `hunt_quality_snapshots` (ogni ora), `hunt_world_coverage_snapshots` (ogni 6 ore), `hunt_ops.quota_control` e, con #67, `hunt_ops.egress_status()`.

### Costi
- **Oggi 0 €:** Supabase Free, GitHub gratuito, Vercel Hobby, nessuna AI a pagamento.
- **Budget operativo Supabase:** 100 MB al giorno di egress (la quota Free è di 5 GB al mese).
- Ogni servizio a pagamento richiede l'autorizzazione dell'utente: Supabase Pro (circa 25 $/mese), OpenAI, Vercel Pro, provider social.

### Recupero dagli errori (runbook)
- **HTTP 402 o quota:** non riavviare gli scanner a mano. Il watchdog riparte da solo dopo 2 controlli riusciti; con #67 riparte in `economy` (ATS ogni 15 minuti), poi `balanced` e infine `fast` (5 minuti) se i consumi lo consentono.
- **Una fonte fallisce:** le vacancy non vengono chiuse in massa; la fonte va in backoff e viene ritentata.
- **Deploy frontend fallito:** Pages conserva l'ultima versione valida; apre un'issue; correggere con una PR.
- **Rollback di #66/#67:** nel documento `v2/docs/HUNT_EGRESS_GUARD_2026-11-24.md`.
- **Query di stato utili** (sola lettura): in `AUTONOMOUS_OPERATIONS_2026_11_17.md` e in `HUNT_EGRESS_GUARD_2026-11-24.md`.

---

## 10. Roadmap verso un prodotto commercializzabile

**Fase 1 — Stabilità e consumi** (ora → 8/12 → metà dicembre)
- Merge di #66 e #67 (fatto il 24/11) e, con autorizzazione, migrazioni e deploy.
- Sblocco e ripartenza graduale; misura dell'egress reale; test end-to-end di 2 account.
- **Uscita:** 7 giorni consecutivi sotto i 100 MB al giorno, nessun 402, suggerimenti freschi.

**Fase 2 — World Radar ampio**
- LVMH, SuccessFactors (Moncler, Valentino), Workday, Oracle; recupero delle 97 fonti senza annunci; scoperta di nuovi brand.
- Benchmark su 20–30 portali.
- **Uscita:** almeno 90% degli annunci accessibili sui portali integrati, duplicati sotto il 5%, data e fonte sempre presenti.

**Fase 3 — Matching profondo**
- Lettura strutturata dei requisiti; feedback che migliora il ranking; test su 20 CV e 30 coppie.
- **Uscita:** 0 requisiti o competenze inventati, 0 senior non pertinenti, spiegazioni chiare.

**Fase 4 — Azione**
- Dossier completi, CV consigliato, decisione sulla cover letter (deterministica o AI con limiti), candidature spontanee autonome con contatti verificati, Fashion News pertinenti, notifiche.

**Fase 5 — Beta privata**
- 20–50 utenti (scuole di moda, early career).
- Metriche: offerte non trovate da soli, salvataggi e candidature, falsi positivi, disponibilità a pagare.

**Fase 6 — Commercializzazione**
- Piani Free/Pro e pagamenti; privacy e GDPR (export e cancellazione dei dati, informativa); nome e marchio; dominio; scelta definitiva del frontend pubblico; repository privato.
- Infrastruttura proporzionata agli utenti, che probabilmente richiederà Supabase Pro.

---

### Piano a 30 giorni (21/12/2026 → 20/01/2027), aree di Claude

Obiettivo dell'utente (21/12): app completa e commercializzabile entro un mese. Qui le tappe delle aree di Claude; quelle di ChatGPT sono nel suo piano (vedi §11.1). Ogni tappa ha un criterio di uscita misurabile.

**Settimana 1 (21–27/12): consumi e monitoraggio stabili**
- Egress: misurare 7 giorni con `hunt_ops.function_usage_hourly`; obiettivo sotto 60 MB al giorno senza pause di budget. Già misurato il 21/12: radar-import 1,7 MB a giro (era 4), matcher 3,5–4,4 MB (era 8).
- Causa dell'allerta `telemetry_untrusted` (funzioni con misure mancanti): trovarla e correggerla.
- Monitor OIDC: dopo almeno 5 giri programmati riusciti, chiedere l'autorizzazione a revocare `anon` su `hunt_egress_alert`.
- Sicurezza Auth: protezione contro password compromesse (impostazione di Supabase, da autorizzare); revisione RLS e permessi delle funzioni con l'advisor di Supabase.
- **Uscita:** 7 giorni senza pausa di budget, nessuna allerta non spiegata.

**Settimana 2 (28/12–3/1): affidabilità di cron e scanner**
- Inventario dei 20 cron: frequenza, costo per giro, utilità; ridurre o unire quelli senza risultato, senza aumentare frequenze.
- Secondo tentativo per le fonti in timeout (Moncler e altre); avviso automatico quando una fonte grande scende a zero.
- Validazione automatica delle fonti nuove: datore di lavoro uguale al brand (regola nata dal caso Alighieri) anche per gli scanner Supabase.
- **Uscita:** ogni cron ha un costo misurato e un risultato; nessuna fonte grande a zero per più di 48 ore senza avviso.

**Settimana 3 (4–10/1): copertura del radar**
- Lettori per Workday e Oracle solo dove esistono sitemap o feed pubblici; fonti ufficiali per Ferragamo e LVMH senza aggirare protezioni.
- Città degli utenti: almeno 15 offerte recenti per ogni città scelta, oppure segnalazione chiara della mancanza.
- **Uscita:** elenco dei 50 brand principali con stato della fonte (letta, bloccata, assente) e numero di offerte.

**Settimana 4 (11–20/1): qualità dei dati e prontezza al lancio**
- Duplicati: controllo giornaliero automatico (`hunt_ops.job_url_merge_plan()` e codice annuncio per azienda) con allerta; obiettivo sotto l'1%.
- Data e fonte sempre presenti; area assegnata ad almeno il 90% delle offerte del radar (oggi l'87%).
- `job_observations` (38 MB): proposta di compattazione senza perdita, da autorizzare.
- Runbook di backup e ripristino, test di carico leggero, stima dei costi con 50–500 utenti per la decisione su Supabase Pro (decisione dell'utente).
- **Uscita:** report di prontezza con numeri verificati.

## 11. Regole di lavoro e continuità

- Ogni sessione inizia leggendo `CLAUDE.md` e questo documento, poi verifica repository, CI e (se collegato) database **prima** di dichiarare uno stato.
- Ogni intervento importante aggiorna il **§12 Registro delle sessioni** e, se cambia lo stato, le sezioni 5–8.
- **Decisioni tecniche ordinarie:** Claude in autonomia (branch, test, PR).
- **Merge (dal 25/11/2026, autorizzazione permanente dell'utente):** Claude unisce da solo le proprie PR quando la CI è verde e non ci sono conflitti, senza chiedere, e lo registra nel §12.
- **Conferma esplicita dell'utente ancora necessaria per:**
  - produzione (migrazioni, deploy, cron, dati);
  - costi;
  - cambiamenti importanti di prodotto o di UX approvata;
  - operazioni irreversibili.
- Spiegare all'utente in **italiano semplice**: non è una programmatrice.
- Mai usare GitHub o la CI come prova di funzionamento in produzione; dichiarare sempre cosa è verificato e cosa no.

### 11.1 Divisione del lavoro con ChatGPT (dal 21/12/2026)

Decisa dall'utente il 21/12/2026 per lavorare in parallelo senza sovrapposizioni.

| Area | Responsabile | File e componenti |
|---|---|---|
| Supabase: schema, migrazioni, RLS, permessi, sicurezza, monitoraggio | Claude | `v2/supabase/migrations/`, `v2/supabase/tests/`, `hunt-egress-status`, `.github/workflows/hunt-supabase-guard.yml` |
| Consumi ed egress, affidabilità dei cron | Claude | `hunt_ops.*`, cron in `pg_cron` |
| Scanner, raccolta offerte, fonti ufficiali, radar | Claude | `hunt2-preview/radar/**`, `hunt-radar-import`, `hunt-source-discovery`, `hunt-successfactors-public`, `hunt-ats-board-scan`, `hunt-ats-discovery`, `hunt-vacancy-monitor`, `hunt-description-repair`, `hunt-brand-website-repair`, `hunt-fashion-brand-discovery`, `hunt-intelligence-source-discovery`, `hunt-news-source-sync`, `hunt-global-news`, `hunt-company-intelligence`, workflow del radar |
| Duplicati e qualità dei dati raccolti | Claude | guardia `hunt_jobs_identity_guard`, `job-identity.mjs`, fusione e ritorno indietro |
| Matching e personalizzazione, compatibilità CV-offerta, seniority, punteggi e motivazioni | ChatGPT | `hunt-match-refresh`, `hunt-application-dossier`, `hunt-cv-parser`, `hunt-cv-interpret`, `hunt-letter-polish`, `hunt-ai-status`, `hunt-job-facts` |
| Frontend ufficiale HUNT 2.0 ed esperienza utente | ChatGPT | `hunt2-preview/` esclusa la cartella `radar/` (nota: `v2/web/` resta alternativo e non sostituisce `hunt2-preview/`) |
| Funzioni per gli utenti e strategia SaaS | ChatGPT | `hunt-outreach-signals`, `hunt-push-notify`, Brand da contattare lato utente |

Regole di coordinamento:
- Chi deve toccare un'area dell'altro lo segnala prima nel §12 (o nella descrizione della PR), salvo correzioni urgenti di sicurezza o stabilità, che vanno comunque registrate.
- Branch: `claude/<argomento>-<suffisso>` per Claude; per ChatGPT si consiglia un prefisso proprio (per esempio `chatgpt/`). Una PR per argomento.
- Migrazioni del database: le scrive chi ne ha bisogno; Claude controlla che non rompano guardia, consumi e permessi prima dell'applicazione in produzione. Produzione, costi, accessi e operazioni irreversibili restano soggetti all'autorizzazione dell'utente.
- Ogni PR unita, deploy o verifica in produzione va nel §12 con la sigla dell'autore e lo stato (pianificato / codice presente / verificato).

**Modifiche di Claude già presenti in aree ora di ChatGPT** (da conoscere prima di lavorarci):
- `hunt-match-refresh` v28 (#224): legge le offerte con `public.hunt_match_light_jobs` (array compatti con md5 della descrizione) e ripiega sulla lettura precedente se la funzione manca. Logica di valutazione invariata; test di equivalenza aggiornati (`jobsRead` nella risposta).
- Guardia su `jobs` (#221, #222): quando l'import del radar riscrive una sua offerta con lo stesso titolo, `role_family`, `seniority` e `metadata.hard_requirements` scritti dal matcher restano; gli aggiornamenti del matcher (che scrivono `hard_requirements`) passano sempre. Se il titolo cambia, `hard_requirements` viene tolto.
- `metadata.level_source` (`title` o `unknown`) scritto dall'import del radar; in `app.js` l'etichetta «Livello da verificare» al posto di `entry_level` quando il livello è sconosciuto (#225). Il valore `entry_level` resta nel database per compatibilità con il matcher: la gestione del livello sconosciuto nel matching è di ChatGPT.
- Precedenti (#200–#208, dicembre): blocco «Arrivate negli ultimi 3 giorni», limite 15 giorni, «Ignora» in Brand da contattare, lettura di `data/outreach_contacts.json` nell'app.


---

## 12. Registro delle sessioni

| Data | Chi | Cosa | Stato |
|---|---|---|---|
| 8–19/11/2026 | Assistenti precedenti (ChatGPT) | Costruzione di HUNT 2.0, PR fino a #65; dettagli in `HUNT_CONTINUITY_HANDOFF.md` e `HUNT_WORLD_WEB_AUTONOMY_STATUS_2026-11-18.md` | Archivio |
| 22–23/11/2026 | Automazioni | Aggiunta un'offerta verificata (Veepee), outreach FiveFourFive; commit automatici del radar | — |
| 24/11/2026 | Claude (responsabile tecnico da questa data) | Analisi completa del progetto. **PR #66**: matching incrementale (gettone di cambiamento, digest delle descrizioni, equivalenza su 19 scenari). **PR #67**: misuratore dei consumi, budget e livelli di scansione, ripartenza graduale, protezione contro telemetria mancante o a zero, allerta automatica con un'unica issue | CI verde. **Unite in `main` il 24/11** su richiesta dell'utente (#66 poi #67). Nessuna modifica a Supabase: migrazioni e deploy restano da autorizzare |
| 24/11/2026 | Claude | Creati questo documento e `CLAUDE.md` per la continuità tra sessioni | PR #68, unita |
| 24/11/2026 | Claude | Radar pubblico: +15 portali verificati, correzione SmartRecruiters, da 661 a 1.216 offerte (PR #71). Creato l'ambiente cloud "HUNT" con accesso alle API pubbliche dei portali (Greenhouse, Lever, SmartRecruiters, Ashby, Workable, lvmh.com). Indagine su LVMH (vedi §5.1). Regola concordata: Claude prepara e testa in autonomia, l'utente risponde "ok" prima di merge e interventi in produzione | Fatto |
| 24/11/2026 | Claude (autorizzato dall'utente) | Connettori Supabase e Vercel collegati. **Migrazioni A e B applicate in produzione** (B in 3 parti). Verificato: scanner ancora fermi, 402 attivo, dati intatti (2 account, 2 CV, 11 candidature, 1.414 offerte). Controllato che il codice delle 13 funzioni in produzione coincidesse con GitHub. Aggiunto il workflow manuale di deploy delle funzioni | Fatto. Poi pubblicate tutte e 13 le funzioni (vedi §6). Verifica a runtime dopo lo sblocco |
| 24/11/2026 (sera) | Claude | Radar pubblico: nuovo lettore di **feed pubblici ufficiali RSS/Atom** in `refresh.py` (famiglia `feed_public`), con protezioni (solo HTTPS su domini dichiarati, niente date inventate, XML senza entità, sfide anti-bot riconosciute e mai aggirate, fonti disattivabili con motivazione). 19 test Python. Ambiente "HUNT": aggiunti con approvazione `careers.ralphlauren.com`, `careers.pvh.com`, `www.tapestry.com`, `www.capriholdings.com`. Analisi formati: vedi sotto | **PR #74 unita in `main` il 24/11** su "ok" dell'utente. Nessuna modifica a Supabase |
| 24/11/2026 (sera, utente in volo, lavoro autonomo) | Claude | Radar pubblico: lettore **sitemap ufficiale + pagine annuncio JSON-LD** (famiglia `sitemap_jsonld`), prima fonte **PVH**. Annunci confermati solo se la pagina contiene un `JobPosting`; quelli chiusi (404/410) vengono tolti subito; memoria in `sitemap-state.json`; tetto di pagine per giro e pausa di 1 s tra le pagine; ordine di visita: prima stage e junior. 13 nuovi test (32 in tutto). **Prova reale completa (24/11)**: 5 minuti per tutto il radar; PVH 120 pagine aperte, 51 offerte valide aggiunte, 51 annunci chiusi riconosciuti (vecchi tirocini olandesi con errore 410), 18 troppo vecchi; catalogo da 1.216 a 1.265 | **PR #75 unita in `main` il 25/11** su "ok" dell'utente. Primo giro reale su GitHub: 88 offerte PVH pubblicate, 32 scartate perché troppo vecchie; catalogo a 1.288 offerte, 28 portali su 29 (Farfetch con errore temporaneo da ricontrollare). Nessuna modifica a Supabase |
| 25/11/2026 | Claude | Unite #75 e #77 (autorizzazione permanente ai merge). Tapestry/Workday analizzato e configurato ma spento per la sfida anti-bot Cloudflare; marchio riconosciuto anche dall'indirizzo dell'annuncio (1 test nuovo, 33 in tutto). Ambiente "HUNT": aggiunti `tapestry.wd108.myworkdayjobs.com` e `apply.workable.com`. Workable risponde 429 solo dall'ambiente cloud, non da GitHub | **PR #78 unita** |
| 25/11/2026 | Claude | Radar: lettura dei **microdata schema.org** (siti SuccessFactors) e 5 nuove fonti ufficiali: Prada Group, OTB, Dolce&Gabbana, Valentino, Trussardi. Il marchio del gruppo non decide mai il brand. Tempo massimo della workflow portato a 30 minuti. Farfetch spostato da Ashby (404) a Lever. Prova reale completa: 12,7 minuti, catalogo da 1.288 a 1.627 offerte (245 nuove), 51 offerte in Italia dalle fonti sitemap (14 stage). 34 test | **PR #79 unita.** Primo giro su GitHub (25/11, 12 min 19 s): **34/34 fonti OK**, 1.667 offerte, 171 in Italia |
| 25/11/2026 | Claude | Radar: **Moncler Group** (jobs.monclergroup.com, 242 annunci unici). Il lettore ora scarta i campi segnaposto come "UNAVAILABLE" e tiene una sola copia degli annunci elencati in più lingue. Ferragamo pubblica solo su LinkedIn, quindi resta escluso; per Armani e Zegna non è ancora stato trovato un sito carriere ufficiale leggibile | **PR #81 unita** |
| 25/11/2026 | Claude | Radar: **Burberry** (SuccessFactors, 127 annunci) e **Richemont** (Cartier, Montblanc, Panerai…; 1.365 annunci, di cui ~230 recenti). Il lettore riconosce il JSON-LD con tipo scritto in forma codificata (`ld&#x2B;json`) e, se la fonte lo consente, salta le pagine non modificate da più di 20 giorni. Tetto del catalogo portato da 2.500 a 4.000 offerte. **Esclusi:** Kering (il robots.txt vieta tutto); EssilorLuxottica rimandato (feed di 4.525 annunci, soprattutto negozi di ottica USA: serve prima un filtro per Paese) | **PR #82 unita** |
| 25/11/2026 | Claude | Radar: **EssilorLuxottica** (Luxottica, Ray-Ban, Oakley…): elenco RSS ufficiale da 36 MB filtrato sugli annunci in Italia (129: Agordo, Milano, Sedico…); nuove opzioni per fonte `listing_format: rss`, `location_regex` e `max_listing_bytes`, con un tetto massimo di 45 MB. Prova reale: 7 offerte valide su 10 pagine, quasi tutte stage | **PR #83 unita** |
| 25/11/2026 | Claude | **Guasto e correzione:** il giro del radar dopo la PR #81 (16:39 UTC) ha raccolto i dati ma non li ha pubblicati, perché `main` era cambiato durante i 14 minuti del giro (merge della #82). La pubblicazione ora recupera le novità di `main` e riprova fino a 5 volte; non ci sono conflitti, perché solo questa workflow scrive i file del radar e i giri sono in fila | **PR #84 unita**, verificata dal vivo: il giro delle 17:13 ha pubblicato dopo un rebase |
| 25/11/2026 | Claude | Tempo massimo della workflow del radar portato da 30 a **50 minuti**: con 10 fonti a pagine (circa 630 pagine per giro) la sola raccolta ha richiesto 19 min 48 s (giro delle 16:53), senza ancora EssilorLuxottica. I minuti di GitHub Actions sono gratuiti per i repository pubblici | **PR #85 unita** |
| 25/11/2026 sera | Claude | Verifica: giro del radar delle 17:13 UTC riuscito con **38/38 fonti**, 2.110 offerte, 252 in Italia (55 stage). I giri dopo #81 e #82 non avevano pubblicato (guasto corretto dalla #84); quello dopo #83 è stato annullato da GitHub perché sostituito da uno più recente | Fatto |
| 25/11/2026 sera | Claude | Radar, **classificazione di area e livello**: le regole usano le 19 aree del filtro della pagina, con parole chiave in italiano, francese, tedesco e spagnolo (Client Advisor, Conseiller de vente, Verkäufer, Addetta vendite, Acheteur, Praktikum, Prácticas, Apprendista…) e aggiungono Technology, Production & Sourcing e Facilities. Offerte senza area: **da 1.358 a circa 546 su 2.110**. A ogni giro tutte le offerte vengono riclassificate, senza perdere un valore già noto. 44 test | **PR #87 unita**. Giro delle 18:04: 2.439 offerte, senza area 617 (prima 1.358), Italia 313 con 73 stage; 37/38 fonti (Mulberry in timeout una volta) |
| 25/11/2026 sera | Claude | Radar: **Hugo Boss** (Phenom, 754 annunci, 80 pagine per giro). Nuova opzione `group_names`: il nome del gruppo ("HUGO BOSS AG") non decide mai il marchio (BOSS o HUGO). **Zegna** escluso: le pagine annuncio di careers.zegnagroup.com rispondono 404 al lettore, anche quelle indicate come attive dalla ricerca; possibile blocco verso i programmi automatici, che non viene aggirato | **PR #88 unita** |
| 25/11/2026 sera | Claude | Radar, classificazione: altre forme dei ruoli di negozio (Conseiller.ère de vente, Addetto/a alle vendite, Stock Associate, Outlet, Vendedor, Aushilfe, Démonstrateur, Stockiste, Selling, Department Manager) e Customer Experience → CRM. Offerte senza area sull'archivio reale: **da 617 a 483 su 2.439** | **PR #89 unita** |
| 25/11/2026 sera | Claude | **Secondo guasto di pubblicazione e correzione:** il giro dopo la #88 (18:24) è partito dalla versione del merge e non dai dati appena pubblicati dal giro precedente; il rebase ha trovato un conflitto su `jobs.json` e `sitemap-state.json`. Ora ogni giro parte da `main` più recente (`ref: main`) e, in caso di conflitto sui file dei dati, vince la raccolta appena fatta (`-X theirs`). Verificato con una simulazione a due copie | **PR #90 unita**, verificata dal vivo: i due giri successivi (dopo #89 e #90) hanno pubblicato entrambi |
| 25/11/2026 sera | Claude | Verifica finale della giornata: giro delle 18:59 UTC con **39/39 fonti**, 2.768 offerte, 344 in Italia (92 stage), 516 senza area; Hugo Boss 55 offerte (BOSS 9, HUGO 2, gruppo 44); Farfetch e Mulberry di nuovo regolari | Fatto |
| 26/11/2026 | Claude | Radar, classificazione: altre forme di ruolo (Team Manager/Leader, Assistant Manager, Supervisor, Associé(e) aux ventes, Doradca Klienta, Asesor de Moda, Verkoopmedewerker → negozio; P&C, People & Culture, Learning → HR; GRC/Risk, Accounts Receivable, Comptable → Finanza ma non se cyber/data; Platform, Automation, IDAM, AI → Technology; Raw materials, Trim, Tailor, Stone setting → Produzione; EHS → Facilities; picking/putaway/turni, Lagerist → Logistica; Beca e Thesis → stage). Sui dati del 26/11 07:28 le offerte senza area passano **da 487 a circa 203** sul radar pubblicato; i test sono stati aggiornati. Fonti verificate e **escluse**: Chanel (careers.chanel.com, robots.txt 403 Access Denied: non si aggira); Benetton Group (nessun elenco di offerte leggibile, solo candidature via e-mail) | Fatto |
| 26/11/2026 | Claude | Radar: nuova fonte **On Running** (Greenhouse ufficiale `onrunning`, 134 offerte attuali, negozi e uffici). Verificati e **scartati**: Supreme su Greenhouse (omonimo: impresa idraulica del New Jersey), Galeries Lafayette e Zadig&Voltaire su SmartRecruiters (annunci fermi al 2021–2025), Lyst (annunci del 2016); Alo Yoga, Kiabi, Gymshark, ASICS e Poshmark esclusi perché fuori dal perimetro moda/lusso. Classificazione: Materials development → Produzione, Sales representative/distributors → Wholesale, Brand experience → Marketing | Fatto |
| 26/11/2026 | Claude | Verifica del giro delle 13:28 UTC (primo dopo #92 e #93): **40/40 fonti**, 2.693 offerte, 326 in Italia (88 stage), 217 senza area (erano 487 prima di #92; le nuove offerte entrate nel frattempo spiegano la differenza dalle ~203 stimate). On Running risponde ma oggi porta **0 offerte**: le sue 134 offerte aperte sono tutte pubblicate da più di 20 giorni (regola del radar: solo offerte recenti); entreranno le nuove. Fonti verificate e **escluse**: Tod's Group (robots.txt 403 Akamai, non si aggira); Golden Goose (careers.goldengoose.com è Oracle Recruiting, offerte caricate solo da API interna, nessuna sitemap o feed pubblico); Brunello Cucinelli e Furla (nessun elenco di offerte sul sito ufficiale). Host aggiunti all'ambiente HUNT per la verifica: we.goldengoose.com, careers.goldengoose.com, www.brunellocucinelli.com, www.todsgroup.com, www.furla.com | Fatto |
| 26/11/2026 | Claude | Prova nel browser (Chromium, telefono 390 px e desktop) della pagina `hunt2-preview/radar/` servita in locale con i dati del giro delle 13:28: nessun errore JavaScript, nessuno scorrimento orizzontale; percorso aree Merchandising + Marketing, città Milano, livello early → **7 offerte reali** con link all'annuncio ufficiale (Prada, Veepee, EssilorLuxottica…). Con 5 aree e Parigi/Londra come trasferimento, livello stage: 21 offerte. Corretto un errore di area: i titoli EHS ("Environment, Health and Safety Communication…") vanno in Facilities e non in Comunicazione. Il sito pubblicato su GitHub Pages non è raggiungibile dall'ambiente cloud, quindi la prova è sul codice identico in locale | Fatto |
| 26/11/2026 | Claude | **HUNT ufficiale senza account** (richiesta dell'utente): nella pagina di accesso di `hunt2-preview/` il link al radar provvisorio è sostituito dal pulsante «Esplora le opportunità senza account». Apre la sezione Opportunità della HUNT approvata (stessa shell, stesse classi di card e componenti dell'onboarding), alimentata da `radar/jobs.json` senza alcuna chiamata a Supabase: aree, città, città di trasferimento e livello scelti dall'utente e salvati solo nel browser (stessa chiave del radar provvisorio), nessuna percentuale di compatibilità, solo link https all'annuncio ufficiale. Le altre sezioni (Brand, Fashion News, Candidature, Profilo) riportano all'accesso con un messaggio. Link diretto: `?view=public`. Nuovo modulo `public-opportunities.mjs` con 5 test. Provato in Chromium su telefono e desktop con Supabase simulato in stato 402: nessun errore, nessuno scorrimento orizzontale, 13 offerte per Merchandising + Marketing a Milano/Parigi, preferenze conservate dopo il ricaricamento. Il percorso con account non è cambiato ma non è verificabile fino allo sblocco | Fatto |
| 26/11/2026 | Claude | **Pubblicazione del sito:** i giri 839 e 841 di `pages.yml` sono falliti per un problema di GitHub (il passo di deploy non trova l'artefatto appena caricato: «Found 0 artifact(s)»), non per il codice. Rilanciato il giro 841 e aggiunto un secondo tentativo automatico dopo 45 secondi, così il sito non resta fermo alla versione precedente | Fatto |
| 26/11/2026 | Claude | **Il sito non si aggiornava da solo con le nuove offerte:** i commit automatici del radar (`data: refresh independent public fashion radar`) sono fatti con il token del workflow e GitHub non avvia altri workflow per quei push, quindi `pages.yml` ripartiva solo con i merge delle PR. Ora `hunt-public-radar.yml`, dopo aver pubblicato dati nuovi, avvia esplicitamente `pages.yml` (workflow_dispatch, l'eccezione documentata; permesso `actions: write`). Da verificare sul primo giro automatico dopo il merge | Fatto |
| 26/11/2026 | Claude | **Prova end-to-end con account preparata per lo sblocco** (`hunt2-preview/e2e/`): `run-e2e.mjs` ripete in Chromium il percorso di un'iscritta (accesso, Opportunità, dossier, Brand, Fashion News, Candidature, Profilo, uscita; computer e telefono) e quello di una nuova iscritta (iscrizione, onboarding senza CV, personalizzazione, feed senza CV). In modo `fake` usa un Supabase finto in memoria (`fake-supabase.mjs`): **22/22 controlli riusciti**, ora anche in CI (job `account-journey` di `hunt-preview-syntax.yml`). In modo `live` usa il sito pubblicato e un account di prova reale, **solo letture**; credenziali solo da variabili d'ambiente. Da eseguire l'8/12 dopo lo sblocco, con l'ok dell'utente | Fatto |
| 27/11/2026 | Claude | Verifica: il giro del 26/11 alle 16:00 UTC ha avviato da solo la pubblicazione del sito (`pages.yml` run 843, evento workflow_dispatch di github-actions): **aggiornamento automatico del sito verificato**. Giro del 27/11 13:23 UTC: 40/40 fonti, 2.739 offerte, 331 in Italia. Classificazione: Seasonal Associate, Promotor de Corner, Auxiliar de piso de venta, Subgerente, Concession Leader, Mini-Jobber, Stockist, General Manager di boutique → negozio; orlatura, taglio, laboratorio, garment/product technologist, diamanti, incisore → Produzione; RH, recrutement, training manager (non in negozio) → HR; customs, import, SIOP → Logistica; treasury, M&A, licensing → Finanza; SRE, full stack, QA, product owner → Technology; account executive → Wholesale; private client → CRM. Offerte senza area da 245 a 147 sui dati del 27/11 | Fatto |
| 04/12/2026 | Claude | Controllo dopo alcuni giorni di assenza: dal 26/11 al 04/12 tutti i giri del radar (30/30) e tutte le pubblicazioni del sito (30/30) sono riusciti, sempre 40/40 fonti; il sito si è aggiornato da solo dopo ogni giro. Giro del 04/12 01:02 UTC: 2.543 offerte, 294 in Italia (89 stage), 126 senza area. **Problema trovato:** dal 01/12 GitHub ha saltato molti avvii programmati (un giro al giorno invece di quattro). Aggiunti tentativi di riserva ogni 2 ore che aggiornano solo se i dati pubblicati hanno più di 5 ore e mezza, così le fonti non vengono interrogate più spesso | Fatto |
| 04/12/2026 | Claude | **Preparazione allo sblocco dell'8/12, Opportunità con account:** le offerte di Supabase sono ferme al 18/11 e il feed mostra solo offerte pubblicate negli ultimi 20 giorni e verificate negli ultimi 7, quindi allo sblocco il feed rischiava di essere vuoto finché gli scanner non riverificano. Ora la pagina Opportunità con account aggiunge la sezione «Dalle fonti ufficiali del radar»: offerte di `radar/jobs.json` (file statico, zero traffico Supabase) scelte solo per aree (primarie e secondarie), città e città di trasferimento del profilo, livello iniziale se la seniority è iniziale; stesse card della modalità senza account, nessuna percentuale, offerte già presenti nel feed escluse. Prova end-to-end estesa con lo scenario «database scaduto»: **31/31 controlli riusciti** su dati finti | Fatto |
| 04/12/2026 | Claude | **Piano per lo sblocco dell'8/12** in `v2/docs/HUNT_SBLOCCO_2026-12-08.md`: cosa è già pronto (migrazioni e funzioni applicate il 24/11), cosa riparte da solo, controlli di Claude in sola lettura, gestione dei problemi. Nuovo workflow manuale `hunt-e2e-live.yml`: prova del percorso con un account di prova reale in sola lettura, credenziali solo dai segreti GitHub `HUNT_E2E_EMAIL`/`HUNT_E2E_PASSWORD`, schermate solo dei passi falliti conservate 3 giorni | Fatto |
| 04/12/2026 | Claude | Opportunità con account: quando le offerte del database sono vecchie (come allo sblocco) ma il radar pubblico mostrato sotto è aggiornato, in cima compare l'ora dell'ultimo controllo delle fonti ufficiali e la frase «le offerte del database di HUNT sono in riverifica», invece dell'avviso rosso «la raccolta potrebbe essere ferma». La prova end-to-end dello scenario «database scaduto» ora non tollera più l'avviso rosso: 31/31 | Fatto |
| 04/12/2026 | Claude | Radar, classificazione: keyholder, beauty sales, client services advisor, part-timer → negozio; mécanicien modèle, bureau technique, industrializzazione, montaggio, sarta, joaillier → Produzione; compensation & benefits, organizational development, employee relations → HR; presse/influence → PR; credit, claims → Finanza; safety officer, physical security, allestimenti → Facilities; business development manager, assistant commercial → Wholesale. Sui dati del 04/12 10:15 le offerte senza area scendono da 131 a 94 | Fatto |
| 04/12/2026 | Claude | **Nuove fonti: Toteme (24 offerte, anche Milano) e Filippa K (5)** tramite il feed RSS ufficiale di Teamtailor (`/jobs.rss`, documentato nel supporto Teamtailor), robots.txt verificati. Il lettore di feed ora legge città e paese annidati (`<tt:locations>`). **Escluso Ganni**: robots.txt `Disallow: /` per tutti. Host aggiunti all'ambiente HUNT: toteme.teamtailor.com, ganni.teamtailor.com, filippak.teamtailor.com, career.filippa-k.com. Classificazione: retoucher → Design, workplace → Facilities, fabric → Produzione | Fatto |
| 04/12/2026 | Claude | **Nuova fonte: Suitsupply** (Greenhouse ufficiale `suitsupply`, 214 offerte aperte, 5 pubblicate negli ultimi 20 giorni; entreranno le nuove). Fulfillment → Logistica. Verificati e **scartati**: Axel Arigato (Teamtailor con 3 offerte e robots.txt che rimanda a un indirizzo non standard: escluso per prudenza), Rotate Birger Christensen (candidature via email, nessun elenco leggibile), Toast su Greenhouse (omonimo: software per ristoranti) | Fatto |
| 04/12/2026 | Claude | **Nuove fonti: Audemars Piguet** (SmartRecruiters ufficiale `AudemarsPiguet`, 84 offerte, molte dei primi giorni di dicembre: boutique, laboratori di Le Brassus, sede) **e Sisley Paris** (SmartRecruiters `Sisley`, 34 offerte, 16 negli ultimi 20 giorni). Scartato Petit Bateau (poche offerte ferme a ottobre). Classificazione in francese/svizzero: micromécanicien, programmeur-régleur, dessinateur, conditionnement, laboratoire → Produzione; SIRH, chargé de formation → HR; préparateur de commandes, cariste → Logistica; contrôleur financier, purchase-to-pay → Finanza; médiamaticien, ERP → Technology; SST, services généraux → Facilities; welcome host, client consultant, esthéticien, beauty consultant → negozio | Fatto |
| 04/12/2026 | Claude | Prova end-to-end estesa alla **modalità senza account** (pulsante, scelta di aree e città, offerte del radar senza percentuali, preferenze ricordate dopo il ricaricamento, sezioni con account che chiedono l'accesso): **35/35** su dati finti, anche in CI | Fatto |
| 04/12/2026 | Claude | Giro autonomo delle 12:37: radar 45/45 fonti e sito aggiornati senza errori (giro delle 10:52 UTC: 2.610 offerte, 288 in Italia, 88 stage; nuove fonti: Audemars Piguet 31, Sisley 11, Toteme 8, Suitsupply 4, Filippa K 2). Classificazione: planificateur → Planning, digital trading / digital asset / Amazon → E-commerce, «de loja» → negozio. Offerte senza area da 95 a 90 | Fatto |
| 04/12/2026 | Claude | Giro autonomo delle 16:37: radar e sito regolari (il tentativo di riserva delle 14:45 ha correttamente saltato l'aggiornamento perché i dati avevano meno di 5 ore e mezza). **Offerte chiuse tolte subito:** ogni offerta registra la sua fonte (`source_key`); quando un ATS o un feed risponde con l'elenco completo e un'offerta non c'è più, viene rimossa al giro successivo invece di restare fino a 7 giorni. Nessuna rimozione se l'elenco può essere troncato (pagine piene, feed con 90 voci o più). 3 nuovi test | Fatto |
| 05/12/2026 | Claude | Giro autonomo delle 8:37: **rimozione delle offerte chiuse verificata** nel giro delle 00:54 UTC (Primark 6, SMCP 2 tolte perché sparite dagli elenchi completi); 45/45 fonti, 2.646 offerte, 300 in Italia (93 stage). GitHub ha saltato anche gli avvii notturni (dati vecchi di quasi 7 ore alle 7:37 UTC): il tentativo di riserva passa da ogni 2 ore a **ogni ora**, sempre con aggiornamento solo se i dati hanno più di 5 ore e mezza | Fatto |
| 05/12/2026 | Claude | **Kering e Tod's entrano nel radar** (richiesta dell'utente: la prima HUNT li mostrava). Kering: le offerte ufficiali sono su **www.kering.com** (robots.txt consente tutto tranne le ricerche) e non sul vecchio careers.kering.com, che vieta tutto: sitemap dichiarata con 1.314 pagine annuncio, ciascuna con JSON-LD JobPosting e datePosted; marchio dal titolo (Gucci, Saint Laurent, Bottega Veneta, Balenciaga, Boucheron, Brioni, Pomellato…), 120 pagine per giro, prima gli stage. Tod's: **jobs.todsgroup.com** (SuccessFactors, robots.txt consente le pagine annuncio; www.todsgroup.com è dietro Akamai): 11 offerte su 12 lette, tra cui Collection Merchandising Intern a Milano; il lettore microdata ora prende il titolo anche dal titolo standard della pagina («… Job Details | …») e ignora i codici di regione numerici. **Armani escluso**: il portale career5.successfactors.eu vieta tutto nel robots.txt. **LVMH** resta fuori: la sitemap pubblica non elenca gli annunci e la ricerca usa chiavi interne. Il giro autonomo ora riavvia il radar se i dati superano le 6 ore (GitHub salta molti avvii programmati) | Fatto |
| 05/12/2026 | Claude | Primo giro con Kering e Tod's: Tod's 11 offerte (Tod's, Roger Vivier, gruppo); Kering ancora 0 perché la sitemap elenca prima gli annunci vecchi (2021-2024) e aggiunge i nuovi in fondo. Nuova opzione `newest_last` per Kering: le pagine nuove vengono lette per prime (prova reale: 10 pagine aperte → 10 offerte del 04/12, tra cui Saint Laurent stage Retail Merchandising, Kering Eyewear junior a Milano, Gucci, Balenciaga). Codici numerici di città/regione ignorati anche nella località; «total rewards» → HR. Ricerca sulle offerte della vecchia app: erano 52 offerte cercate a mano da ChatGPT (20 da LinkedIn); LVMH: pagine singole consentite dal robots.txt ma restituiscono 404 al lettore; Hermès pubblica su Welcome to the Jungle/JobTeaser; Armani solo su LinkedIn/Indeed. In attesa della decisione dell'utente sulla «ricerca assistita» | Fatto |
| 05/12/2026 | Claude | **Kering nel radar: 119 offerte recenti** (Gucci 17, Saint Laurent 16, Bottega Veneta 14, Balenciaga 21, Kering Eyewear 11, Boucheron 8…, 37 stage/junior, tra cui le due Bottega Veneta della vecchia app). Totale 2.762 offerte, 349 in Italia (103 stage). Nello stesso giro 5 fonti senza risposta (URLError/Timeout: Prada, D&G, Valentino, EssilorLuxottica, Mulberry), raggiungibili poco dopo: aggiunto **un secondo tentativo dopo 5 secondi** per gli errori di rete (mai per risposte HTTP o sfide anti-bot) e il motivo dell'errore nel log | Fatto |
| 05/12/2026 | Claude | PR #117 unita (CI verde): una sola ripetizione dopo 5 s per errori di rete (DNS, reset, timeout), mai per risposte HTTP né per protezioni anti-bot; il motivo dell'errore finisce nel log. |
| 05/12/2026 | Claude | **Hermès nel radar (nuova famiglia `curated_official_pages`)**. Il sito ufficiale talents.hermes.com (Oracle) non ha sitemap né JSON-LD e l'API interna non si usa; WTTJ blocca i lettori automatici (CloudFront 403, non aggirato). Le pagine ufficiali delle offerte trovate con la ricerca web vanno in `hunt2-preview/radar/curated.json`; il radar le riapre a ogni giro (titolo da og:title, chiusa = rimando a /errors/404 → tolta). Nessuna data inventata: `published_at` solo se visibile sulla pagina. Etichetta card: «Pagina ufficiale del brand · trovata con ricerca web». Prime 6 pagine verificate dal vivo (Welcomist Internship Milano, Department Manager Roma, Compliance Coordinator Italia, 3 stage Generation H USA). LVMH: pagine non verificabili da lettore automatico (404), Armani: SuccessFactors con robots `Disallow: /` → restano fuori. Le nuove pagine Hermès si aggiungono nei giri autonomi. |
| 05/12/2026 | Claude | PR #118 unita e radar rigirato: 6 offerte Hermès nel file pubblico (47/48 fonti; Mulberry 502 temporaneo di Lever). **Correzione di onestà**: le pagine Hermès restano online anche dopo la scadenza (lo stato si vede solo nell'app del browser), quindi la card non dice più «Controllata» ma «Pagina ufficiale online · conferma l'apertura sul sito». Department Manager Roma: data visibile sulla pagina ufficiale (28/07/2026) → fuori finestra. Aggiunte 6 pagine (Venezia, Firenze ×2, Italia ×3). Nuova regola generale: un'offerta già nota la cui data vera risulta più vecchia di 20 giorni viene tolta subito. |
| 06/12/2026 | Claude | Giro autonomo: radar 48/48 fonti, 2.857 offerte (398 in Italia), 11 Hermès (Roma uscita per data vera, come previsto). Classificazione: 22 offerte italiane senza area ora classificate (trasporti/flussi, stock specialist, scarnitura, costing, sample operations, QC, multibrand, category specialist, privacy officer, corporate security, system expert); i trattini bassi nei titoli («Product Assistant_Maternity») non bloccano più le regole. «Vestiarista» resta volutamente senza area. |
| 06/12/2026 | Claude | Giro 16:37: radar 48/48 (2.828 offerte, 391 in Italia). Issue #121 aperta dal controllo del **vecchio** radar (`hunt-radar.yml`, app Vercel): GitHub ne ha saltato gli avvii per 9 ore, ripartito alle 13:24; si chiude da sola. LVMH riesaminato: la sitemap non elenca le offerte e ogni pagina offerta risponde 404 ai lettori automatici, anche quelle recenti; non si imita un browser → LVMH resta fuori. Classificazione: altre ~35 offerte con area (francese: achats, développement produit/cuir/trims, douane, coupeur, polisseur, mécanicien, consolidation, sécurité & sûreté; part time sales, client ambassador, client engagement/activation, BI, inventory). |
| 07/12/2026 | Claude | **Guasto Prada trovato e corretto.** Dal 01/12 `jobs.pradagroup.com/sitemap.xml` rimanda a `jobs.1913group.com` (il gruppo Prada ora si chiama 1913 Group): il radar scartava tutti gli annunci (host diverso) e considerava il giro riuscito, così le offerte Prada/Miu Miu uscivano una dopo l'altra alla scadenza dei 7 giorni (Prada Group 60→21, Prada 29→4, Miu Miu 15→4). Correzione: board sul nuovo host (robots.txt ok, 277 annunci, stesse pagine SuccessFactors con microdata) e nuova regola: una sitemap che non elenca più nessun annuncio sugli host dichiarati è un **errore** visibile in `sources_failed`, non un successo silenzioso. Verificate dal vivo tutte le 13 fonti sitemap (nessun falso allarme). |
| 08/12/2026 | Claude | **Sblocco Supabase verificato (sola lettura, con ok dell'utente).** `quota_control.suspended=false`, ultimo HTTP 200, ripartenza automatica alle 03:39 UTC dopo 3 controlli riusciti; livello `minimal` (il più prudente, scelto dal controllore entro il budget). **Prima verifica a runtime delle funzioni pubblicate il 24/11**: 8 su 13 hanno già girato (ats-board-scan 5 volte, match-refresh 2, brand-website-repair, fashion-brand-discovery, source-discovery, successfactors-public, vacancy-monitor); le altre 5 non sono ancora in calendario a questo livello. Consumi stimati oggi 6,3 MB su 100 MB di budget. Database: 222 offerte riverificate nelle ultime 24 ore (ultima alle 07:07). Routine autonoma fino all'8/12 disattivata come previsto. Radar pubblico: 44/48 fonti nel giro notturno (4 errori di rete temporanei). |
| 09/12/2026 | Claude | Su richiesta dell'utente («radar completo», giri anche più volte al giorno): attività autonoma riattivata, 6 giri al giorno fino al 23/12. Nuova **mappa di copertura** `v2/docs/HUNT_RADAR_COPERTURA.md` con la lista concordata di 22 marchi. Prima aggiunta: **H&M Group** (SmartRecruiters pubblico `HMGroup`, 1.511 annunci). Verificati e rimandati: Zegna (sitemap ferma al 2025, pagine 404), Zalando (sitemap ok ma pagine senza JSON-LD), Mytheresa e Inditex (rimandano ad altri domini). |
| 09/12/2026 | Claude | Giro 19:37: **Mytheresa nel radar** (17 offerte: Monaco/Aschheim, Lipsia, New York; 2 stage). Nuova modalità `listing_format: html` per le fonti sitemap_jsonld: elenco ufficiale in HTML con pagine successive (`next_page_regex`), usata quando la sitemap è vietata dal robots.txt. Nuova opzione `ignore_date_posted`: Mytheresa scrive la data del giorno in ogni pagina, quindi la data non si usa e la card dice «rilevata». Etro verificato: portale ADP composto nel browser → bloccato per ora. Avviso #125 Supabase: solo prudenza (livello minimal finché le misure non sono affidabili), consumi 24 MB/giorno su 100. |
| 10/12/2026 | Claude | GitHub non aveva avviato il radar da 12 ore: avviato a mano alle 07:37 (50/50, 3.213 offerte). Aggiunti **L'Oréal** (careers.loreal.com, 1.482 annunci, JSON-LD con date verificate a campione; marchi Luxe riconosciuti: Giorgio Armani Beauty, YSL Beauty, Valentino Beauty, Prada Beauty, Lancôme…), **Puig** (jobs.puig.com, 194, SuccessFactors) e **Rolex/Tudor** (carrieres-rolex.com, 187, SuccessFactors). `MAX_JOBS` portato da 4.000 a 6.000 (circa 3 MB di jobs.json). Avviso #128 = vecchio radar, si chiude da solo. |
| 10/12/2026 | Claude | Su richiesta dell'utente («LVMH è importantissimo»): aggiunte le Maison LVMH con portale proprio leggibile: **Sephora** (feed RSS ufficiale da 12 MB, 1.216 annunci, 178 in Italia), **LVMH Perfumes & Cosmetics** (SmartRecruiters pubblico, 63 annunci USA/Canada) e **DFS** (SuccessFactors). Verificati: Tiffany 403; lvmh.com sempre 404 per le pagine offerta. Swatch Group chiude la connessione al client del radar (non aggirato). LuisaViaRoma: certificato del sottodominio carriere non valido; Estée Lauder: 502 dal proxy. Radar riavviato a mano alle 19:37 (53/53, 3.931 offerte). |
| 10/12/2026 | Claude | **Guasto corretto**: il primo giro con Sephora è fallito prima di pubblicare perché il controllo del workflow accettava al massimo 4.000 offerte, mentre `MAX_JOBS` era già 6.000 (PR #129). Allineato a 6.000 e aggiunto un test che confronta i due limiti, così non può ricapitare. Il file pubblico non era stato toccato (restava quello delle 18:37). |
| 11/12/2026 | Claude | Sephora, LVMH P&C e DFS pubblicati (56/56 fonti, 4.339 offerte, 403 in Italia, Sephora 130 al primo giro). Radar riavviato a mano alle 07:37 (dati di 7 ore). **Zalando nel radar** (160 annunci): nuova lettura dei campi visibili di una pagina ufficiale senza JSON-LD (`location_label`: titolo dall'<h1>, luogo dal campo «Location»), senza data → «rilevata». |
| 11/12/2026 | Claude | Con il «sì» esplicito dell'utente: nuova famiglia **`curated_web_search`** per le Maison che pubblicano solo su lvmh.com (Louis Vuitton, Dior, Fendi, Bulgari, Loro Piana…). lvmh.com risponde 404 ai lettori automatici, quindi nessuna pagina viene aperta: le offerte trovate con la ricerca web vanno in `curated.json` con `last_seen`, restano finché la ricerca le ritrova (al massimo 7 giorni) e la card dice «Trovata con ricerca web · verifica sul sito ufficiale» / «Non verificabile in automatico». Date solo se mostrate dalla pagina ufficiale. Primo carico: 4 offerte (3 trainee Bulgari, Istituto dei Mestieri d'Eccellenza Venezia); quasi tutte le altre offerte LVMH indicizzate hanno date più vecchie di 20 giorni. |
| 11/12/2026 | Claude | **Guasto corretto** (le email «Run failed» all'utente): il giro delle 07:56 è fallito perché un sito ha chiuso a metà la risposta di una pagina (`http.client.IncompleteRead`), un tipo di errore non gestito che fermava tutto il radar. Ora ogni risposta interrotta diventa un normale errore di rete della singola pagina (un nuovo tentativo, poi la pagina si salta). Test in `test_closed.py`. Giri autonomi portati a 9 al giorno su richiesta dell'utente. |
| 11/12/2026 | Claude | App (punto 2 del piano, strada «nel browser» scelta dall'utente): le offerte del radar nella pagina Opportunità con account vengono confrontate con i CV dell'utente direttamente nel browser (`radar-cv-match.mjs`, riusa `scoreCvForJob`): prima quelle collegate alle esperienze, ogni card dice quale CV è più adatto e perché, mai percentuali; fino a 24 offerte invece di 12. Nessuna scrittura su Supabase (solo lettura dei CV dell'utente). Test unitari 4/4 e prova end-to-end su dati finti 35/35 con il nuovo controllo «confrontate con il CV». L'utente ha scelto di non creare per ora l'account di prova. |
| 11/12/2026 | Claude | **Con autorizzazione esplicita dell'utente («sì, autorizzo»)**: integrazione del radar nel database, perché le offerte del radar abbiano lo stesso matching e lo stesso dossier delle altre. Nuova Edge Function `hunt-radar-import` (legge il jobs.json pubblico da GitHub, scrive `jobs` con le stesse colonne degli altri scanner, crea i marchi mancanti come non monitorati, chiude le offerte sparite dal radar solo con un file fresco; le offerte da ricerca web restano `active_likely` «DA VERIFICARE SUL SITO»; nessuna descrizione inventata: la riempie `hunt-description-repair` dalla pagina ufficiale). `hunt-match-refresh` legge ora le offerte a pagine (fino a 12.000, prima si fermava a 1.000-2.000). Migrazione `20261211120000_hunt_radar_import.sql`: indice su `primary_apply_url`, livelli del guardiano consumi e cron ogni 6 ore (02:52, 08:52, 14:52, 20:52 UTC), spento se il guardiano ha sospeso HUNT. Test: 6 node + deno check, matcher 37 + equivalenza 2, SQL (con test dedicato). |
| 11/12/2026 | Claude | **Produzione (con autorizzazione «sì, autorizzo»):** migrazione `hunt_radar_import` applicata; `hunt-radar-import` e `hunt-match-refresh` (v24) pubblicate e fissate al commit 654ce82. Import manuale in 4 giri: 4.877 offerte del radar nel database (1500+1500+1500+347 nuove, 30 già presenti), 57 marchi creati, 0 errori. Primo matching: 4.973 offerte valutate ma 4.834 senza testo («missingDetails»), quindi nessuna nuova raccomandazione. **Correzione (PR #140):** `hunt-description-repair` legge ora il testo ufficiale delle offerte del radar (API SmartRecruiters/Lever/Greenhouse, JSON-LD, microdata SuccessFactors; redirect solo sullo stesso dominio), solo per quelle compatibili con famiglie di ruolo e città degli utenti, 30 per giro; ritenta dopo 7 giorni. Pubblicata (v4, commit 91cff6b); primi due giri: 55 testi letti su 60. Per il recupero iniziale è stato attivato un cron **temporaneo** `hunt-radar-desc-backfill-temp` ogni 2 minuti, da rimuovere a recupero finito. | Verificato in produzione |
| 11/12/2026 | Claude | Recupero testi radar finito (cron temporaneo rimosso): 290 testi ufficiali letti, 55 pagine non leggibili (ritentate dopo 7 giorni). PR #141: `hunt-description-repair` più leggera (da ~7 a ~2 MB a giro). Matching: raccomandazioni da **3 a 138** (135 nuove). PR #142: `hunt-match-refresh` chiede le impronte delle descrizioni a blocchi di 1000 (prima superava i limiti e rileggeva tutto, ~10 MB a giro); ora un giro senza novità legge ~0,3 MB (v25, commit 3e8bf7a). App: la lista separata «Dalle fonti ufficiali del radar» compare solo se il database è in ritardo; altrimenti le offerte del radar sono nel feed principale con compatibilità e dossier. E2E 35/35. | Verificato in produzione (app: dopo pubblicazione) |
| 11/12/2026 | Claude | **Dossier (richiesta esplicita dell'utente, PR #145):** «Per approfondire» con due pulsanti «+» vuoti diventa «Cosa farai» / «Cosa ti chiedono», leggibili subito (prime 4 voci, conteggio dei requisiti già nel CV scelto, elenco completo solo se c'è altro). | Unito |
| 11/12/2026 | Claude | **Brand da contattare:** compaiono solo brand con uno sviluppo commerciale (negozio, pop-up, nuovo mercato, showroom, nuova linea, investimento) negli ultimi **45 giorni**; le verifiche di profilo o contatti non contano come notizia. Nuovo file `data/outreach_fresh_signals.json` (curato da HUNT dalle Fashion News datate già raccolte ogni giorno), unito a `chatgpt_outreach.json` da `build-outreach-public.mjs`. Prima lista: OMNES, Finisterre, Mithridate, ARA MOTTA, ARMARIUM (primo negozio a Milano), Sara Battaglia, Completedworks, Lady Pipa, Byan; esclusi FiveFourFive e gli altri con notizie di mesi fa. Contatti non verificati lasciati vuoti («canale ufficiale da individuare»). Aggiornamento quotidiano aggiunto ai giri automatici. | Unito |
| 11/12/2026 | Claude | **Brand da contattare per città** (osservazione dell'utente: «perché tutti a Londra?»): ogni brand ha le sue città (`cities`); l'app mostra solo quelli nelle città scelte dalla persona (modificabili dal Profilo), prima le città preferite e poi quelle per un trasferimento, con l'etichetta sulla card. Aggiunti ViBi Venezia e Flower Mountain (Roma). Per l'utente: 6 brand a Milano/Roma, poi 5 a Londra. | Unito |
| 11/12/2026 | Claude | **Scelte modificabili** (richiesta dell'utente: «tutto in base a quello che la persona sceglie all'inizio, che poi può anche cambiare»): prima aree e città si sceglievano solo al primo accesso. Ora il Profilo mostra aree e città e ha «Modifica aree e città», che riapre le stesse domande già compilate (senza CV); al salvataggio le altre impostazioni restano intatte. Il matching si riallinea al giro successivo (l'impronta delle preferenze cambia), brand e radar subito. E2E 38/38. | Unito |
| 11/12/2026 | Claude | App (scelte dell'utente 4, 8, 9): **Novità dall'ultima visita** in Opportunità (striscia in alto + etichetta «Nuova» sulle posizioni viste dopo l'ultima visita; memoria per dispositivo; tolto il conteggio delle 24 ore, una richiesta in meno); **Fashion News «Per te»** (notizie che citano le città scelte, in italiano o inglese, o i brand delle posizioni consigliate; «Tutte» a un clic); tolta la scritta tecnica «Beta connected · Supabase». Modulo `personal-feed.mjs` con test. E2E 38/38. | Unito |
| 11/12/2026 | Claude | **Lettera di presentazione nel dossier** (scelta 6 dell'utente): generata nel browser con il motore deterministico già testato (nessun deploy, nessun costo, il CV non esce dall'account), solo da prove del CV confermato collegate all'annuncio; oggetto e testo modificabili, salvataggio esplicito (mai sovrascritto in automatico), copia, «da quali parti del CV viene». Tolta una forma al femminile fissa dal motore («mi ha portata»). Test `cover-letter.test.mjs`; E2E 38/38. | Unito |
| 11/12/2026 | Claude | **Candidature come agenda** (scelta 3 dell'utente): «In agenda» con i prossimi passi (solleciti, colloqui, scadenze; in ritardo evidenziati; «Fatto»; «Aggiungi al calendario» con file .ics e avviso 1 ora prima), calendario del mese con i giorni degli impegni, percorso di ogni candidatura (Da preparare, Inviata, Da sollecitare, Colloquio, Offerta, Chiusa) con data di invio, prossimo passo, data e note modificabili. «Già candidata» propone il sollecito a 12 giorni. Usa la tabella `applications` già esistente (nessuna migrazione). Modulo `applications-agenda.mjs` con test; E2E 38/38 con una candidatura di prova. | Unito |
| 11/12/2026 | Claude | **Brand da contattare – contatti ufficiali** (scelta 7): se non c'è un'email verificata ma esiste la pagina carriere ufficiale, la scheda la mostra («Apri la pagina carriere»); sempre presente «Cerca il brand su LinkedIn» come semplice ricerca (non un profilo dichiarato). Pagine carriere verificate sui domini ufficiali: Finisterre, Lady Pipa; sito ufficiale per OMNES. Per gli altri nessun contatto inventato. | Unito |
| 11/12/2026 | Claude | **App installabile e notifiche: rimandate su decisione dell'utente** («niente app, poi la faremo»). Proposta pronta per quando si riprende: prima app installabile dal sito (gratis, notifiche web push: tabella degli indirizzi, funzione di invio con chiave segreta, avvio dopo il matching), poi eventualmente App Store/Google Play (99 $/anno Apple, 25 $ una tantum Google). Nessuna modifica a Supabase fatta. | Rimandato |
| 11/12/2026 | Claude | **Opportunità per città** (osservazione dell'utente: «molti Londra, Parigi e poco il resto»; per lei 80 a Parigi e 22 a Londra contro 24 a Milano e 7 a Roma): le città preferite in cima, le città per un trasferimento in una sezione separata sotto (prime 6, «Mostra tutte»); letti fino a 250 abbinamenti invece di 100 per non perdere le città preferite. E2E con una posizione a Parigi. | Unito |
| 11/12/2026 | Claude | **Candidature più chiare e titoli uniformi** (osservazioni dell'utente: «non ho capito», «font diversi», «pagine scollegate»): ogni candidatura è una riga con una frase semplice su dove sei e cosa fare dopo, il percorso a tappe visibile (Da preparare → Inviata → Colloquio → Offerta → Chiusa), un pulsante per il passo successivo («Segna come inviata», «Ho un colloquio», «Ho ricevuto un’offerta») e i campi solo dietro «Aggiorna», con domande in italiano semplice. Titolo di pagina nello stesso stile serif su tutte le pagine. | Unito |
| 11/12/2026 | Claude | **Brand da contattare – analisi ed email** (osservazioni dell'utente): «Il brand» ora ha 4 blocchi: 1 Cosa è successo (fatto più recente, data e fonte; il vecchio racconto editoriale solo se non c'è niente di più nuovo), 2 Cosa significa per il brand (per tipo di evento), 3 Perché può interessarti (città scelte, aree, CV confermato), 4 Perché scrivere adesso (età reale della notizia e costo dell'attesa). Email: apre con la notizia datata citata dalla fonte, collega l'evento al lavoro in cui crescere, propone stage/junior nella città del brand e un colloquio di 15 minuti; formazione scritta in modo naturale. ARMARIUM: racconto aggiornato al primo negozio. Modulo `outreach-why.mjs` con test. | Unito |
| 11/12/2026 | Claude | **Lettera di presentazione più forte** (osservazione dell'utente: «basica, non ha leva della perdita, non dà niente di te all'azienda»): nuova struttura in `cover-letter.mjs` — perché questo ruolo e perché adesso (notizia recente di business dell'azienda dagli ultimi 75 giorni, citata con fonte e data, altrimenti le attività chiave dell'annuncio), le prove dal CV confermato collegate alle attività, la formazione, cosa porto al team e il costo di non incontrarmi («un aiuto reale da subito, senza dover partire da zero»), proposta di colloquio. Nessun tratto personale o risultato inventato. Pulsante «Genera una nuova versione» con spiegazione. Motore: nuova funzione `letterEvidence`. | Unito |
| 11/12/2026 | Claude | Osservazioni dell'utente: **niente vendita in negozio** («il retail non è il beauty advisor»): `isStoreFloorRole` esclude beauty advisor, sales/client advisor, store manager, stock associate ecc. da opportunità, esplorazione e radar (per HUNT «Retail» = lavoro in sede). **Agenda reale**: nascoste le 10 voci «Da preparare» create l'8/11 da una vecchia versione (non cancellate); percorso vero (Candidatura inviata → Primo colloquio → Secondo colloquio → Prova o case study → Colloquio finale → Offerta → Esito) in `metadata.step`; «Ho un colloquio» chiede tappa, data e persona; «Com'è andata?» con le scelte reali; messaggi pronti (ringraziamento entro 2 giorni dal colloquio, sollecito dopo 12 giorni dall'invio o 6 dal colloquio) da copiare o aprire nell'email, «L'ho inviato» programma il promemoria successivo. Moduli `agenda-messages.mjs` + test. | Unito |
| 11/12/2026 | Claude | **Testi più naturali** (osservazione dell'utente: «non come un compito con le cose tra parentesi»): email ai brand che apre con «Sto seguendo con interesse il percorso di X, in particolare l’apertura del vostro primo negozio a Milano» e propone subito stage o posizione junior; lettera senza titoli di articoli, fonti o parentesi («Seguo con interesse la crescita di X…», solo se la notizia è riconoscibile come aperture, crescita, collezioni o nuovi progetti); progetti raccontati come «Nei miei progetti universitari ho approfondito…» senza nominare il progetto; preposizioni articolate corrette. Limite: restano testi a regole fisse (vedi proposta IA). | Unito |
| 11/12/2026 | Claude | **Scheda candidatura dei brand rifatta** (osservazione dell'utente: «il layout non mi piace, non dà valore»): «La tua candidatura a X» in 4 passi numerati — 1 Il CV da allegare (consiglio in una riga), 2 Cosa far emergere di te (righe semplici: attività, «Esperienza: …» o «Progetto universitario», niente nomi tecnici), 3 Email pronta, 4 Dove contattare il brand; tolte le etichette tecniche («CONTATTO MIRATO · ALTA», «DA PREPARARE»); «Torna al testo di HUNT» e «L'ho inviata» al posto di pulsanti poco chiari. **Decisione dell'utente sull'IA**: per ora niente (costo stimato con Opus 5.5 ~4 centesimi a testo); da valutare quando gli utenti cresceranno, con limite di spesa. | Unito |
| 11/12/2026 | Claude | **Agenda come diario** (osservazione dell'utente: «non è immediato, ogni volta c'è un passo, come per il colloquio da Valentino»): ogni candidatura mostra in alto una scheda «Adesso» con la cosa da fare ora e un solo pulsante principale (segnare un colloquio, preparare il ringraziamento o il sollecito, segnare l'esito), sotto il diario dei passi già fatti con le date (inviata → colloquio → ringraziamento → sollecito → esito). Nuove funzioni `timelineOf` e `nowStep` in `applications-agenda.mjs`, test e verifica E2E 38/38. | Unito |
| 11/12/2026 | Claude | **Lettera e email ai brand riscritte sul CV, senza IA** (richiesta dell'utente: «una base solida in base al CV, non uguale per tutti, che poi l'utente può cambiare»). Nuovo modulo `cv-story.mjs`: sceglie l'esperienza e il progetto più vicini all'annuncio, riporta le parole del CV quando sono in italiano (con l'articolo giusto) e le traduce in frasi fisse quando sono in inglese; studi con «presso l'Università…»; strumenti e lingue solo se scritti nel CV e, nella lettera, solo se chiesti dall'annuncio («Uso Excel a livello avanzato e parlo inglese fluente, come richiesto nell'annuncio»). Eliminate le frasi bocciate («Mi ha colpito che l'annuncio…», «familiarità concreta», «voglia di imparare», «Sto seguendo con interesse…»). Email: «mi chiamo… candidatura spontanea…», poi «Ho visto che avete aperto da poco…», poi il percorso dal CV. Formule neutre rispetto al genere. Test nuovi in `cv-story.test.mjs`, E2E 38/38. | Unito |
| 12/12/2026 | Claude | **Agenda più immediata** (osservazione dell'utente: «non ho proprio capito come farlo»): in alto una guida in 3 passi (ti candidi → segni cosa succede → HUNT ti ricorda i passi) e il pulsante «+ Aggiungi una candidatura» per quelle fatte fuori da HUNT (brand, ruolo, città, data; nessuna modifica al database, `job_id` vuoto e dati in `metadata`). Su ogni candidatura il percorso a tappe e la domanda «Cosa è successo?» con risposte pronte da toccare (es. «Mi hanno chiamato per un colloquio» → chiede solo la data; «Mi hanno detto di no»; «Nessuna risposta: scrivi un sollecito»; dopo il colloquio «Scrivi il ringraziamento», «Ho ricevuto un'offerta»). Calendario spostato sotto, in «Le prossime date». Funzioni `quickChoices` e `manualApplication` con test; E2E 38/38. | Unito |
| 12/12/2026 | Claude (autorizzato dall'utente: «facciamo solo notifiche su tutto anche sulle news») | **Notifiche sul telefono** (Web Push, senza app da scaricare; su iPhone dopo «Aggiungi alla schermata Home»). Profilo → «Notifiche sul telefono»: Attiva/Disattiva, notifica di prova, 4 scelte (Candidature, Offerte nuove per te, Fashion News, Brand da contattare) salvate in `career_preferences.preferences.notifications`. Nuovi file: `sw.js`, `manifest.webmanifest`, icone, `push-client.mjs`. Migrazione `20261212100000_hunt_push_notifications.sql` (tabelle `push_subscriptions`, `notification_log`, funzione `hunt_save_push_subscription`, cron `hunt-push-notify` alle 8:31, 12:31, 18:31 ora italiana). Edge Function `hunt-push-notify` con regole in `notify-plan.mjs` (mai due volte la stessa notifica, al massimo 3 per giro, candidature prima). Le chiavi VAPID sono generate dalla funzione stessa al primo avvio e salvate direttamente nel Vault di Supabase (`hunt_vapid_private_key`, `hunt_vapid_public_key`): la chiave privata non passa mai da persone, chat o repository; il browser legge solo la pubblica con `hunt_vapid_public_key()`. | Unito |
| 13/12/2026 | Claude (giro automatico) | **Radar fermo per un test «a orologeria»**: `test_feeds.test_feed_job_is_labelled_as_official_feed` usava la data di oggi e l'esempio del 23/11 superava la finestra di 20 giorni, quindi due giri del radar (13/12) si sono fermati ai test. Test con una data fissa; codice del radar invariato. | Unito |
| 14/12/2026 | Claude (richiesta dell'utente: «domande più personalizzate» e «cancelliamo il mio account come se dovessi farlo da zero») | **Domande iniziali più personali** (passo «Conosciamoci»): situazione di studio, tipo di contratto, quando puoi iniziare, lingue con livello, brand che ami e da evitare; modificabili da Profilo → «Modifica preferenze». Usi: i brand da evitare spariscono da Opportunità e Brand da contattare, quelli amati salgono in cima; niente stage curricolari a chi ha finito gli studi; niente stage a chi cerca solo contratti; la data d'inizio entra nella lettera e nell'email. Modulo `member-preferences.mjs` con test. **Profilo → «Elimina il mio account»** (doppia conferma con la parola ELIMINA): cancella i file dei CV dallo Storage con la sessione dell'utente, poi `hunt_delete_my_account()` (migrazione `20261214100000`, test SQL) cancella l'account e, a cascata, tutti i dati. Frase delle notifiche riscritta. E2E 38/38. | Unito |
| 14/12/2026 | Claude (autorizzato dall'utente: «sì facciamo tutto») | **Brand da contattare automatici**: Edge Function `hunt-outreach-signals` ogni 6 ore legge solo titoli e link delle Fashion News degli ultimi 45 giorni e tiene le mosse commerciali (primo negozio, pop-up, nuovo mercato, showroom, nuova linea, investimento) di brand indipendenti in una città citata nel titolo; esclusi i grandi gruppi e le loro maison. Tabella pubblica `outreach_auto_signals` (migrazione `20261214110000`, cron `hunt-outreach-signals-6h`). L'app unisce questi brand a quelli verificati a mano (che hanno la precedenza); anche le notifiche li usano. Regole in `outreach-auto.mjs` con test su titoli reali. Applicata in produzione la funzione `hunt_delete_my_account` (verificato: tutte le tabelle collegate all'account si cancellano a cascata). | Unito |
| 14/12/2026 | Claude (richiesta dell'utente: «vai con i siti ufficiali dei brand», niente servizi a pagamento) | **Scoperta automatica delle bacheche ufficiali**: `hunt2-preview/radar/discover.py` + workflow giornaliero `hunt-radar-discovery.yml`. Per ogni brand di `brand-seeds.json` (≈100 marchi di moda e lusso con il sito ufficiale) legge home e pagina carriere (robots.txt rispettato, mai anti-bot), raccoglie i link pubblicati dal brand verso Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Teamtailor, tiene solo bacheche con almeno un annuncio e le aggiunge a `boards.json` con la nota di dove è stato trovato il link; ricontrolla ogni 21 giorni (`discovery-state.json`). Il push di `boards.json` avvia il radar. Adzuna valutato e scartato: senza carta solo 25 chiamate di prova. Giri automatici di Claude ridotti a 3 al giorno (8:37, 13:37, 19:37) per contenere i consumi. | Unito |
| 14/12/2026 | Claude | **Primo giro della scoperta bacheche: 0 trovate su 40 brand.** Difetto: `discover.py` scriveva «nessun link» anche quando il sito non rispondeva (blocco, anti-bot, errore), quindi il risultato non distingueva i due casi. Ora registra `site_unreadable` per i siti che non hanno risposto e stampa il risultato di ogni brand; lo stato del primo giro è stato azzerato per ricontrollare i 40 brand con la nuova distinzione. | Unito |
| 14/12/2026 | Claude (richiesta dell'utente: «questa funzione non ci deve essere») | **Pagina di accesso senza «Esplora le opportunità senza account»**: tolti pulsante e spiegazione; frase «bucket privato» riscritta («I tuoi CV sono privati: li vedi solo tu»). Il codice della modalità senza account resta ma non è più raggiungibile; tolto il percorso E2E «senza account», aggiunto un controllo che il pulsante non ricompaia (E2E 34/34). **Problema trovato all'iscrizione:** nei log di Supabase la conferma email rimanda a `http://localhost:3000` (Site URL del progetto), quindi dopo il clic il telefono dice «server non trovato»; l'account però risulta confermato. Da correggere in Supabase → Authentication → URL Configuration (Site URL e Redirect URLs con l'indirizzo di hunt2-preview). | Unito |
| 14/12/2026 | Claude (richiesta dell'utente: «tutti questi sistemi si leggono») | **Scoperta dei siti carriere oltre le 6 piattaforme.** Secondo giro su 40 brand: 15 siti non leggibili (blocco o nessuna risposta), 25 leggibili ma senza link a Greenhouse, Lever, Ashby, SmartRecruiters, Workable o Teamtailor. `discover.py` ora: (1) segna `covered_by_group` i brand già letti dal sito del gruppo (`brands_from_hiring_org` di `boards.json`: Diesel e Marni → OTB, Moncler e Stone Island → Moncler Group, Tod's → Tod's Group, Versace → Prada Group, Pomellato → Kering); (2) per gli altri prova i siti carriere a cui il brand rimanda (SuccessFactors, Workday, inRecruiting, Teamtailor, Personio, domini jobs./careers.) e i sottodomini carriere del dominio ufficiale del brand (jobs., careers., career., carriere., lavoraconnoi.), anche quando il sito principale blocca; (3) tiene un sito solo se la sua sitemap pubblica elenca pagine che dichiarano un JobPosting schema.org, e lo aggiunge come fonte `sitemap_jsonld`. robots.txt sempre rispettato, niente aggiramento di blocchi. Stato azzerato per ricontrollare. | Unito |
| 14/12/2026 | Claude (richiesta dell'utente: «tutto quello che l'utente risponde deve essere utilizzato») | **Domande iniziali: ogni risposta ha un effetto.** Tolta «Cosa vorresti trovare nel prossimo lavoro» (usata solo dalla funzione IA spenta; la colonna resta nel database). «Tipo di azienda» ora ordina le offerte: a parità di compatibilità prima i brand amati, poi maison e grandi gruppi o brand indipendenti secondo la scelta (`rankBoost`, `isLargeHouse` in `member-preferences.mjs`); tolto il doppione «Non ho preferenze» (= «Entrambe»). «Cosa vuoi evitare»: tutte e 7 le scelte nascondono i titoli corrispondenti anche nell'app (offerte, esplorazione e radar), comprese «Social o content» e «Ruoli operativi o logistici» che prima non facevano niente (`AVOID_RULES`). Una riga di spiegazione sotto ognuna delle 20 aree professionali. **Difetto corretto:** chi caricava il CV all'iscrizione saltava la seconda schermata «Conosciamoci» (è successo all'utente il 14/12); ora arriva sempre e il CV si apre subito dopo. Livello lasciato com'è su decisione dell'utente. Test nuovi, E2E 34/34. | Unito |
| 14/12/2026 | Claude | **Scoperta siti carriere, terzo giro (40 brand):** 2 siti nuovi aggiunti al radar (Yoox Net-a-Porter → career.luxexperience.com, Pandora → careers.pandoragroup.com), 8 brand già coperti dal gruppo (Diesel e Marni → OTB, Moncler e Stone Island → Moncler Group, Tod's → Tod's Group, Versace → Prada Group, Pomellato → Kering, Vhernier → Richemont), 9 siti non leggibili, 21 leggibili senza un sito carriere con sitemap e JobPosting. | Unito |
| 15/12/2026 | Claude (richiesta dell'utente: «prima le domande e come ultima cosa il CV», «ogni risposta realmente associata») | **CV come ultimo passo delle domande**: tolto dalla prima schermata; è la sezione 8 (facoltativa) di «Conosciamoci», caricato al salvataggio e poi aperto nel Profilo per la lettura (`uploadSignupCv`). Chi non lo carica risponde comunque a tutte le domande. **Lingue usate davvero** (prima solo salvate): le offerte che chiedono una lingua non indicata, o indicata a livello base, vanno dopo le altre e mostrano «Chiede francese: non è tra le lingue che hai indicato» (`requiredLanguages`, `missingLanguages`, `orderScore`); le lingue dichiarate completano quelle del CV in lettera ed email (`withDeclaredLanguages`, livello base escluso). Corretto un errore della PR #178: i numeri delle sezioni della prima schermata erano stati cambiati per sbaglio (ora 1-4 e 1-8, con controllo E2E). Test nuovi, E2E 34/34. | Unito |
| 15/12/2026 | Claude (richiesta dell'utente: «solo cose che il CV non può vedere», «tutto collegato») | **«Conosciamoci» rifatto: 4 passi.** Prima schermata invariata. Seconda: 1 settori da evitare (fast fashion, beauty, gioielli e orologi, sportswear, ottica, e-commerce multimarca → `SECTOR_RULES`, nascondono offerte, esplorazione, radar e brand da contattare), 2 lavori da non fare (7 scelte → `AVOID_RULES`), 3 data d'inizio (lettera ed email), 4 CV facoltativo. Tolte: contratto, università, lingue, interessi, tipo di azienda, brand amati ed evitati; al salvataggio le vecchie risposte di queste domande vengono azzerate (niente filtri nascosti). **Dal CV**: lingue (`cvLanguages`, ordinamento e nota sulle offerte) e iscrizione all'università dalla fine degli studi (`cvStudyStatus`, stage curricolari); `cv-interpreter.js` ora conserva la fine degli studi e la scheda Formazione del CV ha il campo «Fine degli studi» per correggerla. Test nuovi (157), E2E 34/34. Notifiche (Edge Function) non ancora allineate ai settori. | Unito |
| 15/12/2026 | Claude (autorizzato dall'utente: «fallo») | **Notifiche allineate a «Conosciamoci»**: offerte e brand da contattare nelle notifiche escludono settori e lavori da evitare, con le stesse regole dell'app (`notify-plan.mjs` importa `hunt2-preview/member-preferences.mjs`). Edge Function `hunt-push-notify` pubblicata (versione 3) fissata al commit 92b6558. | Unito |
| 15/12/2026 | Claude (scelta dell'utente: «A, gratis», regole dal prompt che ha trovato) | **Lettera di presentazione con le regole del prompt, senza IA** (`cover-letter.mjs`): intestazione con nome, email, telefono e città presi dal CV (email dell'account se il CV non la riporta; un dato mancante viene omesso, mai un segnaposto), luogo e data, destinatario generico; apertura con la notizia recente dell'azienda o con le attività dell'annuncio nelle sue parole; prove dal CV e i suoi numeri scritti in italiano («In numeri: …»); chiusura sicura («Possiamo parlarne in un colloquio quando vi è più comodo»); meno di 300 parole; niente trattini lunghi né frasi fatte (`BANNED`, controllato nei test). Pulsante **«Scarica in Word»** (`docx-letter.mjs`, .docx creato nel browser senza librerie: Calibri 11, nome 16 grassetto, contatti 10, margini 1 pollice, interlinea 1,15, 6 pt dopo, allineato a sinistra), file «Lettera di presentazione Brand Cognome.docx». Verificato aprendo il file con python-docx e LibreOffice. Test 159, E2E 34/34. | Unito |
| 15/12/2026 | Claude (modello: la lettera che l'utente ha mostrato come «esempio perfetto», 1913 Group; il file non è nel repository) | **Lettera sul modello dell'esempio**: lingua dell'annuncio (annuncio in inglese → lettera in inglese, `letter-en.mjs`; in italiano stessa struttura). Intestazione «email | telefono | città», data, «Hiring Team / Team di selezione» e azienda; 1) il ruolo nell'azienda con le parole dell'annuncio (`roleDuty`), perché ci si candida, gli studi con la data di fine; 2) studi e progetti con il nome del brand del progetto e gli strumenti del CV; 3) esperienza principale con le date (`cv-interpreter.js` ora legge «11/2025 - 02/2026» e l'intestazione «Esperienze») e le attività del CV, poi l'esperienza precedente; 4) lingue dal CV, data d'inizio, grazie e «how I can support the … team». Riga vuota tra i paragrafi nel Word, file «Cover letter Brand Cognome.docx» per le lettere in inglese. Test solo con un CV inventato. Test 159, E2E 34/34. | Unito |
| 15/12/2026 | Claude (richiesta dell'utente: «internship, entry level, assistant sono uguali», «qua ne metterei di più») | **Livello in 4 scelte in italiano** (stage → `internship`; primo lavoro → `junior`; 1-3 anni → `associate`; più di 3 anni → `manager`: valori già noti al matching; le vecchie risposte vengono mostrate come la scelta più vicina). **Lavori da evitare: 15 scelte** (aggiunte contabilità e finanza, risorse umane, eventi e PR, visual merchandising, design e grafica, produzione e controllo qualità, trasferte frequenti, turni e weekend; le ultime due lette anche nel testo dell'annuncio, `AVOID_DESCRIPTION_RULES`). Test 159, E2E 34/34. | Unito |
| 15/12/2026 | Claude (giro automatico) | **Brand da contattare automatici**: esclusi Superdry & Co e Ferrari Style (casi limite noti), Vhernier (Richemont), catene come Dune London, TFG London, Palace Skateboards, Wed2b e Positive Retail (`isBigBrand` con test). Funzione `hunt-outreach-signals` da ripubblicare fissata al commit dell'unione. Radar delle 07:45: 5 fonti in errore momentaneo (Prada Group, Dolce&Gabbana, Valentino ed EssilorLuxottica per timeout, Kering 403); da ricontrollare al giro successivo. Scoperta bacheche: il giro programmato delle 05:23 non è partito, avviato a mano. | Unito |
| 15/12/2026 | Claude (richiesta dell'utente: «continua ad ampliare il radar») | **69 brand nuovi in `brand-seeds.json`** (169 in tutto): maison e brand italiani (Sunnei, GCDS, MSGM, Valextra, Aspesi, Woolrich, Kiton, Isaia, Canali, Dsquared2, Aquazzura…), francesi (Zadig & Voltaire, The Kooples, Coperni, Casablanca, Veja, Polène, ba&sh…), scandinavi (Samsøe Samsøe, Stine Goya, Holzweiler, Nudie Jeans, Norse Projects…) e inglesi (Alighieri, Missoma, Monica Vinader, Kurt Geiger, Erdem, Anya Hindmarch, Sunspel…), solo con il sito ufficiale; la scoperta automatica aggiunge una bacheca solo se il sito del brand la collega. Giro di scoperta da 40 a 60 brand, timeout 90 minuti. | Unito |
| 15/12/2026 | Claude (osservazione dell'utente sulla lettera per Calvin Klein: «troppo corta, segui il pdf») | **Lettera in italiano dal CV in italiano** (`letter-it.mjs`): le frasi del CV scritte come risultato («Ordini registrati e gestiti…, attraverso…») o come nome («Progettazione di un pop-up…, traducendo…») diventano «ho registrato e gestito gli ordini…», «ho progettato un pop-up…, traducendo…» (`itClause`); prima venivano scartate perché lunghe e la lettera perdeva esperienze e progetti. Paragrafo esperienze sempre presente (la più pertinente con date e fino a tre attività, poi la precedente), aree di studio scritte nel CV, fino a due progetti, lingue e strumenti avanzati sempre; luoghi ripuliti dai nomi di città ripetuti (`cleanPlace`), ruoli in maiuscolo riportati in forma normale (`titleCase`), «c’è/ci sono» corretto. Provata in locale sul CV dell'utente (i dati non sono nel repository). Test 160, E2E 34/34. | Unito |
| 15/12/2026 | Claude (osservazione dell'utente: «non c'è più Prada», «non voglio accorgermene io») | **Errore corretto: offerte nascoste dal contratto.** Togliendo la domanda sul contratto (PR #181) l'app salvava `employment_types` = stage, e il filtro dei contratti nascondeva tutte le offerte non di stage (per l'utente sparivano Prada e le altre junior). Ora nessuna risposta a domande che non esistono più filtra le offerte (`hiddenReason`); il livello «stage» mette gli stage per primi senza nascondere il resto (`internshipFirst`). **Controlli nuovi**: test «guardia» (con le risposte vuote o predefinite nessuna offerta viene nascosta) e `e2e/feed-audit.mjs`, usato nei giri automatici sui dati reali, che spiega ogni offerta nascosta e dà l'allarme se ne sparisce più della metà. Sui 144 abbinamenti dell'utente: 96 visibili, 48 nascosti per settori (30) e lavori (18) scelti da lei, nessuna maison nascosta senza motivo. Test 161, E2E 34/34. | Unito |
| 15/12/2026 | Claude (richiesta dell'utente: «tu e l'app imparate dall'utente che avete davanti») | **HUNT impara da ogni utente** (`user-learning.mjs`): offerte salvate e candidature spingono in alto le offerte simili (area, brand, città, tipo di lavoro nel titolo); «Ignora» chiede in un tocco il motivo (ruolo, brand, città, livello, altro; salvato in `user_job_feedback.details.reason`, nessuna migrazione) e sposta in basso le offerte con quella caratteristica. Cambia solo l'ordine (±3), non nasconde niente. Profilo → «Cosa HUNT ha imparato da te» in parole semplici. Casella Gmail dedicata agli avvisi di offerte collegata come connettore (lettura degli avvisi nei giri automatici). Test 163, E2E 34/34. | Unito |
| 15/12/2026 | Claude (osservazione dell'utente: «Store Operations Business Process Owner, ti sembra che io possa farla?») | **Ruoli con esperienza esclusi per chi cerca stage o primo lavoro**: `requiresSeniorExperience` riconosce anche owner, expert, supervisor, business partner, coordinator, leader, controller, consultant e gli anni chiesti nel testo dell'annuncio («at least 3 years», «almeno 2 anni», `minYearsAsked`); la fonte aveva classificato quel ruolo «entry level». Sui 144 abbinamenti dell'utente ne escono 7 (manager, leader, process owner). Siti Workday di Brunello Cucinelli e Chanel dietro Cloudflare, Golden Goose su Oracle (solo API interna), Ferragamo 403: non leggibili in automatico. Test 167. | Unito |
| 15/12/2026 | Claude (osservazione dell'utente: «Woman Accessories Collection Merchandising Assistant, questa non c'è più perché?») | **Classifica in base alla persona** (`rank-fit.mjs`, `relevanceBoost`): l'offerta c'era ma era intorno al posto 100 (il punteggio del server dava 72-77 a quasi tutto). Ora a parità di filtri salgono le offerte con un'area scelta nel titolo (+2), area dell'offerta tra quelle scelte (+1), titolo da primo lavoro per chi è all'inizio (+1), attività dell'annuncio presenti nel CV (+1/+2); si somma a brand amati, tipo di azienda, lingue e a ciò che HUNT ha imparato. Sul profilo dell'utente: dal posto ~100 al 12° su 91, prima gli stage di merchandising. Test 168. | Unito |
| 15/12/2026 | Claude (osservazione dell'utente: «se cambio una preferenza non cambiano le offerte») | **Preferenze con effetto immediato**: gli abbinamenti del server si ricalcolano ogni 3 ore, quindi aree e città appena cambiate non avevano offerte. Ora, per ogni area o città scelta con meno di 3 offerte abbinate, l'app mostra subito fino a 12 offerte reali di quell'area/città (stessi filtri: livello, settori, lavori, data, verifica), con l'etichetta «Nuova per le tue scelte · compatibilità con il CV in arrivo»; dopo il salvataggio si apre direttamente Opportunità. E2E 34/34. Prossimo passo concordato: controllo completo dell'app come utente reale, dall'iscrizione alla lettera. | Unito |
| 15/12/2026 | Claude (controllo completo autorizzato dall'utente, account di prova hunt.alertradar+prova@gmail.com con dati inventati) | **Controllo completo dell'app sul sito pubblicato, parte 1.** Funzionano: conferma email (ora rimanda al sito, non più a localhost), pagina di accesso senza «Esplora», prima schermata (4 livelli, 20 aree con spiegazione), «Conosciamoci» in 4 passi con CV per ultimo, «Ignora» con motivo e riquadro «Cosa HUNT ha imparato», Brand, Fashion News, Candidature, notifiche. **Corretto:** (1) offerte di Parigi nella lista «posizioni a Milano»: le offerte immediate rispettano città principali e città di trasferimento; (2) CV con «PROGETTI ACCADEMICI» su righe separate e «COMPETENZE: Excel (avanzato), …» non letti: ora letti; (3) CV non ancora confermato: lingue, fine degli studi ed esperienze lette dal testo del CV (una persona laureata vedeva stage curricolari); (4) lettera in inglese: brand ripetuto nel ruolo, frase vaga sulle notizie, ruoli e diploma in italiano («Stagista», «Diploma Triennale»), città attaccata all'azienda; avviso chiaro quando il CV è in italiano e l'annuncio in inglese; file Word «Cover letter …» per le lettere in inglese. Rete dell'ambiente cloud: aggiunti il sito di HUNT, Supabase e cdn.jsdelivr.net (autorizzati dall'utente) per provare l'app vera. Test 169, E2E 34/34. | Unito |
| 15/12/2026 | Claude (richiesta dell'utente: «trova un modo per far entrare quelle») | **Brunello Cucinelli, Chanel e Golden Goose con il metodo LVMH** (`curated_web_search` in `boards.json`): siti non leggibili in automatico (Workday dietro Cloudflare; Oracle solo via API interna), offerte trovate con la ricerca web e negli avvisi email dei giri autonomi, scritte in `curated.json` con `last_seen`, link alla pagina ufficiale ed etichetta «verifica sul sito ufficiale»; escono dopo 7 giorni senza essere ritrovate. Primo inserimento prudente: 3 stage Chanel a Parigi con inizio gennaio/marzo 2027 (pagine con data recente nel titolo); le pagine indicizzate più vecchie non sono state aggiunte. Ferragamo: nessuna pagina ufficiale di annunci (solo indirizzi email e LinkedIn). | Unito |
| 15/12/2026 | Claude (controllo completo, parte 2, account di prova) | **Controllo completo, parte 2** sul sito pubblicato: lettera in italiano, «Già candidata» e diario (sollecito a 12 giorni presente), Brand da contattare con bozza email, Fashion News «Per te»; nessun errore JS. Corretto: (1) un CV confermato prima del nuovo lettore restava senza progetti e strumenti, quindi lettera ed email ne erano prive: `withCvGaps` (`cv-interpreter.js`) completa **solo i campi vuoti** dal testo originale del CV, mai quelli scritti o corretti dalla persona; (2) la lettera italiana scriveva «a Paris»: `cityIt` (`letter-it.mjs`) usa il nome italiano; (3) «Per te» mostrava la stessa notizia più volte e notizie con la sola parola della città («Emily in Paris», una mostra a Parigi) o di un settore evitato: `newsForYou` toglie i doppioni, chiede una notizia d'affari nel titolo (negozio, apertura, sede, assunzioni…) e salta i settori evitati. Lettera di prova da 160 a 203 parole con il progetto; «Per te» da 15 titoli (con doppioni) a 8 pertinenti. |
| 16/12/2026 | Claude (giro automatico delle 12:37) | **Avvisi email, Chanel Milano**: dall'avviso BoF Careers del 16/12 (stage Chanel Fashion Advisor a Milano) la ricerca sul sito ufficiale Chanel ha dato due annunci aperti a Milano, aggiunti a `curated.json` con il metodo della ricerca web: «Fashion & WFJ Training - INTERNSHIP» e «Fashion Advisor TEMPORARY CONTRACT - Boutique Milano Montenapoleone». Lo stage Fashion Advisor dell'avviso non è stato aggiunto: l'unico annuncio ufficiale trovato con quel nome è del giugno 2025, scaduto. Le altre offerte dell'avviso (Hugo Boss) erano già nel radar; jobs.ch ha mandato solo offerte di negozi di fascia media. **LVMH**: riaperte le 20 pagine ufficiali; 7 ancora pubblicate (last_seen al 16/12), 12 rispondono 404 e scadranno da sole, 1 non ha risposto. |
| 16/12/2026 | Claude (osservazione dell'utente: «sono troppo vecchie le offerte… c'è quella posizione di Prada che non c'è più») | **Offerte nuove in evidenza e offerte chiuse tolte subito.** (1) La pagina Prada «Woman Accessories Collection Merchandising Assistant» dice «Sorry, this position has been filled» ma risponde come pagina normale ed era già sparita dalla sitemap ufficiale; il radar dimenticava l'indirizzo ma teneva l'offerta. Ora `refresh.py` chiude ogni offerta che non è più nella sitemap ufficiale (`scan_sitemap_board` con `listed_out`, `drop_closed`): solo per Prada erano 33 offerte chiuse ancora visibili. (2) Nel database c'erano 1.286 offerte nuove in 3 giorni, ma l'ordine «Più adatte a me» rimetteva tutto secondo il punteggio del server (quasi uguale per tutte, 72-77), cancellando l'ordine personale, e la data non contava. Ora resta l'ordine personale, con `freshnessBoost` (`rank-fit.mjs`: fino a 3 giorni +2, fino a 7 +1, oltre 14 −1), e in cima alla lista c'è il blocco «Arrivate negli ultimi 3 giorni», seguito da «Le altre posizioni». L'E2E simulato ha trovato un errore di posizione della nuova funzione prima della PR (corretto, 34/34). |
| 16/12/2026 | Claude (decisione dell'utente: «max 15») | **Offerte al massimo di 15 giorni**: l'app mostra solo offerte pubblicate (o viste per la prima volta) negli ultimi 15 giorni, prima 20 (`MAX_OFFER_AGE_DAYS` in `app.js`). Il radar continua a raccogliere fino a 20 giorni. Verifica sui dati: per stage e junior nelle aree della prima utente a Milano, Roma, Firenze e Lugano sono arrivate 10 offerte nuove dal 14/12, quasi tutte vendita in negozio o beauty (da lei escluse): servono più fonti italiane. Zegna provata: la sitemap ufficiale elenca annunci chiusi (404) e le pagine non si aprono in automatico, non aggiunta. |
| 16/12/2026 | Claude (richiesta dell'utente: «perché in Brand da contattare non c'è Ignora?») | **«Ignora» nei Brand da contattare**: il brand ignorato è salvato come bozza con stato `archived` in `user_outreach_drafts` (niente viene cancellato, nessuna migrazione) e sparisce dalla lista; in fondo c'è «N brand ignorati» con «Mostra di nuovo». Il bollino «In preparazione» compare solo se c'è davvero un'email salvata. Provato sul sito con l'account di prova: ViBi Venezia ignorato e poi rimostrato, nessun errore JS. La lista si aggiorna ogni 6 ore (`hunt-outreach-signals`, 18 brand automatici, ultimo giro 16/12 alle 13:43 UTC) più i brand verificati a mano. |
| 16/12/2026 | Claude (richiesta dell'utente: «aggiungi più brand a radar e a brand da contattare, devi trovare le email») | **Email dai siti ufficiali e 28 brand in più.** Nuovo `radar/contacts.py` (con `test_contacts.py`): per ogni brand con sito ufficiale (brand-seeds, brand da contattare verificati) legge home, contatti e carriere (robots.txt rispettato) e tiene un'email solo se è scritta sul sito del brand e appartiene al suo dominio; prima quelle per candidature (hr, jobs, careers, lavora…), altrimenti quella generale (info, hello…); scarta privacy, ordini, assistenza, stampa e indirizzi personali. Nessun indirizzo dedotto. Risultato in `data/outreach_contacts.json` con la pagina dove compare; gira ogni giorno nel workflow della scoperta (80 brand per giro, ricontrollo ogni 30 giorni). L'app aggiunge l'email ai Brand da contattare che non ne hanno una, con «Verifica indirizzo». `brand-seeds.json` da 169 a 197 brand: 20 marchi italiani o di gruppi (Piquadro, Borsalino, Alberta Ferretti, Jil Sander, Maison Margiela, Max&Co, Weekend Max Mara, Sportmax, Marella, Pennyblack, Elena Mirò, Fiorella Rubino, Motivi, Intimissimi, Tezenis, Falconeri, Bottega Veneta, Buccellati, Vivetta, The Attico) e 8 brand da contattare con sito ufficiale verificato con la ricerca web (Blazé Milano, Cascinelli, Byan, Omnes, Brave Kid, Balzac Paris, Livy, Oner Active). Non aggiunti, perché la ricerca dava solo rivenditori: Marco Rambaldi, ViBi Venezia, Flower Mountain, Pierre-Louis Mascia, Completedworks, Leathersmith of London, Carmina, Iconica. |
| 17/12/2026 | Claude (richiesta dell'utente: «continua ad ampliare il radar») | **Zegna nel radar.** La sitemap ufficiale di careers.zegnagroup.com elenca annunci chiusi (404), ma la home pubblica l'elenco delle offerte (75 su 8 pagine, robots.txt consente). Nuovo lettore `cell_fields_posting` in `refresh.py` (opzione `field_cells` delle bacheche): titolo, luogo («Italy/Lombardia/Milano») e marchio dalle celle `data-title` delle pagine Altamira; test in `test_sitemap.py`. Prova locale: 75 annunci letti, 23 in Italia, tra cui stage a Milano (Retail Operations Intern, Distribution EMEAI intern, Talent Management & Development Intern). Le pagine non hanno data: compaiono come «rilevata». Per non chiamare «nuovi» annunci che possono avere mesi, `freshnessBoost` (`rank-fit.mjs`) e l'etichetta «Nuova» (`newSinceLastVisit`) usano solo la data di pubblicazione scritta nell'annuncio. Provati e non leggibili in automatico: Etro (portale ADP: elenco caricato da un'API interna, sitemap dichiarata su un host interno), Calzedonia (host carriere non raggiungibile), Furla, Benetton, Twinset, Liu Jo, Pinko (nessuna bacheca pubblica trovata). |
| 17/12/2026 | Claude (domanda dell'utente: «stai continuando ad ampliare il radar?») | **SMCP Stati Uniti e Canada**: aggiunta la bacheca ufficiale Greenhouse `smcp` (30 offerte, 9 a New York). Provati senza risultato su SmartRecruiters e Lever 45 marchi italiani (Pinko, Liu Jo, Twinset, Furla, Ferragamo, Etro, Missoni, Benetton, Calzedonia, Aeffe, Moschino, Elisabetta Franchi, Golden Goose, Herno, Kiton, Piquadro, Diesel, Marni, Jil Sander, Isaia, Pomellato, Damiani, Sunnei, GCDS, MSGM, Patrizia Pepe, Replay, Woolrich e altri): nessuna bacheca pubblica su queste piattaforme; il lettore Altamira (Zegna) per ora non trova altri siti di moda che lo usano. |
| 17/12/2026 | Claude (offerte segnalate dall'utente con schermate LinkedIn: Chanel «High End Product Merchandising - Internship» e Tiffany «Retail Merchandising Data Analyst - Intern» a Milano, Cult Gaia «Wholesale Assistant» a Los Angeles, Prada «Beauty Retail and Performance Intern») | **Perché mancavano**: Prada c'è ma è nascosta perché l'utente evita il settore beauty; Chanel (Workday) e Tiffany (Oracle, sito carriere dietro Akamai) bloccano la lettura automatica e la ricerca web non ha ancora indicizzato le pagine ufficiali dei due annunci (solo aggregatori), quindi non aggiunti; l'avviso BoF Careers della casella HUNT cerca solo nel Regno Unito (`countrycode=GB`) e non vede le offerte italiane. Cult Gaia pubblica solo su LinkedIn (sito: «manda il CV a careers@cultgaia.com»): aggiunta a `brand-seeds.json` e `/pages/work-with-us` aggiunto alle pagine lette da `contacts.py`, così l'email ufficiale arriva nei Brand da contattare. |
| 19/12/2026 | Claude (giro automatico, punto 1e «amplia il radar a ogni giro») | **9 brand nelle città di trasferimento degli utenti** in `brand-seeds.json` (198 → 207): Courrèges (Parigi), Vivienne Westwood e JW Anderson (Londra), Proenza Schouler, Altuzarra, Gabriela Hearst, Ulla Johnson, Tory Burch, Vince (New York). La scoperta automatica legge i loro siti e il lettore delle email cerca i contatti. Provate senza risultato su Greenhouse, Lever, Ashby e SmartRecruiters altre 150 combinazioni di nomi di brand. |
| 19/12/2026 | Claude (giro automatico delle 19:37) | **Limite del radar alzato da 6.000 a 10.000 offerte** (`MAX_JOBS` in `refresh.py` e controllo nel workflow `hunt-public-radar.yml`). Dal 18/12 `jobs.json` aveva esattamente 6.000 offerte: ogni offerta nuova faceva uscire la più vecchia ancora aperta, e `hunt-radar-import` la chiudeva nel database perché assente dall'elenco. Ora il radar stampa «RADAR LIMIT» quando supera il 90% del limite. Dimensione prevista di `jobs.json`: circa 5 MB. |
| 20/12/2026 | Claude (giro automatico, punto 1e) | **7 brand italiani** in `brand-seeds.json` (207 → 214): La Perla, Brioni, Agnona, Corneliani, Boglioli, Lardini, Massimo Alba. La scoperta automatica del 20/12 ha già trovato la bacheca ufficiale di Vivienne Westwood, uno dei brand aggiunti il 19/12. Radar: 6.293 offerte; Moncler ancora non raggiungibile (timeout dal 17/12). |
| 20/12/2026 | Claude (analisi completa richiesta dall'utente) | **Causa della falsa fonte Alighieri e annunci rimasti online.** (1) `discover.py` considerava il dominio di un brand britannico come «co.uk»: `career_origins` provava quindi `https://jobs.co.uk` come sottodominio carriere del brand e `same_site` lo riteneva suo. Corretti `registered_root`/`same_site` (suffissi di secondo livello .co.uk, .com.au…) e aggiunto `employer_is_brand`: un sito carriere fuori dal dominio del brand è accettato solo se il JobPosting nomina il brand come datore di lavoro. (2) La fonte disattivata il 20/12 lasciava i suoi 462 annunci in `jobs.json` fino a 7 giorni; ora `refresh.py` toglie subito gli annunci delle fonti con `enabled: false` (l'import li chiude poi nel database). Test in `test_discover.py`. |
| 20/12/2026 | Claude (analisi completa richiesta dall'utente) | **Report `v2/docs/HUNT_ANALISI_2026-12-20.md`**: stato verificato su codice, radar e database (sola lettura), 9 problemi in ordine di priorità con causa, soluzione, rischi e verifica, e piano di 4 settimane. Punti principali: annunci falsi Alighieri (corretto nel codice, PR #218), 171 doppioni da due catene di raccolta, pausa giornaliera degli scanner per il tetto di egress, punteggi di abbinamento con soli 4 valori, radar sbilanciato su negozi e Stati Uniti, `hunt_egress_alert` eseguibile da `anon`. Nessuna modifica a database, funzioni Edge o cron. |
| 21/12/2026 | Claude (su richiesta dell'utente, nessuna modifica in produzione) | **Simulazione della fusione dei doppioni** (`v2/docs/HUNT_DOPPIONI_SIMULAZIONE_2026-12-21.md`). Regola prudente `hunt_canonical_apply_url` (tiene JobID, id e maiuscole del percorso): 90 gruppi da 2 righe, non 92/171. SQL proposto in `v2/supabase/sql/proposed/` (non applicato), test locali in `v2/supabase/tests/job_url_merge/` su copia dei 180 annunci reali: nessuna riga cancellata, riferimenti spostati, ritorno indietro con impronta md5 identica su 8 tabelle; 8 rotture volute del codice tutte intercettate. Trovato che radar-import, source-discovery e successfactors annullerebbero in parte la fusione: servono correzioni e deploy prima. `hunt_egress_alert`: revoca ad anon non eseguita perché romperebbe il monitor `hunt-supabase-guard.yml`. | Codice e test presenti; produzione invariata, in attesa di decisione |
| 21/12/2026 | Claude (autorizzazioni dell'utente del 21/12) | **Doppioni, guardia su jobs, scanner, matcher, classificazione.** (1) Causa Alighieri: alle 14:42 UTC del 20/12 un aggiornamento SQL diretto ha toccato le 476 righe Alighieri; alle 14:52 `hunt-radar-import` le ha riscritte con il file del radar che le conteneva ancora, sostituendo i metadata e rimettendo lo stato attivo (nessuna traccia di quarantena rimasta). (2) Migrazione `hunt_jobs_identity_guard` applicata: colonna `canonical_apply_url`, guardia che conserva quarantena e marcatori di fusione, non riattiva doppioni uniti, non sposta in avanti la prima osservazione, unisce i metadata del radar e conserva la classificazione del matcher (#221, #222). (3) Scanner radar-import, source-discovery, successfactors-public pubblicati: ricerca per link normalizzato, rispetto di `merged_into`, righe del radar non riscritte dagli altri scanner, maison Kering complete. (4) Simulazione ripetuta sui dati del 21/12 (90 coppie, tutte le verifiche superate) e prova in produzione identica (stessa impronta delle coppie); fusione eseguita: 0 righe cancellate nelle 8 tabelle, 0 doppioni rimasti, 90 doppioni chiusi con `merged_into`, aziende, link e date di pubblicazione dei 90 sopravvissuti invariati; aziende Kering verificate su titolo e link (42 su 42). (5) Matcher: lettura compatta pubblicata (#224), misura attesa da circa 5,0 a 2,9 MB di letture per giro. (6) Monitor consumi senza chiavi (OIDC GitHub) pronto e non pubblicato (#223). (7) Radar: classificazione multilingue, senza area da 982 a 744 su 5.920; `level_source` per non presentare come entry level un livello sconosciuto (#225). | Verificato in produzione (1–4); 5 e 7 da misurare nei prossimi giri |
| 21/12/2026 | Claude (autorizzazione dell'utente del 21/12) | **Monitor consumi con identità GitHub.** Claim reali lette dal token di un'esecuzione vera del workflow (solo i campi di identità, mai il token): per il nostro workflow `workflow_ref` e `job_workflow_ref` coincidono (`giuliagrimaldi135-wq/HUNT-/.github/workflows/hunt-supabase-guard.yml@refs/heads/main`), `repository_id` 1442108359, `repository_owner_id` 351166990. Policy corretta: identità su `workflow_ref`, `job_workflow_ref` se presente deve essere lo stesso file, id numerici fissati (#228). `hunt-egress-status` v1 pubblicata. Verificato: senza token, con token inventato e con la chiave pubblica di Supabase risponde 401; l'esecuzione reale del workflow (run 50706471057) è accettata, legge lo stato e risponde 200 senza usare la vecchia via; segnalazione #125 coerente. Vecchio accesso `anon` lasciato come ripiego. | Verificato in produzione |
| 21/12/2026 | Claude (giro programmato del mattino) | **Verifiche dopo le modifiche della notte (sola lettura).** Alighieri: 476 annunci `closed_verified`, 0 attivi (chiusi dall'import delle 02:52 UTC tramite `hunt_radar_close_missing`), 4 `stale_possible`. Doppioni: piano 0, nessun doppione unito riattivato. Consumi per giro: `hunt-radar-import` v4 1,71 MB (prima 3,5–4,2), `hunt-match-refresh` v28 4,38 e 3,51 MB (prima 6,4–8,1), 2 giri tra le 01 e le 07 UTC; `hunt-egress-status` circa 0 MB. Monitor: il giro programmato delle 06:12 UTC (evento schedule) è passato dall'accesso OIDC senza ripiego; #125 aperta con `telemetry_untrusted`, livello `minimal`. Radar pubblico fermo dalle 01:04 UTC (il controllo delle 06:25 lo considerava ancora fresco): riavviato. Aggiunti 5 brand italiani alla scoperta automatica (Moorer, Fay, Hogan, René Caovilla, Dondup). | Verificato |
| 21/12/2026 | Claude (richiesta dell'utente) | **Divisione del lavoro con ChatGPT e piano a 30 giorni.** Aggiunti il §11.1 (aree, file, regole di coordinamento, modifiche di Claude già presenti nelle aree di ChatGPT) e il piano a 30 giorni per le aree di Claude in fondo al §10. La routine dei giri automatici resta sulle aree di Claude; i controlli sul feed degli utenti (1b) diventano solo segnalazioni nel §12 per ChatGPT. | Documentato |
| 21/12/2026 | Claude (richiesta dell'utente, coordinamento con ChatGPT #232/#233) | **Descrizioni mancanti** (`v2/docs/HUNT_DESCRIZIONI_2026-12-21.md`). Delle 4.198 offerte senza descrizione, 270 sono nelle città e aree degli utenti attuali (543 compatibili in totale). `hunt-description-repair` leggeva 4.006 righe (2,43 MB) a ogni giro: ora filtra le città nel database e legge 270 righe (0,09 MB), lotto da 30 a 60 pagine ufficiali (#234, v6 al commit `74a4bf71e02b06a090bd65c5301c066adaebbf5f`, verificato l'avvio). Proposta a ChatGPT: pubblicare #232 e #233 con un solo cambio di versione (un giro completo) e non rileggere le descrizioni nel giro completo giornaliero se l'impronta non cambia. Nessun ricalcolo completo avviato. Giro delle 12:37: Alighieri attivi 0, doppioni 0, matcher 3,5–3,8 MB a giro, radar-import 1,8 MB. | Codice pubblicato; recupero da misurare nei prossimi giri |
| 21/12/2026 | ChatGPT | **P4, prima tranche: PR #232 unita.** Il matcher distingue titoli di responsabilità da ruoli realmente junior, riconosce requisiti espliciti in cinque lingue e segnala livello sconosciuto. 47 test unitari e 19 scenari simulati incrementale/full/legacy passati; CI HUNT Core Tests verde (run 50783263418). Nessuna pubblicazione della Edge Function: il deploy futuro sarà coordinato con Claude, perché il cambio di versione induce un giro completo. | Codice in main; produzione non verificata |
| 21/12/2026 | ChatGPT | **P4, benchmark e seconda tranche (PR #233 aperta).** Sola lettura delle offerte pubbliche: 4.710 attive/verificate secondo le soglie 15 giorni/7 giorni; 512 con descrizione ≥250 caratteri, 4.198 sotto soglia (4.197 vuote); 3.281 sitemap JSON-LD, 687 SmartRecruiters, 133 Lever, altre fonti. 2.713 brevi nelle aree selezionate del campione; **da coordinare con Claude:** recupero prioritario descrizioni da fonti ufficiali compatibilmente con egress. Benchmark locale con 48 annunci pubblici (testo limitato a 4.000 caratteri) e sei profili interamente sintetici, nessun CV utente letto: 30→22 raccomandazioni e 5→11 valori distinti; rimosse incongruenze seniority/area, inclusa la regola per HR partner e requisiti in francese. UI: candidati junior con descrizione breve solo come esplorazione preliminare entro la query già esistente, senza dossier o score; bonus di ordinamento moderato solo per matcher v3. 64 test Node, 19 scenari incrementale/full/legacy, rendering testuale locale passati. Nessun deploy né verifica visiva in produzione. | In PR #233, non pubblicato |
| 21/12/2026 | ChatGPT (coordinamento Claude #234) | **Riconciliazione giornaliera leggera (PR #233).** L'impronta delle offerte e le chiavi delle raccomandazioni vengono controllate dopo 24 ore anche con token invariato; descrizioni solo per offerte nuove/modificate/incoerenti e candidati duplicati. Conservato ricalcolo completo ogni 7 giorni, e immediato per cambio CV/preferenze/utenti/motore, digest assenti, stato invalido o richiesta esplicita. 65 test Node, 20 scenari equivalenti su handler reale con database simulato; nella prova a 2 giorni 4 descrizioni lette invece di 23 (solo duplicati), 0 offerte rivalutate, stesso risultato. Verifiche CI precedenti verdi, da ripetere sul nuovo commit. Cambio di versione unico con #232/#233; nessun deploy Edge né ricalcolo in produzione. | In PR #233, da verificare in CI |
| 21/12/2026 | Claude (richiesta dell'utente) | **Lettori delle descrizioni** (#236, `hunt-description-repair` v7 al commit `2d2da3fa8b150016780090a55e67a48daf3ac354`). Tod's (titolo da og:title) e Zegna (blocco Altamira `jobDetail__body`) provati su pagine reali; OTB già leggibile da qui, il motivo del fallimento in produzione ora viene registrato; Hermès (solo riassunto troncato, testo completo via interfaccia interna) e Richemont (verifica Cloudflare) senza lettore per scelta. Motivo dei fallimenti in `description_repair.reason`, nuovi tentativi 1/7/14 giorni. Dettagli in `HUNT_DESCRIZIONI_2026-12-21.md`. | Codice pubblicato; risultati da misurare dopo il giro delle 16:35 UTC |

**Ricerca fonti del 24/11 (da riprendere nella prossima sessione):**
- **Provati circa 150 brand di lusso** (Kering, Richemont, LVMH, maison italiane e francesi) su Greenhouse, Lever, Ashby e SmartRecruiters: quasi nessuno li usa. Le grandi maison usano SuccessFactors, Workday, Oracle o siti propri.
- **Falsi positivi esclusi:** `fay` (Greenhouse, startup tecnologica americana), `ami` (Ashby, laboratorio di ricerca), `vuori` (agenzia), `Essilorluxottica` (SmartRecruiters, account demo). Controllare sempre nome dell'azienda e titoli delle offerte.
- **Pista migliore:** feed pubblici ufficiali (RSS) dei siti carriere, ad esempio Ralph Lauren `https://careers.ralphlauren.com/CareersCorporate/SearchJobsCorporate/intern/feed`. Serve:
  1. un nuovo tipo di lettore "feed pubblico" nel radar;
  2. l'aggiunta del dominio all'ambiente cloud "HUNT" (richiede l'approvazione dell'utente).
- **Altri siti carriere da analizzare:** careers.pvh.com, tapestry.com/careers, capriholdings.com (Michael Kors, Jimmy Choo). Usare solo formati pubblici (feed, sitemap, pagine annuncio con JSON-LD). **Mai** chiavi di ricerca estratte dal codice dei siti: il sistema di sicurezza lo blocca, e giustamente.

**Analisi formati del 24/11 sera (cosa è leggibile senza aggirare nulla):**
- **Ralph Lauren** (`careers.ralphlauren.com`, piattaforma Avature): il feed `.../intern/feed` e le pagine di ricerca rispondono con una **sfida anti-bot AWS WAF** (HTTP 202 vuoto). Non leggibile in automatico: fonte disattivata. Il robots.txt dichiara una sitemap ufficiale (`/CareersCorporate/sitemap_index.xml`), le sitemap per lingua non sono state aperte (richiesta fermata dal sistema di sicurezza dopo la sfida anti-bot). Strada corretta: chiedere un feed per partner o riprovare più avanti.
- **PVH** (Calvin Klein, Tommy Hilfiger; `careers.pvh.com`, piattaforma Phenom): **leggibile**. Il robots.txt dichiara 42 sitemap ufficiali; `us/en/sitemap1..3.xml` elencano circa 1.000–1.500 annunci con data di modifica; ogni pagina annuncio contiene JSON-LD `JobPosting` con titolo, città, Paese e `datePosted`. Attenzione: la sitemap contiene anche annunci chiusi (pagina con HTTP 410), quindi l'annuncio va confermato aprendo la pagina. Serve un nuovo lettore "sitemap + JSON-LD" con un tetto di pagine per giro: **prossimo passo consigliato**.
- **Maison italiane, 25/11:** Prada Group (Prada, Miu Miu, Versace, Church's), OTB (Diesel, Marni, Jil Sander, Maison Margiela), Dolce&Gabbana e Valentino pubblicano una `sitemap.xml` sui loro siti SuccessFactors, con microdata schema.org nelle pagine annuncio; Trussardi (Teamtailor) una sitemap con JSON-LD. Aggiunte al radar con un tetto di pagine per giro. Resta aperto il punto "SuccessFactors di Moncler" (§8).
- **Altre fonti, 25/11:** Moncler, Burberry e Richemont aggiunti. **Kering** escluso perché il robots.txt di careers.kering.com vieta qualsiasi lettura automatica. **EssilorLuxottica** aggiunto (PR successiva): la sua "sitemap" è un feed RSS di 36 MB con 4.525 annunci, soprattutto negozi di ottica negli USA; viene usato solo come elenco, filtrato sugli annunci in Italia (129), e i dati vengono dalle pagine annuncio. **Ferragamo** pubblica solo su LinkedIn. Per **Armani** non è stato trovato un sito carriere ufficiale; **Zegna** ha careers.zegnagroup.com, ma le pagine annuncio rispondono 404 al lettore. **Hugo Boss** aggiunto.
- **Tapestry, aggiornamento del 25/11:** il robots.txt di Workday dichiara una sitemap ufficiale (100 annunci) e le pagine annuncio hanno JSON-LD completo, ma dopo poche richieste Cloudflare risponde con una sfida anti-bot. La fonte è configurata ma **spenta**. Il lettore ora riconosce il marchio (Coach, Kate Spade…) anche dall'indirizzo ufficiale dell'annuncio.
- **Tapestry** (Coach, Kate Spade, Stuart Weitzman): la pagina careers rimanda a **Workday** (`tapestry.wd108.myworkdayjobs.com/Tapestry_Careers`); il `/feed/` del sito è solo il feed delle notizie aziendali. Workday non è ancora supportato; prima di usarlo va verificato se offre una sitemap o un feed pubblico (dominio da aggiungere all'ambiente).
- **Capri** (Michael Kors, Jimmy Choo; `www.capriholdings.com`): la pagina careers risponde con una **sfida Cloudflare** ("Just a moment..."). Non leggibile in automatico; il robots.txt chiede anche 10 secondi tra una richiesta e l'altra.

**Prossimi passi concordati:**
1. ~~Unire #66 e #67~~ (fatto il 24/11).
2. ~~Collegare i connettori Supabase e Vercel~~ (fatto il 24/11).
3. ~~Migrazioni e deploy delle 13 funzioni~~ (fatto il 24/11).
4. Dall'8/12: verifica dello sblocco, egress delle prime 24 ore, test end-to-end.
5. Fase 2 della roadmap: World Radar. ~~Lettore "sitemap + JSON-LD" per PVH~~ (PR #75). Prossimi: altre fonti con sitemap e JSON-LD ufficiali; Workday (Tapestry) solo se offre sitemap o feed pubblici.

---

## 13. Glossario in parole semplici

- **Repository / GitHub:** l'archivio di tutto il codice, con la storia delle modifiche.
- **Branch e Pull Request (PR):** una copia di lavoro separata e la richiesta di unirla al codice principale (`main`) dopo la revisione.
- **Merge:** l'unione approvata di una PR in `main`.
- **CI (test automatici):** controlli che GitHub esegue su ogni modifica. Verde significa che i test passano, non che la modifica sia già in produzione.
- **Supabase:** il servizio che ospita database, login, file dei CV e funzioni automatiche di HUNT.
- **Edge Function:** un piccolo programma su Supabase che, per esempio, legge le offerte o calcola i match.
- **Cron:** un timer che avvia una funzione a intervalli regolari (es. ogni 5 minuti).
- **Migrazione:** una modifica alla struttura del database (nuove tabelle o funzioni), applicata in modo controllato.
- **Egress:** i dati che escono da Supabase verso l'esterno. Il piano gratuito ne permette 5 GB al mese; superarli ha causato il blocco 402.
- **RLS (Row Level Security):** regola del database per cui ogni utente vede solo i propri dati.
- **ATS:** il sistema con cui un'azienda pubblica le offerte (Lever, Greenhouse, Workday, SuccessFactors…).
- **Vercel / GitHub Pages:** servizi che pubblicano i siti web. HUNT 2.0 approvata è su GitHub Pages.
- **Connettore:** un collegamento autorizzato tra Claude e un servizio (Supabase, Vercel), approvato da te sul sito del servizio, senza condividere password o chiavi.
