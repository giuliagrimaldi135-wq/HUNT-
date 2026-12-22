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
        posting = {"@type": "JobPosting", "title": "Merchandising Manager Footwear (Vans EMEA)",
                   "datePosted": "2026-12-15",
                   "hiringOrganization": {"name": "VF International S.a.g.l."},
                   "jobLocation": {"address": {"addressCountry": "Switzerland",
                                               "addressLocality": "EMEA &gt; CHE &gt; Stabio &gt; Stabio - VF Campus VF1"}}}
        url = ("https://vfc.wd5.myworkdayjobs.com/vans_careers/job/EMEA--CHE--Stabio--Stabio---VF-Campus-VF1/"
               "Merchandising-Manager-Footwear--Wholesale---Strategic-Accounts--Vans-EMEA-_R-20261210-0008")
        entry = refresh.posting_entry(vf(), url, posting)
        self.assertTrue(entry)
        self.assertTrue(entry["city"].startswith("Stabio"), entry["city"])
        self.assertEqual(entry["brand"], "Vans")


class VfBoard(unittest.TestCase):
    def test_only_emea_job_pages(self):
        pattern = re.compile(vf()["job_url_regex"])
        self.assertTrue(pattern.search("https://vfc.wd5.myworkdayjobs.com/vfc_careers/job/EMEA--CHE--Stabio--Stabio---VF-Campus-VF1/Manager--Financial-Closing---Gross-to-Net_R-20261021-0017"))
        self.assertFalse(pattern.search("https://vfc.wd5.myworkdayjobs.com/timberland_careers/job/USCA--USA--New-Jersey--Paramus-259---TBL/Timberland--Supervisor---Garden-State_R-20261221-0022"))
        self.assertFalse(pattern.search("https://vfc.wd5.myworkdayjobs.com/supreme_careers/job/EMEA--GBR--London/x_R-20261221-0001"))

    def test_group_and_brand_copies_share_one_key(self):
        dedupe = re.compile(vf()["dedupe_regex"])
        a = "https://vfc.wd5.myworkdayjobs.com/vfc_careers/job/EMEA--CHE--Stabio--Stabio---VF-Campus-VF1/X_R-20261210-0008-1"
        b = "https://vfc.wd5.myworkdayjobs.com/vans_careers/job/EMEA--CHE--Stabio--Stabio---VF-Campus-VF1/X_R-20261210-0008"
        self.assertEqual(dedupe.search(a).group(1), dedupe.search(b).group(1))

    def test_sitemaps_are_declared_https_on_the_host(self):
        board = vf()
        for url in board["sitemap_urls"]:
            self.assertTrue(url.startswith("https://vfc.wd5.myworkdayjobs.com/") and url.endswith("/siteMap.xml"))


if __name__ == "__main__":
    unittest.main()
