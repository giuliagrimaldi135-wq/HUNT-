"""Workday locations and the VF Corporation board (22/12/2026)."""
import json
import re
import unittest
from pathlib import Path

import refresh


def vf():
    cfg = json.loads((Path(refresh.__file__).parent / "boards.json").read_text(encoding="utf-8"))
    return next(b for b in cfg["boards"] if b.get("brand") == "VF Corporation")


class WorkdayLocality(unittest.TestCase):
    def test_emea_path_keeps_the_city(self):
        self.assertEqual(refresh.workday_locality("EMEA &gt; CHE &gt; Stabio &gt; Stabio - VF Campus VF1"), "Stabio")
        self.assertEqual(refresh.workday_locality("EMEA > GBR > Tewkesbury > Tewkesbury S794 - TNF"), "Tewkesbury")

    def test_us_path_uses_site_and_state(self):
        self.assertEqual(refresh.workday_locality("USCA > USA > New Jersey > Paramus 259 - TBL"), "Paramus, New Jersey")

    def test_ordinary_places_are_unchanged(self):
        for value in ("Milano", "Paris, Île-de-France", "", "Italy > Milano"):
            self.assertEqual(refresh.workday_locality(value), value)

    def test_posting_entry_city(self):
        board = {"family": "sitemap_jsonld", "brand": "VF Corporation",
                 "brands_from_hiring_org": ["The North Face", "Vans"],
                 "group_names": ["VF International S.a.g.l."]}
        posting = {"@type": "JobPosting", "title": "Merchandising Manager Footwear (Vans EMEA)",
                   "datePosted": "2026-12-15",
                   "hiringOrganization": {"name": "VF International S.a.g.l."},
                   "jobLocation": {"address": {"addressCountry": "Switzerland",
                                               "addressLocality": "EMEA &gt; CHE &gt; Stabio &gt; Stabio - VF Campus VF1"}}}
        url = ("https://vfc.wd5.myworkdayjobs.com/vans_careers/job/EMEA--CHE--Stabio--Stabio---VF-Campus-VF1/"
               "Merchandising-Manager-Footwear--Wholesale---Strategic-Accounts--Vans-EMEA-_R-20261210-0008")
        entry = refresh.posting_entry(board, url, posting)
        self.assertTrue(entry)
        self.assertTrue(entry["city"].startswith("Stabio"), entry["city"])
        self.assertEqual(entry["brand"], "Vans")


class VfBoard(unittest.TestCase):
    def test_only_emea_job_pages(self):
        pattern = re.compile(vf()["job_url_regex"])
        self.assertTrue(pattern.search("https://vfc.wd5.myworkdayjobs.com/vfc_careers/job/EMEA--CHE--Stabio--Stabio---VF-Campus-VF1/Manager--Financial-Closing---Gross-to-Net_R-20261021-0017"))
        self.assertFalse(pattern.search("https://vfc.wd5.myworkdayjobs.com/timberland_careers/job/USCA--USA--New-Jersey--Paramus-259---TBL/Timberland--Supervisor---Garden-State_R-20261221-0022"))
        self.assertFalse(pattern.search("https://vfc.wd5.myworkdayjobs.com/supreme_careers/job/EMEA--GBR--London/x_R-20261221-0001"))

    def test_curated_stabio_jobs_are_kept(self):
        import datetime as dt
        board = vf()
        self.assertEqual(board["family"], "curated_web_search")
        entries, keep, _ = refresh.search_listing_entries(
            board, current=dt.datetime(2026, 12, 23, tzinfo=dt.timezone.utc))
        stabio = [e for e in entries if e["city"] == "Stabio"]
        self.assertGreaterEqual(len(stabio), 4)
        self.assertTrue(all(e["brand"] in ("Vans", "The North Face") for e in stabio))


if __name__ == "__main__":
    unittest.main()


class MessikaBoardTest(unittest.TestCase):
    """Messika moved to the web-search method after the Cloudflare challenge (25/12/2026)."""

    def test_messika_is_web_search_and_keeps_its_curated_job(self):
        cfg = json.loads((Path(refresh.__file__).parent / "boards.json").read_text(encoding="utf-8"))
        board = next(b for b in cfg["boards"] if b.get("brand") == "Messika")
        self.assertEqual(board["family"], "curated_web_search")
        entries, keep, _ = refresh.search_listing_entries(board, current=refresh.dt.datetime(2026, 12, 26, tzinfo=refresh.dt.timezone.utc))
        self.assertTrue(any("JR100040" in e["url"] for e in entries))
        self.assertTrue(re.compile(board["job_url_regex"]).search(
            "https://messika.wd116.myworkdayjobs.com/Careers/job/Paris/X_JR1"))
        self.assertFalse(re.compile(board["job_url_regex"]).search(
            "https://messika.wd116.myworkdayjobs.com/Careers/siteMap.xml"))


class ManoloBlahnikBoardTest(unittest.TestCase):
    """Cloudflare challenge on 30/12/2026: web-search method, never bypassed."""

    def test_manolo_blahnik_is_web_search(self):
        cfg = json.loads((Path(refresh.__file__).parent / "boards.json").read_text(encoding="utf-8"))
        board = next(b for b in cfg["boards"] if b.get("brand") == "Manolo Blahnik")
        self.assertEqual(board["family"], "curated_web_search")
        self.assertNotIn("sitemap_urls", board)
        pattern = re.compile(board["job_url_regex"])
        self.assertTrue(pattern.search("https://careers.manoloblahnik.com/job/London-Sales-Associate/123/"))
        self.assertFalse(pattern.search("https://careers.manoloblahnik.com/sitemap.xml"))
