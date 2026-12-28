# Settimana 1: evidenze per la decisione GO/NO-GO del 29/12/2026

Preparato da Claude il 28/12/2026 per la decisione dell'utente. Per ogni punto è indicato se è **verificato** (letto in produzione o su GitHub), **dedotto** o **da verificare**.

## Criteri e stato

| Criterio | Stato | Evidenza |
|---|---|---|
| Traffico misurato delle funzioni sotto 60 MiB al giorno, 22-27/12 | Verificato | Lettura di ChatGPT del 28/12; il 28/12 è incompleto. Ciclo di fatturazione 08/12-08/01: 1,54 GB usati su 5 GB alle 05:09 UTC del 28/12, con 10,8 giorni rimanenti (`hunt_ops.scan_control`). |
| Supabase non sospeso | Verificato | Controllo quota HTTP 200 (ChatGPT, 28/12). |
| Errori delle funzioni | Verificato | Unico errore nei giorni completi: `hunt-radar-import` del 23/12 alle 02:52 UTC (pagina HTML del gateway). Correzione #316 pubblicata il 28/12 (versione 6, commit `e0509592`). I 4 giri dell'import dal 27/12 08:52 al 28/12 02:52 sono riusciti con la versione precedente; il primo con la versione 6 è quello delle 08:52 del 28/12, **da verificare**. |
| Telemetria affidabile | Non ancora | Vedi sotto: due falsi allarmi con causa trovata e corretta nel codice (#321, #333), **correzione non applicata**. |
| Uncached Egress reale | Manca | `days_recorded = 0`: Supabase non espone questo valore a SQL né alle funzioni. Si legge solo nella pagina Usage del pannello. |
| Doppioni | Verificato | `job_url_merge_plan()` = 0, nessun doppione unito tornato attivo, 0 offerte Alighieri attive (28/12 05:30 UTC). I 33 "duplicati ATS condivisi" segnalati da ChatGPT sono **da verificare**: non ho ancora letto quale regola li conta. |
| Offerte vecchie | Aperto | 271 attive con verifica più vecchia di 7 giorni (28/12). Analisi sotto. |
| Fonti degradate | Aperto | Moncler non risponde dal 17/12 (#285). Messika passata alla ricerca web il 25/12 (#322). GitHub ha lanciato pochi giri programmati il 26-27/12: radar riavviato a mano 5 volte. |

## Telemetria: causa degli allarmi `telemetry_untrusted`

L'allarme si è aperto ogni mattina dal 23/12 (#312, #318, #320, #324, #329, #335) e si è chiuso al controllo successivo.

1. **`hunt-push-notify`** (verificato in produzione il 28/12). Gira alle 7:31, 11:31 e 17:31 UTC; la regola dava 12 ore di età massima, ma la pausa notturna è di 14 ore. Dalle 06:00 alle 07:31 risultava "obsoleta" in tutti e quattro i controlli rifatti (25, 26, 27 e 28/12 alla stessa ora). Correzione: età massima almeno pari alla pausa più lunga più 90 minuti (#321).
2. **`hunt-brand-website-repair`** (verificato). Gira una volta al giorno alle 05:36. Le misure sono per ora intera (bucket 05:00), i lanci al minuto: per 46 minuti ogni mattina il giro di due giorni prima esce dalle misure ma non dai lanci, e la funzione risulta con un giro mancante. È questo l'allarme delle 05:09 del 28/12. Correzione: misure e lanci partono dalla stessa ora intera (#333).
3. **Misura persa davvero** (verificato): il lancio di `hunt-brand-website-repair` del 24/12 alle 05:36 non ha lasciato nessuna misura. Le correzioni non lo nascondono: un giro lanciato e non misurato resta un giro mancante (test `telemetry_hour_window_test.sql`).

**Modifica proposta alla produzione**, da autorizzare: applicare la migrazione `20261228100000_hunt_telemetry_hour_window.sql`, che contiene anche la regola di #321.
- Cosa cambia: solo la funzione `hunt_ops.function_telemetry`, che decide se una misura è affidabile. Tabelle, cron, permessi e livello di scansione non cambiano.
- Rischio: più tolleranza per le funzioni rare. Un giro saltato di `hunt-push-notify` si vede dopo circa 2,5 ore invece che subito. Un giro lanciato e non misurato viene ancora segnalato.
- Ritorno indietro: riapplicare la funzione della migrazione `20261222110000_hunt_telemetry_coverage.sql` (in produzione oggi; md5 del sorgente `c2430c1ae6ba188c3cc4d577912546fa`).

## Offerte vecchie: 271 con verifica più vecchia di 7 giorni

Confronto fatto il 28/12 con il radar pubblico delle 03:23 UTC.

- **35 sono ancora nel radar pubblico** (Zegna 23, Valentino 4, Prada 3, Kering 2, Prada Group 2, Gucci 1): risultano aperte sul sito ufficiale. Nel database manca solo l'aggiornamento della data di verifica, perché l'import del radar aggiorna soltanto le offerte create da lui.
- **236 non sono nel radar.** Le prove raccolte il 28/12 da questo ambiente:
  - 21 chiuse secondo l'API pubblica SmartRecruiters (`active=false`): Max Mara 12, H&M Group 9;
  - 3 pagine Kering che rimandano all'elenco delle offerte;
  - 6 pagine Prada che passano al nuovo dominio `jobs.1913group.com`: possibile doppione di un'offerta attiva, **da verificare** nel database;
  - 18 ancora aperte secondo SmartRecruiters (`active=true`);
  - 61 pagine Kering, Valentino e Prada che rispondono 200 senza rimando: nessuna prova di chiusura;
  - Pandora (69), Puma (38), AllSaints (14) e Aeffe (7) non sono raggiungibili da questo ambiente: nessuna prova.

**Modifica proposta alla produzione**, da autorizzare: chiudere le 24 offerte con prova (21 SmartRecruiters e 3 Kering) con stato `closed_verified` e `metadata.closed_reason` (motivo, fonte, data, stato precedente), senza cancellare righe. Le 6 Prada solo dopo aver trovato il doppione attivo.
- Rischio: basso, perché la prova arriva dalla fonte ufficiale. Le offerte chiuse escono dal feed degli utenti.
- Ritorno indietro: riportare `state` al valore salvato in `closed_reason`.

## Proposta di decisione

Dedotta dalle evidenze. La decisione è dell'utente.

- **GO sui consumi**: sei giorni completi sotto la soglia, ciclo al 31 % della quota con un terzo del ciclo ancora da fare, nessuna sospensione.
- **Prima di aumentare la frequenza degli scanner** servono:
  1. la telemetria affidabile, cioè la migrazione applicata e una mattina senza allarme;
  2. il primo giro verificato dell'import con la versione 6;
  3. almeno un valore reale di Uncached Egress dalla pagina Usage.
- Le offerte vecchie e Moncler non bloccano la decisione sui consumi: riguardano la qualità dei dati.
