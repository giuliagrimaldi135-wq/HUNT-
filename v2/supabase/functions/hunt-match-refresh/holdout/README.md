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

## 22 dicembre — confronto del rollback e challenge indipendenti

Il confronto offline usa i nove file del matcher v28 (la logica esatta attiva in v30) al commit `0be60495cc101d885946c589c26eab306e7fd64a`, e il candidato .5 al commit `504353607b5b65a1854abbf6168b1faae4e1cf48`. File estratti e verificati per SHA blob, runner reale con mock, senza rete. Sui 53 casi applicabili originari: v30 40/53, cinque divergenze critiche; .5 53/53. Questi sono replay su casi noti, non un nuovo benchmark indipendente.

Il corpus `week1-challenge-cases.json` (6 profili, 8 coppie), congelato prima della valutazione in `606ecd6a244a84107f308a20782cadcd7596d72e`, ha scoperto un difetto critico nuovo: 24 mesi di esperienza non erano riconosciuti come due anni. W06 conserva l'etichetta originaria relativa al limite 15 giorni, ma non è applicabile al matcher interno che mantiene 20 giorni: il test separato verifica il filtro effettivo del frontend. Il candidato .5 passa 6/7 applicabili, la v30 5/7. Corretto il parser di durata in mesi, senza cambiare il limite del catalogo, titoli o contratti. La versione candidata passa a .6, **non pubblicata su Edge**.

Secondo corpus distinto `week1-duration-validation-cases.json` (4 profili, 6 coppie) congelato prima della valutazione nel commit `ad1820189266d5678e9e89fd757727bb602840d4`: 6/6 al primo test. Replay finale: **66/66 applicabili su 69 coppie grezze, 41 profili e 42 CV**, zero divergenze critiche applicabili. H03/H27/W06 restano registrati e separati. Test automatici Deno bloccano nuove divergenze applicabili e verificano il filtro frontend. Dati esclusivamente inventati.

Report grezzi e misure in `week1-comparison-results.json`. Test su 5.827 offerte sintetiche (40% e 100% descrizioni complete): output/digest del candidato .6 invariati rispetto al .5, stima letture identica, 11,60–19,02 MB per full sintetico. CPU locale elevatamente variabile (due ripetizioni intercalate a 100%: v30 4.599/3.839 ms, .6 3.853/4.730 ms): non dimostra il limite CPU di Supabase. Il gate di pubblicazione richiede ancora verifica runtime espressamente autorizzata, coordinamento consumi e rollback pronto. Nessun ricalcolo manuale o deploy effettuato.
