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

## Prossimi passi (area di Claude)

1. Lettori della descrizione per i siti che oggi non la danno (OTB, Zegna, Richemont, Hermès, Tod's), solo dalla pagina ufficiale e senza aggirare protezioni.
2. Quando un utente nuovo sceglie città o aree diverse, il filtro si allarga da solo (le preferenze si leggono a ogni giro).
3. Le offerte fuori dalle preferenze degli utenti restano senza descrizione finché qualcuno non le può ricevere.
