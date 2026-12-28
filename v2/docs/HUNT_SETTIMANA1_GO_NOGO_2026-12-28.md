# Settimana 1: evidenze per la decisione GO/NO-GO del 29/12/2026

Preparato da Claude il 28/12/2026, aggiornato alle 14:30 UTC dopo le due modifiche autorizzate dall'utente. **Concluso** vuol dire fatto e verificato in produzione. **Aperto** vuol dire che resta da fare.

## Riepilogo

| Punto | Stato | Evidenza |
|---|---|---|
| Consumi delle funzioni sotto 60 MiB al giorno | Concluso | MiB misurati (`hunt_ops.function_usage_hourly`): 22/12 41,1; 23/12 50,8; 24/12 52,8; 25/12 53,1; 26/12 52,7; 27/12 51,7; 28/12 34,0 alle 14:22 (giorno incompleto). Ciclo di fatturazione 08/12-08/01: 1,54 GB su 5 GB alle 05:09 del 28/12. |
| Supabase attivo | Concluso | Controllo quota HTTP 200 (ChatGPT, 28/12); le funzioni rispondono. |
| Telemetria senza falsi allarmi | Concluso | Migrazione `20261228100000_hunt_telemetry_hour_window` applicata alle 14:17 UTC (dettagli sotto). Alle 14:22 nessun allarme e nessuna funzione inaffidabile; livello `minimal` invariato. |
| Un giro mancato viene ancora segnalato | Concluso | Prova in transazione annullata (sotto). |
| Import del Radar v6 | Concluso | Primo giro con la versione 6 alle 08:52 UTC: riuscito, 1,71 MB (i tre giri precedenti fra 1,78 e 1,79 MB), 319 offerte chiuse perché uscite dal radar pubblico. Il giro delle 14:52 non era ancora avvenuto al momento del controllo. |
| Offerte vecchie chiuse con prova | Concluso | 20 chiuse, 9 già chiuse dall'import v6 (sotto). Offerte con verifica più vecchia di 7 giorni: da 271 a 203. |
| Doppioni ATS | Aperto | 42 annunci SmartRecruiters doppi, causa trovata, correzione da autorizzare (sotto). |
| Uncached Egress reale | Aperto | `days_recorded = 0`. Supabase mostra il valore solo nella pagina Usage del pannello. |
| Fonti degradate | Aperto | Moncler non risponde dal 17/12 (#285). Pandora, Puma, AllSaints e Aeffe non sono raggiungibili da questo ambiente, quindi le loro offerte vecchie restano senza verifica. Il 26-27/12 GitHub ha lanciato pochi giri programmati: radar riavviato a mano 5 volte. |

## Telemetria

**Prima della modifica.** Funzione del 22/12 (md5 del sorgente `c2430c1ae6ba188c3cc4d577912546fa`). Rifatti i controlli agli orari degli allarmi del 26/12 06:33, 27/12 06:20 e 28/12 06:20: in tutti e tre `hunt-push-notify` risultava `stale`.

**Modifica.** Applicato il file della PR #333, identico a quello su `main` (sha256 `63dae3e4…48b4`). Contiene anche la regola della PR #321. Cambia solo `hunt_ops.function_telemetry`. Verificato dopo l'applicazione:
- i 20 job di pg_cron hanno orari e stato invariati;
- `budget_config` è invariato (quota 5 GB, budget giornaliero 100 MB, margine 0,7);
- i permessi sono quelli di prima, perché `create or replace` li mantiene.

**Dopo la modifica.** Agli stessi orari, e alle 05:09 e 07:19 del 28/12, nessuna funzione risulta inaffidabile.

**Un giro mancato è ancora visibile.** Ho tolto una misura dentro una transazione e poi l'ho annullata. Dopo l'annullamento le due righe risultano al loro posto.
- Senza la misura del 24/12 di `hunt-brand-website-repair`, la funzione risulta con `too_few_runs` e `missing_runs_vs_cron`.
- Senza il giro delle 7:31 del 27/12 di `hunt-push-notify`, alle 10:00 la funzione risulta `stale`.

**Correzione rispetto alla prima versione di questo documento.** La "misura persa del 24/12" non esiste: il giro era stato misurato. L'errore veniva dalla mia lettura, che tagliava la finestra con lo stesso difetto appena corretto.

**Ritorno indietro.** Riapplicare la funzione di `20261222110000_hunt_telemetry_coverage.sql`.

## Offerte vecchie

Il 28/12 mattina c'erano 271 offerte attive con verifica più vecchia di 7 giorni. Le prove sono state ricontrollate alle 14:20 UTC, prima di chiudere.

- **9 H&M Group** (SmartRecruiters `active=false`): chiuse dall'import del Radar v6 alle 08:52:21, prima del mio intervento.
- **12 Max Mara** (SmartRecruiters `active=false`): chiuse. Prima di chiuderle ho cercato per ognuna un annuncio attivo con lo stesso titolo:
  - "Floor Manager - Max Mara Flagship Store - Milano" esiste in due copie vecchie (REF2033U, chiuse) e in una nuova pubblicazione attiva (744000168174654, REF2360V), già in HUNT. Lo segnalo nella nota di chiusura, senza unire le righe, perché il riferimento è diverso;
  - H&M "Sales Associate": l'annuncio attivo con lo stesso titolo è un altro posto (Los Angeles contro Brooklyn, riferimento diverso).
- **3 Kering** (Bottega Veneta, Gucci ×2): la pagina ufficiale rimanda ancora all'elenco delle offerte, e nel radar pubblico non c'è nessun annuncio con lo stesso titolo. Chiuse.
- **5 Prada**: `jobs.pradagroup.com` rimanda a `jobs.1913group.com` con lo stesso numero. La pagina nuova risponde 200 ed è già attiva in HUNT. Chiuse come doppioni con `merged_into`.
- **1 Prada** ("Director, Procurement", New York): anche le due copie sul nuovo dominio sono chiuse, ma per la vecchia manca una prova diretta. Lasciata invariata.

Ogni riga chiusa ha `state = closed_verified` e `closed_at`, e in `metadata.closed_reason` sono salvati:
- il motivo e la prova;
- la fonte;
- l'autorizzazione;
- lo stato precedente, il `closed_at` precedente e il `last_verified_at` precedente;
- le istruzioni per il ripristino.

Nessuna riga cancellata. Candidature, dossier e abbinamenti degli utenti non sono stati toccati. La tabella `applications` ha il vincolo `on delete set null`, ma non c'è stata nessuna cancellazione.

**Segnalato e non toccato.** L'annuncio H&M di Chambourcy 744000168475664 è attivo in HUNT, ma su SmartRecruiters risulta già `active=false`. Non faceva parte delle 24 offerte autorizzate. Probabilmente lo chiuderà l'import al prossimo giro.

**Restano 203 offerte vecchie:**
- 35 sono ancora nel radar pubblico, quindi aperte;
- le altre sono soprattutto Pandora, Puma, AllSaints e Aeffe (siti non raggiungibili da qui), più le pagine Kering, Valentino e Prada che rispondono 200 senza rimando.

## Doppioni ATS: 42 annunci SmartRecruiters registrati due volte

Causa: lo stesso annuncio entra una volta come `jobs.smartrecruiters.com/<azienda>/<numero>` e una volta come `jobs.smartrecruiters.com/<azienda>/<numero>-<titolo>?oga=true`. La normalizzazione degli indirizzi (`public.hunt_canonical_apply_url`) non toglie la parte con il titolo, quindi `job_url_merge_plan()` vede due indirizzi diversi e restituisce 0.

- 34 gruppi sono Max Mara: le due copie stanno sotto due aziende diverse, "Max Mara" e "Max Mara Fashion Group".
- 8 gruppi sono Frette, sotto la stessa azienda.
- Per numero di posizione non ci sono altri doppioni: 0 gruppi con lo stesso `requisition_id` e 0 indirizzi uguali.

**Proposta, da autorizzare** (è una migrazione):
1. Normalizzare gli indirizzi SmartRecruiters a `/<azienda>/<numero>`.
2. Unire le 42 coppie con lo stesso metodo della fusione del 21/12: la copia più verificata resta attiva, l'altra va in `closed_verified` con `merged_into`.
3. Scegliere quale delle due aziende Max Mara tenere.

Rischio: ricalcolare l'indirizzo normalizzato di tutte le offerte SmartRecruiters può urtare il vincolo di unicità proprio su queste coppie. Va fatto in un'unica migrazione: prima la fusione, poi la nuova regola. Va provato prima sul database locale.

## Proposta di decisione

Dedotta dalle evidenze. La decisione è dell'utente.

- **GO sui consumi e sulla stabilità.** Sei giorni completi sotto 60 MiB, telemetria affidabile dopo la correzione, import del Radar v6 riuscito, nessuna sospensione.
- **Restano da fare prima di aumentare la frequenza degli scanner:**
  1. una mattina senza allarme `telemetry_untrusted` (la prima utile è il 29/12, 06:00-07:30 UTC);
  2. almeno un valore reale di Uncached Egress dalla pagina Usage;
  3. la fusione dei 42 doppioni SmartRecruiters.
- Gli scanner restano al livello attuale e i backup reali restano spenti.
