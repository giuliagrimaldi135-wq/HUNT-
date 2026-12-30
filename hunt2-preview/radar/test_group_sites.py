"""Group career sites: brand from the link, duplicates of the brand's own site dropped (30/12/2026)."""
import json
import unittest
from pathlib import Path

import refresh

RULES = json.loads((Path(refresh.__file__).parent / "boards.json").read_text(encoding="utf-8"))["group_sites"]
LUX = "https://career.luxexperience.com/open-positions/job-detail/"


class GroupSites(unittest.TestCase):
    def test_duplicate_of_the_brand_site_is_dropped(self):
        jobs = [
            {"url": "https://career.mytheresa.com/en/open-positions/job-detail/expert-global-partnerships-special-projects-f-m-d-mytheresa-r-17570", "brand": "Mytheresa"},
            {"url": LUX + "expert-global-partnerships-special-projects-f-m-d-mytheresa-r-17570-1", "brand": "Yoox Net-a-Porter"},
        ]
        out = refresh.apply_group_sites(jobs, RULES)
        self.assertEqual([j["brand"] for j in out], ["Mytheresa"])

    def test_brand_from_the_link_only_when_it_says_so(self):
        jobs = [
            {"url": LUX + "intern-business-web-analytics-f-m-d-mytheresa-r-17634", "brand": "Yoox Net-a-Porter"},
            {"url": LUX + "senior-buyer-net-a-porter-r-17001", "brand": "Yoox Net-a-Porter"},
            {"url": LUX + "data-engineer-r-17002", "brand": "Yoox Net-a-Porter"},
        ]
        out = refresh.apply_group_sites(jobs, RULES)
        self.assertEqual([j["brand"] for j in out], ["Mytheresa", "Net-a-Porter", "Yoox Net-a-Porter"])

    def test_other_sites_untouched(self):
        jobs = [{"url": "https://careers.otb.net/job/x/123", "brand": "OTB"},
                {"url": "https://career.net-a-porter.com/open-positions/job-detail/buyer-net-a-porter-r-17001", "brand": "Net-a-Porter"}]
        self.assertEqual(refresh.apply_group_sites(jobs, RULES), jobs)
        self.assertEqual(refresh.apply_group_sites(jobs, None), jobs)
