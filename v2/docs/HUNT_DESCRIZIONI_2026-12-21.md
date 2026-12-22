# Descrizioni mancanti: analisi e piano (21/12/2026)

Richiesta dell'utente: recuperare le descrizioni originali che mancano al matcher, con priorità ai ruoli e alle città degli utenti, senza aumentare in modo significativo i consumi di Supabase; nessun ricalcolo completo prima di aver verificato la sostenibilità. Area di Claude (raccolta dati); coordinamento con ChatGPT per #232 e #233 (matcher).

## Dati verificati (produzione, sola lettura, 21/12)

ChatGPT ha contato 4.198 offerte attive e recenti su 4.710 senza descrizione sufficiente. Il dettaglio per fonte e per stato del recupero:

| Fonte (`public_ats`) | Senza descrizione, mai tentate | Con descrizione |
|---|---|---|
| sitemap_jsonld | 3.965 | 337 |
| ats_smartrecruiters | 1.020 | 103 |
| ats_lever | 138 | 65 |
| ats_greenhouse | 80 | 47 |
| altre | circa 50 | circa 60 |

Lunghezza delle descrizioni presenti: media 4.416 caratteri, 90° percentile 9.388.

**Quante servono davvero oggi.** Con le preferenze dei 3 utenti (aree e città, con la stessa regola di vicinanza del matcher) le offerte del radar compatibili sono 543 su 5.796; quelle ancora senza descrizione nelle città degli utenti sono 270. Le altre circa 3.900 non possono arrivare a nessun utente attuale: recuperarle ora costerebbe consumi senza effetto sui suggerimenti.

**Perché il recupero era lento.** `hunt-description-repair` gira 2 volte al giorno, prova 30 pagine ufficiali a giro e a ogni giro leggeva dal database tutte le offerte del radar senza descrizione nelle aree degli utenti con i metadata interi: 4.006 righe, 2,43 MB (misurati 2,4–2,6 MB per giro in `hunt_ops.function_usage_hourly`). Dal 21/12, con la guardia su `jobs` che conserva i metadata, i tentativi vengono registrati: il 21/12 ha provato 60 pagine e ne ha recuperate 24. Siti che oggi non restituiscono la descrizione: careers.otb.net (12), careers.zegnagroup.com (10), careers.richemont.com (7), talents.hermes.com (3), jobs.todsgroup.com (2).

## Fatto il 21/12 (PR #234, `hunt-description-repair` v6, commit `74a4bf71e02b06a090bd65c5301c066adaebbf5f`)

- La lista dei candidati si filtra nel database per le città scelte dagli utenti (più le offerte remote) e legge solo le colonne necessarie: da 4.006 righe e 2,43 MB a 270 righe e 0,09 MB per giro (misura con la stessa interrogazione, in sola lettura).
- Lotto da 30 a 60 pagine per giro. Le pagine si leggono dai siti ufficiali dei brand: è traffico in entrata verso la funzione, non egress di Supabase.
- Sulle righe del radar la funzione scrive solo la chiave `description_repair`; la guardia unisce i metadata (test in `guard.sql`).
- Verificato: la funzione si avvia (401 senza token). Da verificare al prossimo giro: MB misurati e numero di descrizioni recuperate.

## Effetto atteso sui consumi

| Voce | Prima | Dopo |
|---|---|---|
| lettura candidati di description-repair | 2,4–2,6 MB a giro, circa 5 MB al giorno | circa 0,1 MB a giro |
| descrizioni recuperate | 30 tentativi a giro | 60 tentativi a giro: le 270 in 2–3 giorni |
| matcher, letture in più | — | circa 1,2 MB una volta (270 descrizioni da circa 4,4 KB) e circa 1,2 MB al giorno nel giro completo giornaliero |

Il saldo è negativo: si risparmiano circa 5 MB al giorno e se ne aggiungono circa 1–2.

## Coordinamento con ChatGPT (#232 unita, #233 aperta)

- Entrambe cambiano la versione del motore: alla pubblicazione il matcher fa un giro completo che rilegge tutte le descrizioni delle offerte fresche (oggi 2,6 MB di testo; con le 270 nuove circa 3,8 MB, più le righe leggere ~2,9 MB). Proposta: pubblicare #232 e #233 **insieme**, con un solo cambio di versione, così il giro completo avviene una volta sola.
- Il matcher rifà un giro completo ogni 24 ore (`FULL_REFRESH_MS`), che rilegge ogni volta tutte le descrizioni. Più descrizioni recuperiamo, più costa questo giro. Suggerimento per ChatGPT: nel giro completo giornaliero riusare l'impronta della descrizione (già letta con `hunt_match_light_jobs`) e rileggere il testo solo quando l'impronta è cambiata.
- Nessun ricalcolo completo forzato è stato avviato.

## Lettori per i siti che non davano la descrizione (21/12, PR #236, `hunt-description-repair` v7, commit `2d2da3fa8b150016780090a55e67a48daf3ac354`)

Ho aperto una pagina reale per ogni sito (rispettando robots.txt) e provato l'estrattore sulle pagine fallite in produzione.

| Sito | Cosa ho trovato | Esito |
|---|---|---|
| careers.otb.net (SAP SuccessFactors) | Dati strutturati presenti; il lettore esistente estrae 2.650–4.966 caratteri dalle stesse pagine fallite in produzione | Causa del fallimento in produzione non nota: ora viene registrata (`description_repair.reason`) e le pagine vengono riprovate dopo 1 giorno |
| jobs.todsgroup.com (stessa piattaforma) | Il titolo è solo in `og:title`, non in `itemprop=title` | Lettore corretto: 3.832 caratteri dalla pagina reale |
| careers.zegnagroup.com (Altamira) | Testo nel blocco `jobDetail__body`, preceduto da una presentazione dell'azienda | Lettore nuovo: 3.450 caratteri, presentazione tolta, pagina di un altro ruolo rifiutata |
| talents.hermes.com (Oracle Recruiting) | Nella pagina c'è solo un riassunto troncato («People Manag...»); il testo completo arriva da un'interfaccia interna dell'app | Nessun lettore: niente interfacce interne e niente testo parziale |
| careers.richemont.com | Risponde con una verifica anti-bot di Cloudflare | Nessun lettore: la verifica non si aggira; il motivo `anti_bot` rimanda il tentativo di 14 giorni |

Nuovi tentativi: errori temporanei (HTTP 5xx o 429, timeout, rete) dopo 1 giorno; `anti_bot` dopo 14; gli altri motivi dopo 7. I fallimenti registrati prima del 21/12, senza motivo, vengono riprovati dopo 1 giorno. Verificato: la funzione si avvia (401 senza token). Da verificare dopo il giro delle 16:35 UTC: descrizioni recuperate per sito e consumo.

## Verifica in produzione (21/12, 15:32 UTC, giro avviato su richiesta dell'utente)

Un giro di `hunt-description-repair` v7 avviato a mano con il comando del cron (stesso effetto di un giro programmato).

- Risposta della funzione: 60 offerte del radar provate, **44 descrizioni recuperate** (il giro precedente: 24 su 60), 16 non disponibili; 6 offerte di altri scanner provate, 0 recuperate.
- Consumo del giro: **0,113 MB** (prima 2,4–2,6 MB).
- Offerte nelle città e aree degli utenti (608 con la regola larga del filtro): 382 con descrizione, 226 senza; di queste 174 non ancora provate, che arriveranno nei prossimi giri (60 a giro, 3 giri al giorno).
- Motivi registrati: careers.otb.net risponde **HTTP 403** alle richieste da Supabase (6 pagine), mentre da un'altra rete le stesse pagine si leggono: è un blocco verso i server di Supabase e HUNT non lo aggira. careers.richemont.com da Supabase non mostra la verifica Cloudflare ma la pagina non contiene un testo riconoscibile (`no_description`, 7) e 2 vengono recuperate dal blocco della pagina; timeout su jobs.lever.co (2) e jobs.monclergroup.com (1), riprovati dopo 1 giorno.
- Zegna e Tod's: nessuna loro offerta in questo lotto (l'ordine segue la vicinanza alle preferenze); il risultato arriverà nei prossimi giri.

## OTB tramite il radar su GitHub (22/12, PR #257)

careers.otb.net risponde HTTP 403 ai server di Supabase ma non al radar su GitHub, che apre già le pagine. Per le bacheche con `publish_descriptions` (oggi solo OTB) il radar salva il testo dell'annuncio dalla pagina ufficiale in `hunt2-preview/radar/descriptions.json`: solo offerte pubblicate, senza date, file riscritto solo quando cambia. `hunt-radar-import` (v5, commit `0a148cb75e9952c6e9349d16a3549520d855f071`) lo scarica da GitHub (non è egress di Supabase) e lo passa a `public.hunt_radar_set_descriptions`, che scrive solo nelle offerte del radar attive senza descrizione e non sostituisce mai un testo.

Verificato il 22/12: il primo file pubblicato ha 7 testi OTB (1.771–11.255 caratteri); nel database 7 offerte hanno il metodo `radar_official_page`; offerte OTB attive con testo 57 su 119. Le altre arrivano man mano che il radar riapre le pagine (ogni 2 giorni, al massimo 60 a giro).

## Prossimi passi (area di Claude)

1. OTB: fatto il 22/12 tramite il radar (vedi sopra); controllare nei prossimi giorni che le 119 offerte attive arrivino al testo.
2. Richemont: capire perché la pagina vista da Supabase non contiene un testo riconoscibile, senza aggirare la verifica anti-bot.
3. Quando un utente nuovo sceglie città o aree diverse, il filtro si allarga da solo (le preferenze si leggono a ogni giro).
4. Le offerte fuori dalle preferenze degli utenti restano senza descrizione finché qualcuno non le può ricevere.

## Richemont tramite il radar (22/12/2026)

Da Supabase careers.richemont.com restituisce spesso una pagina senza testo riconoscibile (`no_description`), mentre il radar su GitHub apre le stesse pagine e legge il JSON-LD. Dal 22/12 la bacheca Richemont ha `publish_descriptions: true`, come OTB. Prima del cambio: 241 offerte attive, 17 con testo.
