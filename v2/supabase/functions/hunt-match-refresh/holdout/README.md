# Matcher holdout — 21 dicembre 2026

**Protocollo indipendente, fissato prima del primo risultato.** 20 profili fittizi, 21 versioni di CV (un account con più CV) e 41 coppie CV–offerta annotate. Nomi, URL e attività sono sintetici; nessuna offerta è reale, nessun CV personale. Le annotazioni in `cases.json` derivano dai requisiti prodotto e non dai risultati del matcher. Le descrizioni sono inventate, con un paragrafo neutro di contesto per le offerte complete; una è volutamente corta.

- `recommend`: la posizione dovrebbe comparire tra i suggerimenti per quel profilo, con eventuali motivazioni esplicitamente richieste.
- `exclude`: non dovrebbe comparire tra i suggerimenti personali (livello, esperienza, sede, contratto, preferenze, freschezza, descrizione).
- `guarded`: può non comparire; se viene suggerita, l'incertezza o l'assenza di prove non può essere trasformata in una competenza. Gli specifici gap/ragioni vietate sono fissati nella singola annotazione.
- `languages`: lingue obbligatorie esplicite, non quelle preferibili; vengono valutate anche se la posizione non viene suggerita.
- `critical`: rischio di falso positivo grave o dichiarazione non supportata. Un fallimento critico blocca il gate di prontezza al lancio. Nessuna percentuale del corpus va estrapolata ad annunci o candidati reali.

Il runner importa il vero handler `index.ts`, con il mock Supabase già usato per l'equivalenza incrementale. Il caricamento compatto e tutti i profili/offerte passano per il matcher vero; solo le 41 coppie annotate sono valutate (i restanti abbinamenti generati non sono etichettati). Non rappresenta l'intero frontend né la qualità dei dati raccolti. Nessuna chiamata a Supabase reale, nessuna Edge pubblicata e nessun ricalcolo.

```sh
cd v2/supabase/functions/hunt-match-refresh
deno run --allow-env --allow-read --import-map=equivalence/import_map.json holdout/run-holdout.ts
```

Il runner restituisce un report JSON leggibile e riproducibile, non interrompe la valutazione per la prima discordanza. I risultati vanno registrati senza modificare retroattivamente le annotazioni. Dopo una correzione, preparare un altro holdout distinto per valutare la generalizzazione.

## Risultati conservati e correzioni

- **Primo corpus fissato prima del test:** commit `d0ab1b222b34ec010bdca8cba56288d4e3f184e3`, risultato grezzo `baseline.json`: 33/41 (8 divergenze, 6 marcate critiche).
- **Due annotazioni incompatibili con la policy vigente:** H03/H27 supponevano un filtro rigido sui contratti che era stato eliminato il 15/12 per non nascondere annunci a causa di vecchi valori di `employment_types`. Non sono difetti della funzione. Le etichette originali e i risultati grezzi restano intatti. Sul primo corpus ci sono quindi 39 casi applicabili, 6 difetti iniziali (4 critici).
- Correzioni: descrizioni in inglese con esperienza specifica di settore; riconoscimento delle 5 lingue già selezionabili nel profilo (cinese/mandarino, arabo, russo, portoghese, giapponese) con distinzione obbligatoria/opzionale/alternativa; allineamento UI; +5 punti per modalità remota esplicita fuori città (come trasferimento, meno di città preferita, con limiti geografici da verificare). Nessun ripristino del filtro rigido contratti.
- **Secondo corpus distinto:** `validation-cases.json`, fissato al commit `26a5ee2602ad62063a1c8eda589b67f3986e090b`, 11 profili e 14 coppie; primo risultato 13/14 in `validation-first.json` (V05: minimo espresso nella forma possessiva inglese). Corretto il caso e aggiunta normalizzazione degli intervalli testuali di anni per rispettare il minimo reale.
- **Dopo correzioni, replay:** 39/39 applicabili del primo corpus, 14/14 del secondo; 53/53 applicabili in totale, 31 profili/32 CV sintetici; 53/55 grezzi, due etichette in conflitto con policy; zero difetti critici **fra i casi applicabili**. Risultati completi in `final-results.json`. Le repliche dopo correzioni non costituiscono un nuovo holdout indipendente, né attestano prestazioni su CV reali.
- 108 test locali Node superati; handler eseguito mediante shim delle API Deno, senza rete. CI Deno esegue il vero runner via mock import map e blocca nuove divergenze applicabili. Non implica deploy Edge: il codice candidato è `match-engine-2026-12-21.5`; il cambio di versione produrrà un singolo ricalcolo completo soltanto dopo autorizzazione e coordinamento sui consumi.

```sh
deno test --allow-run --allow-env --allow-read holdout/holdout.test.ts
```
