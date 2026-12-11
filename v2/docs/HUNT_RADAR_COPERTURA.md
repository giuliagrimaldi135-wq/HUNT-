# HUNT — Mappa di copertura del radar

Obiettivo concordato con l'utente il 09/12/2026: **radar completo**. Per ogni marchio: dove pubblica le offerte e se il radar le legge.
Regole: solo fonti ufficiali; robots.txt rispettato; niente API interne, chiavi estratte dai siti o finti browser; niente date inventate.

Legenda: ✅ coperto · 🟡 parziale · 🔜 da aggiungere (fonte trovata) · 🔍 da verificare · ⛔ bloccato (motivo)

## Già coperti (al 09/12/2026)
Kering (Gucci, Saint Laurent, Bottega Veneta, Balenciaga, McQueen, Brioni, Boucheron, Pomellato, Qeelin, Ginori, Kering Eyewear) ✅ ·
Prada Group / 1913 Group (Prada, Miu Miu, Church's, Marchesi, Versace) ✅ · Richemont (Cartier, Van Cleef & Arpels, Montblanc, Chloé, Buccellati, Delvaux…) ✅ ·
Moncler Group ✅ · OTB (Diesel, Marni, Jil Sander, Maison Margiela) ✅ · Max Mara Fashion Group ✅ · Dolce&Gabbana ✅ · Valentino ✅ · Burberry ✅ ·
Hugo Boss ✅ · PVH (Tommy Hilfiger, Calvin Klein) ✅ · Tod's Group (Tod's, Roger Vivier, Hogan, Fay) ✅ · Trussardi ✅ · EssilorLuxottica ✅ ·
SMCP ✅ · Mulberry ✅ · Audemars Piguet ✅ · Sisley Paris ✅ · Toteme ✅ · Filippa K ✅ · Suitsupply ✅ · On Running ✅ · Farfetch ✅ · Vestiaire Collective ✅ · Veepee ✅ · Primark ✅ ·
Hermès 🟡 (pagine ufficiali trovate con ricerca web, verificate a ogni giro) · **H&M Group ✅ (aggiunto il 09/12)** · **Mytheresa ✅ (aggiunto il 09/12)** · **L'Oréal, Puig, Rolex ✅ (aggiunti il 10/12)**

## Lista concordata il 09/12/2026

| Marchio | Stato | Dove / perché |
|---|---|---|
| H&M Group | ✅ | SmartRecruiters pubblico `HMGroup` (1.511 annunci) |
| Ferragamo | 🔍 | il sito ufficiale rimanda a LinkedIn: nessun portale proprio trovato |
| Zegna | ⛔ per ora | careers.zegnagroup.com: sitemap ferma a maggio 2025, pagine in 404 |
| Etro | ⛔ per ora | etro.careers.adp.com (ADP): robots consente /vacancy, ma la pagina è composta nel browser e la sitemap punta a un host interno ADP non raggiungibile |
| Missoni | 🔍 | |
| Aeffe (Moschino, Alberta Ferretti) | 🔍 | |
| Twinset | 🔍 | |
| Liu Jo | 🔍 | |
| Pinko | 🔍 | |
| Calzedonia / Oniverse (Intimissimi, Tezenis, Falconeri) | 🔍 | careers.calzedoniagroup.com non raggiungibile da qui (da riprovare) |
| Geox | 🔍 | |
| Herno | 🔍 | |
| Inditex (Zara, Massimo Dutti…) | 🔍 | inditexcareers.com ora rimanda a inditexpeople.com |
| Zalando | ✅ | jobs.zalando.com: sitemap con 160 annunci; pagine senza JSON-LD, ma titolo e luogo visibili («Location: Germany - Berlin») letti dal testo della pagina; data non indicata → «rilevata» |
| Mytheresa | ✅ | career.mytheresa.com: elenco pubblico /en/open-positions (la sitemap usa cHash vietati dal robots), pagine con JSON-LD; data delle pagine non affidabile → «rilevata» |
| Yoox / YNAP | 🔍 | |
| LuisaViaRoma | 🔍 | |
| L'Oréal (Luxe compreso: Giorgio Armani Beauty, YSL Beauty, Valentino Beauty, Prada Beauty, Lancôme…) | ✅ | careers.loreal.com: sitemap dichiarata nel robots (1.482 annunci), pagine /en/job/ con JSON-LD e date vere |
| Estée Lauder | 🔍 | elcompanies.com/careers: portale ATS non ancora individuato |
| Puig (Byredo, Charlotte Tilbury, Carolina Herrera, Rabanne…) | ✅ | jobs.puig.com (SuccessFactors): sitemap con 194 annunci, microdata |
| Swatch Group | 🔍 | swatchgroup.com/en/job-finder: da verificare (robots ok) |
| Rolex (e Tudor) | ✅ | carrieres-rolex.com (SuccessFactors): sitemap con 187 annunci, microdata |
| LVMH (Fendi, Bulgari, Loro Piana, Sephora…) | 🟡 parziale | **Sephora ✅** (jobs.sephora.com, 1.216 annunci, 178 in Italia), **LVMH Perfumes & Cosmetics ✅** (SmartRecruiters, Nord America), **DFS ✅** (careers.dfs.com). lvmh.com (Louis Vuitton, Dior, Fendi, Bulgari, Loro Piana, Moët Hennessy…): offerte assenti dalla sitemap e pagine 404 ai lettori automatici → **ricerca web assistita attiva dall'11/12** (famiglia `curated_web_search`: link lvmh.com, etichetta «verifica sul sito», uscita dopo 7 giorni non ritrovata). Tiffany (tiffanycareers.com): 403 |
| Armani | ⛔ | SuccessFactors con robots `Disallow: /`; via possibile: ricerca assistita |

Aggiornata a ogni giro autonomo (registro §12 di `HUNT_MASTER_REFERENCE.md`).
