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
