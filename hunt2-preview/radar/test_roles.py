"""Role family and seniority from real multilingual job titles (25/11/2026 radar)."""
import re
import unittest
from pathlib import Path

import refresh

ROLE_CASES = {
    "Retail & Retail Operations": [
        "Client Advisor (Vancouver Holt Renfrew)", "Sales Associate - Part-Time",
        "Conseiller de Vente H/F - CDD - Galeries Lafayette Nice Massena",
        "Prodavač/ka - DPP", "Addetta vendite - Milano", "Commessa part time",
        "Store Manager - Harvey Nichols - Edinburgh", "Client Advisor/ Stylist - Belmont Outlet",
        "Sales Supervisor, Full-Time - Houston Galleria", "Verkäufer (m/w/d) Outlet Metzingen",
        "Conseiller.ère de vente - CDD temps plein", "Addetto/a alle vendite - Serravalle",
        "Stock Associate - Part Time", "Studentische Aushilfe Tommy Hilfiger Bayreuth (m/w/d)",
        "Vendedor/a - El Corte Inglés", "Démonstrateur.rice - Printemps", "Stockiste H/F - CDD",
        "Selling Supervisor", "Department Manager - Menswear", "PRADA Team Manager Las Vegas Bellagio",
        "Assistant Manager", "Full Time Supervisor, Tommy Hilfiger - Swords",
        "Associé(e) aux ventes - Temps partiel", "Doradca Klienta - BOSS Westfield Mokotów (k/m/n)",
        "Asesor de Moda - BOSS Interlomas", "Verkoopmedewerker - Antwerp", "PRADA Stock Manager Rodeo Drive",
        "PT Seasonal Associate -BOSS Orlando Int.", "Promotor de Corner - HUGO, Liverpool La Perla",
        "Auxiliar en piso de venta - BOSS Antara", "Subgerente - HUGO Satelite", "Concession Leader", "Keyholder - BOSS Fairview", "Welcome Host", "Client Consultant", "Esthéticien.ne Maison Sisley Bordeaux - CDI", "PRADA Client Services Advisor",
        "Mini-Jobber Tommy Hilfiger Freiburg (m/w/d)", "PRADA General Manager Aspen", "PRADA In Store Training Manager, London Store"],
    "Merchandising": ["Merchandising Intern (6 months)", "Director, Merchandising - Dresses"],
    "Visual Merchandising": ["VISUAL MERCHANDISER", "Visual Merchandising Manager Enschede"],
    "Buying": ["Purchasing Assistant", "[Fashion] - Acheteur.se Matières Premières H/F - CDI",
               "Associate Buyer, Underwear - Calvin Klein", "Stage Ufficio Acquisti"],
    "Planning & Allocation": ["Regional Planner", "Manager, Commercial Planning", "PLANIFICATEUR PRODUITS FINIS (H/F)"],
    "E-commerce & Digital": ["Site Merchandising Associate", "PRADA Manager Ecommerce Performance", "Director, Amazon - Calvin Klein", "Digital Trading Assistant"],
    "HR & Talent": ["HR Assistant - intern", "Recruiting Coordinator, Palo Alto",
                    "Gestionnaire Ressources Humaines", "Stage Risorse Umane",
                    "P&C ADMINISTRATOR", "People & Culture Intern", "Digital Learning Manager",
                    "Chargé(e) RH (H/F) - CDD de janvier 2027 à Mai 2027", "Training Manager", "CORPORATE COMPENSATION & BENEFITS EXPERT - CDI (F/M/X)", "ER Specialist", "Chargé de SIRH H/F - CDI"],
    "Finance & Legal": ["International Tax Manager", "Lead Accountant, Inventory",
                        "Internal Audit Internship", "Senior Legal Counsel - Privacy",
                        "Senior Manager, Accounts Receivable", "Governance & Risk Manager (GRC)",
                        "Comptable Achat Négoce - CDD - (H/F/X)",
                        "Tresury & Credit Specialist - L.68/99", "M&A Internship", "US Claims Specialist", "Stagiaire Contrôleur Financier H/F"],
    "Technology": ["Senior Fullstack Engineer", "Cyber Security Specialist", "IT Operations Manager",
                   "Senior Solution Architect", "VERSACE IT Infrastructure Specialist",
                   "Platform Manager Integrations", "Machine Learning Engineering Manager",
                   "Governance & Risk Manager - Cyber Security",
                   "SRE - W/M/X", "Développeur Full Stack"],
    "Production & Sourcing": ["Sourcing Manager, Kids & Baby", "Quality Laboratory Internship",
                              "Modellista abbigliamento donna", "Horloger Analyste",
                              "Team Leader Stone Setting", "Manager, Raw Materials Shoes", "Tailor - Sloane",
                              "Head of - Apparel Materials Development (Performance)",
                              "Intern Orlatura", "Addetto/a al Taglio Tessuti - Abbigliamento", "Senior Garment Technologist", "Mécanicien Modèle H/F", "Ouvrier Joaillier",
                              "Stage Industrializzazione Pelletteria",
                              "Apprentissage - Micromécanicien (CFC)", "Programmeur-Régleur", "Dessinateur Complet"],
    "Product Management & Development": ["Product Development Manager", "Stage Sviluppo Prodotto Calzature",
                                         "Internship Global Product Management BOSS WW (m/f/d)"],
    "CRM & Clienteling": ["CRM Manager", "Customer Service Advisor (English Speaker)",
                          "Customer Experience Specialist", "Loyalty & Customer Growth Manager",
                          "Senior Private Client Growth Manager"],
    "PR, Communications & Events": ["Image Events Intern", "Press Manager", "Digital Content Intern",
                                    "Stage - Assistant Presse & Influence H/F"],
    "Marketing & Brand": ["Brand Management Trainee (6 to 12 months)", "Trade Marketing Specialist", "Senior SEM Manager",
                          "Senior Lead - Brand Experience, Japan"],
    "Data & Analytics": ["Data Engineer", "Head of Business Intelligence"],
    "Design & Creative": ["Graphic Design Intern", "Senior Designer RTW", "Art Director"],
    "Facilities & Store Development": ["Director of Facilities", "CDI - Store Planning Manager H/F",
                                       "Technicien de Maintenance H/F CDI",
                                       "Health and Safety Manager",
                                       "Environment, Health, and Safety Communication & Training Assistant",
                                       "EXPERT – HEALTH, SAFETY & ENVIRONMENT", "[Richemont] Safety Officer"],
    "Wholesale & Commercial": ["Account Manager - New Business", "Showroom Dresser",
                               "Senior Lead - Sales Distributors",
                               "Account Executive - Diesel NAM", "International Business Development Manager"],
    "Supply Chain & Logistics": ["Warehouse Associate", "Magazziniere - Max Mara - Milano via Orefici",
                                 "Ausbildung Fachlagerist (m/w/d)", "Operations Supervisor, 2nd Shift",
                                 "Process Assistant (Picking)",
                                 "Customs Intern", "SIOP Demand & Requirements Internship"],
}

LEVEL_CASES = {
    "internship": ["Working Student (m/f/x) Bochum in Part Time", "Werkstudent Business Development (m/w/d)", "CAMPAIGN MANAGER (Praktikum) (W/M/X)", "Stage Compliance di Prodotto",
                   "Prácticas Marketing Madrid", "Merchandising Intern (6 months)", "Tirocinio HR",
                   "Beca People & Culture", "Thesis Collaboration: Style 3D - Pattern Development (m/f/d)"],
    "trainee": ["Contrat en alternance - Assistant RH", "Apprendista commessa", "HR Trainee (m/w/d)"],
    "head_director": ["Head of UX/UI (H/F/X)", "Directrice de boutique"],
    "senior_manager": ["Senior Finance Analyst", "Sr Manager, Last Mile Delivery"],
    "manager": ["Store Manager", "PT Floor Leader - Valencia", "Abteilungsleiter - Gera (m/w/d)", "Teamleiterin Fläche"],
    "assistant": ["Purchasing Assistant", "Assistente di direzione"],
    "junior": ["Sourcing Associate (Fresh Graduate)", "Junior Buyer"],
    "unspecified": ["Client Advisor", "Sales Associate - Part-Time", "Asset Protection Partner"],
}


ITALY_CASES_20261206 = {
    "Supply Chain & Logistics": ["Specialista Flussi e Trasporti"],
    "Retail & Retail Operations": ["STAGE STOCK SPECIALIST FULL TIME"],
    "Production & Sourcing": ["Addetto Preparazione/Scarnitura Tolentino", "QC- Specialist Fourth Official",
                              "KERING EYEWEAR Polishing Operator", "Bottega dei Mestieri",
                              "BOTTEGA VENETA RTW Costing - Times&Methods Specialist",
                              "BOTTEGA VENETA LG Sample Operations Support"],
    "Wholesale & Commercial": ["KERING EYEWEAR Junior DOS & Fashion Multibrands Manager"],
    "Product Management & Development": ["Activewear & Accessories Category Specialist",
                                         "Product Assistant_Maternity Cover"],
    "E-commerce & Digital": ["GUCCI _Global Digital Business Performance Intern"],
    "Technology": ["KERING System Expert", "Signal Processing Manager"],
    "Facilities & Store Development": ["BOTTEGA VENETA Corporate Security Specialist (Fixed Term)"],
    "Finance & Legal": ["KERING Privacy Officer Italy (Fixed-Term)"],
}
for _family, _titles in ITALY_CASES_20261206.items():
    ROLE_CASES.setdefault(_family, []).extend(_titles)


FRENCH_CASES_20261206 = {
    "Retail & Retail Operations": ["BOTTEGA VENETA Part Time Sales - #7", "BALENCIAGA Client Ambassador - Barcelona",
                                   "Style Advisor m/w/d", "Retail Training Intern"],
    "Buying": ["BALENCIAGA - Stagiaire Achats Indirects - Janvier 2027 (F/M)"],
    "Finance & Legal": ["Comptable Achat Négoce - CDD - (H/F/X)", "KERING Cash Manager",
                        "BALENCIAGA – Global Consolidation Manager (F/H)"],
    "Supply Chain & Logistics": ["KERING Stagiaire Douane & Fiscalite indirecte - juillet 2027 (stage)",
                                 "Parttime Magazijnmedewerker Rotterdam Forum", "Stock Administrator",
                                 "SAINT LAURENT Stage Inventory Control Assistant H/F"],
    "Production & Sourcing": ["BALENCIAGA – Coupeur (F/H)", "Polisseur (H/F) CDI", "SAINT LAURENT Mécanicien(ne)"],
    "Product Management & Development": ["SAINT LAURENT Stage Assistant(e) Développement Cuir H/F",
                                         "BALENCIAGA - Stagiaire Développement Produit Maille - Janvier 2027 (F/H)"],
    "CRM & Clienteling": ["BOTTEGA VENETA - Client Engagement Executive", "KERING Head of Client Activation"],
    "Facilities & Store Development": ["BALENCIAGA - Stagiaire Sécurité & Sureté - Mars 2027 (F/H)"],
    "Data & Analytics": ["BALENCIAGA – Stagiaire Business Analysis – Mars 2027 (F/H)", "KERING Client BI Technical Lead"],
    "HR & Talent": ["BALENCIAGA Human Resource Intern", "BOUCHERON Training Intern"],
}
for _family, _titles in FRENCH_CASES_20261206.items():
    ROLE_CASES.setdefault(_family, []).extend(_titles)

# 21/12/2026: titoli reali del radar che restavano senza area (982 su 5920).
for _family, _titles in {
    "Retail & Retail Operations": [
        "Full Time Sales Lead", "Doradca / Doradczyni Sprzedaży (Gemini Park)", "Prodajni savetnik (Ada mall Beograd)",
        "美容顾问-长沙万象城-YSL", "Directeur.rice de magasin", "Directeur Magasin (F/H) - Louvain la Neuve - CDI",
        "Pardavėja (-s) konsultantė (-as) H&M PC Ozas, Vilnius (20h, laikinai)", "Abteilungsleiter - Gera (m/w/d)",
        "Kiehl's Since 1851-Part Time Skin Care Sales-Denver, CO (Cherry Creek)", "Consejero/a de Belleza Campaña de Navidad San Sebastián",
        "Conseiller/Conseillère beauté Horaire souple", "Trainer, Prada, Shanghai", "Formateur commercial (H/F)",
        "Teamleiter Fläche (all genders) Hamburg", "H&Mデパートメントマネージャー（H&M イオンモール今治新都市）"],
    "Visual Merchandising": ["Parduotuvės vizualistas (-ė), H&M PLC Panorama, Vilnius (pilnas etatas)",
                             "H&M Marchandiseur/euse visuel(le)", "VMD Manager"],
    "Facilities & Store Development": ["Asset Protection Partner", "Manager Technique de Sûreté (H/F)", "Électromécanicien"],
    "Finance & Legal": ["Juriste Droit des Affaires Contrats Commerciaux & Conformité (f/h) - CDI - Paris",
                        "Analyste financier Luxe", "Intern Control Interno"],
    "HR & Talent": ["CDI - Responsable Rémunérations & Avantages Sociaux France (F/H/X)"],
    "Supply Chain & Logistics": ["Sr. Manager, Last Mile Delivery", "Manager Zollabwicklung (all genders)",
                                 "[L'Oréal Korea] Sr. DC Inbound Specialist"],
    "Production & Sourcing": ["Ironing Operator (Celebrities)", "Addetto/a allo stiro", "Digital Authentication Associate - CDD",
                              "Apprentissage de sertisseur·euse de pierres précieuses CFC"],
    "Product Management & Development": ["Stage in Ricerca e Sviluppo dei Tessuti",
                                         "CDD - Chargé.e d'études Evaluation Sensorielle - Recherche & Innovation",
                                         "BALENCIAGA - MRTW Development intern – Mars 2027 (H/F)"],
    # Ricerca tecnica resta Tecnologia: la regola R&D viene dopo Tecnologia.
    "Technology": ["IT Research & Innovation Domain Architect"],
}.items():
    ROLE_CASES.setdefault(_family, []).extend(_titles)


class RoleFamilies(unittest.TestCase):
    def test_real_titles(self):
        for family, titles in ROLE_CASES.items():
            for title in titles:
                with self.subTest(title=title):
                    self.assertEqual(refresh.role_family(title), family)

    def test_unknown_stays_empty(self):
        for title in ("Producer", "Director Administrator", "Vestiarista", "General Manager, Subscription Business", "", None):
            self.assertEqual(refresh.role_family(title), "")

    def test_families_match_the_page_filter(self):
        js = (Path(refresh.__file__).parent / "personal-radar-policy.mjs").read_text(encoding="utf-8")
        page = set(re.findall(r'"([^"]+)"', js[js.index("FAMILIES"):js.index("];")]))
        used = {fam for _, fam in refresh.ROLE_SPECS}
        self.assertLessEqual(used, page)


class Levels(unittest.TestCase):
    def test_real_titles(self):
        for level, titles in LEVEL_CASES.items():
            for title in titles:
                with self.subTest(title=title):
                    self.assertEqual(refresh.seniority(title), level)


class ExistingJobsAreReclassified(unittest.TestCase):
    def test_refresh_applies_current_rules_to_old_records(self):
        import json
        from unittest import mock
        old = {"jobs": [
            {"id": "a", "brand": "X", "title": "Prácticas Marketing Madrid", "role": "", "level": "unspecified",
             "url": "https://jobs.example.com/a", "first_seen_at": "2026-11-24T00:00:00Z",
             "last_verified_at": "2026-11-24T00:00:00Z"},
            {"id": "b", "brand": "X", "title": "Producer", "role": "Design & Creative", "level": "junior",
             "url": "https://jobs.example.com/b", "first_seen_at": "2026-11-24T00:00:00Z",
             "last_verified_at": "2026-11-24T00:00:00Z"}]}
        cfg = {"boards": [{"family": "ats_lever", "board": "mulberry", "brand": "Mulberry"}]}
        files = {}

        def read_text(path, **kw):
            return json.dumps(cfg if path.name == "boards.json" else old)
        import datetime as dt
        fixed = dt.datetime(2026, 11, 25, 18, 0, tzinfo=dt.timezone.utc)
        with mock.patch.object(refresh, "get_json", return_value=[]), \
             mock.patch.object(refresh, "now", return_value=fixed), \
             mock.patch.object(Path, "read_text", read_text), \
             mock.patch.object(Path, "write_text", lambda self, t, **k: files.__setitem__(self.name, t)), \
             mock.patch.object(Path, "replace", lambda self, target: None):
            refresh.refresh()
        jobs = {j["id"]: j for j in json.loads(files["jobs.json.tmp"])["jobs"]}
        self.assertEqual((jobs["a"]["role"], jobs["a"]["level"]), ("Marketing & Brand", "internship"))
        self.assertEqual((jobs["b"]["role"], jobs["b"]["level"]), ("Design & Creative", "junior"))


if __name__ == "__main__":
    unittest.main()
