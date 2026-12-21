# HUNT — Requisiti linguistici multilingue (21/12/2026)

**Stato:** implementazione separata in PR, nessun deploy Edge né ricalcolo avviato. Area ChatGPT (matcher); scanner/recupero descrizioni restano di Claude. Non pubblicare prima della verifica del primo giro programmato v29 e di un'autorizzazione specifica.

## Problema
La funzione v29 rileva soprattutto frasi come “fluent English” o “English required”. Con descrizioni ufficiali italiane, francesi, tedesche e spagnole, può non mostrare un requisito reale, oppure confondere una lingua preferita con un obbligo.

## Soluzione
- Condivisa estrazione di italiano, inglese, francese, tedesco, spagnolo nelle cinque lingue, con accenti e forme composte.
- Valuta obbligatorietà o livello esplicito, non semplici menzioni di nazionalità, documenti o clienti. Preferenze ed espressioni negative non diventano requisiti.
- Alternative (es. “English or French required”) non vengono trasformate in due requisiti obbligatori. Per ora richiedono lettura manuale; non è un parser semantico completo, non verifica l'effettivo livello linguistico.
- CV confermato: riconosce nomi localizzati e campi strutturati language/name; assenza dichiarata non è prova positiva. Lacuna significa “non documentato”, non “non sai la lingua”. In assenza di lingue documentate segnala ma non penalizza.
- Motore .4, modello cv-evidence-v3 e formato hard_requirements invariati: eventuale deploy produrrà un solo giro completo per ricalcolare i nuovi requisiti. Nessuna migrazione o richiesta DB in più.

## Test locali
- 47 estratti di annunci etichettati sinteticamente, 20 esempi di campi lingua dei CV interamente sintetici; non sono 20 CV reali né una misura di accuratezza generale.
- 127 test Node del matcher, 21 scenari del vero handler con Supabase in memoria: snapshot di risultati e analisi identici in modalità incrementale/full/legacy. Caso end-to-end aggiunto: annuncio italiano, inglese obbligatorio e francese gradito; solo inglese negli hard requirements, gap esplicito, una sola offerta rivalutata in modalità incrementale.
- 5 test CV ranking del dossier PR #238 passati con il modulo condiviso aggiornato.
- Limiti: sinonimi imprevisti e alternative complesse; non inferisce competenza o livello. Da validare su descrizioni ufficiali campionate e dati sintetici, poi misurare egress nel prossimo rilascio coordinato. Nessun dato personale copiato o elaborato in produzione.

## Verifica su piccolo campione reale (sola lettura, 21/12)
23 brevi estratti di annunci pubblici recenti e verificati, ottenuti con query aggregata/limitata a stringhe di massimo 450 caratteri, senza CV o utenti. 22 estratti con esito manualmente interpretabile; uno con semplice menzione di conoscenza senza contesto obbligatorio escluso. Vecchio parser: 8/22 corrispondenze esatte; nuovo primo passaggio: 18/22; dopo tre correzioni lessicali, 22/22. Nel campione non sono comparsi estratti spagnoli, quindi per lo spagnolo restano i test sintetici. Questo è un **campione di sviluppo mirato, non indipendente o rappresentativo**: serve a trovare errori, non è una stima di accuratezza. Non sono stati pubblicati gli estratti originali nel repository. Nessun ricalcolo avviato.
