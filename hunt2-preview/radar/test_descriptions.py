"""Vacancy text from official pages for boards with publish_descriptions (21/12/2026)."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import refresh

DUTIES = ("<p>You will welcome clients, advise them on the collection, manage stock and visual standards, "
          "support the store manager in daily operations, reach sales targets, keep client records up to date, "
          "coordinate deliveries with the warehouse team, train new colleagues on product knowledge, handle "
          "exchanges and alterations, and report weekly results.</p><ul><li>Two years of luxury retail experience</li>"
          "<li>Fluent Italian &amp; English</li></ul>")
MICRODATA = ('<div itemscope itemtype="http://schema.org/JobPosting"><span itemprop="title">Client Advisor</span>'
             '<meta itemprop="datePosted" content="Mon Dec 15 00:00:00 UTC 2026">'
             '<span itemprop="description" class="x"><div><p>About us.</p></div>' + DUTIES + '</span>'
             '<span itemprop="hiringOrganization">Marni</span></div>')


class PageDescription(unittest.TestCase):
    def test_microdata_element_with_nested_tags(self):
        text = refresh.page_description(MICRODATA, refresh.job_posting_from_html(MICRODATA))
        self.assertIn("luxury retail experience", text)
        self.assertIn("Fluent Italian & English", text)
        self.assertNotIn("<", text)
        self.assertNotIn("Marni", text, "text stops at the end of the description element")

    def test_jsonld_description_first(self):
        posting = {"description": DUTIES}
        self.assertIn("welcome clients", refresh.page_description("<html></html>", posting))

    def test_short_or_missing_text_is_not_kept(self):
        self.assertIsNone(refresh.page_description('<span itemprop="description">Apply now</span>'))
        self.assertIsNone(refresh.page_description("<html><body>No posting</body></html>"))

    def test_bytes_page(self):
        self.assertIn("welcome clients", refresh.page_description(MICRODATA.encode()))


class DescriptionsFile(unittest.TestCase):
    def test_keeps_only_listed_jobs_and_new_text_wins(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(refresh, "HERE", Path(tmp)):
            Path(tmp, refresh.DESCRIPTIONS_FILE).write_text(json.dumps({"https://a/1": "old", "https://a/2": "gone"}))
            n = refresh.save_descriptions(refresh.load_descriptions(), {"https://a/1": "new", "https://a/3": "fresh"},
                                          {"https://a/1", "https://a/3"})
            data = json.loads(Path(tmp, refresh.DESCRIPTIONS_FILE).read_text())
        self.assertEqual(n, 2)
        self.assertEqual(data, {"https://a/1": "new", "https://a/3": "fresh"})

    def test_unchanged_file_is_not_rewritten(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(refresh, "HERE", Path(tmp)):
            f = Path(tmp, refresh.DESCRIPTIONS_FILE)
            f.write_text(json.dumps({"https://a/1": "same"}))
            before = f.stat().st_mtime_ns
            refresh.save_descriptions(refresh.load_descriptions(), {}, {"https://a/1"})
            self.assertEqual(f.stat().st_mtime_ns, before)

    def test_only_flagged_boards_collect(self):
        boards = json.loads((Path(refresh.__file__).parent / "boards.json").read_text(encoding="utf-8"))
        flagged = [b["brand"] for b in (boards["boards"] if isinstance(boards, dict) else boards) if b.get("publish_descriptions")]
        self.assertEqual(sorted(flagged), ["OTB", "Richemont"])


if __name__ == "__main__":
    unittest.main()


class PriorityPlaces(unittest.TestCase):
    """Official text for jobs in the users' places, on every board (29/12/2026)."""

    def setUp(self):
        self.places = refresh.DESCRIPTION_PLACES
        refresh.DESCRIPTION_PLACES = ("milano", "milan", "roma", "rome", "lugano", "new york", "paris")
        refresh.COLLECTED_DESCRIPTIONS.clear()

    def tearDown(self):
        refresh.DESCRIPTION_PLACES = self.places
        refresh.COLLECTED_DESCRIPTIONS.clear()

    def test_places_match_whole_names_only(self):
        board = {"family": "ats_lever", "brand": "X"}
        self.assertTrue(refresh.wants_description(board, {"city": "Milano, Lombardia"}))
        self.assertTrue(refresh.wants_description(board, {"city": "New York, NY"}))
        self.assertTrue(refresh.wants_description(board, {"city": "Roma"}))
        self.assertFalse(refresh.wants_description(board, {"city": "Bucharest, Romania"}))
        self.assertFalse(refresh.wants_description(board, {"city": "Romano di Lombardia"}))
        self.assertFalse(refresh.wants_description(board, {"city": ""}))
        self.assertTrue(refresh.wants_description({"publish_descriptions": True}, {"city": "Tokyo"}))

    def test_configured_places_are_names_only(self):
        cfg = json.loads((Path(refresh.__file__).parent / "boards.json").read_text(encoding="utf-8"))
        places = cfg["description_priority_places"]
        self.assertTrue(places and all(isinstance(p, str) and p == p.lower() and "@" not in p for p in places))

    def test_text_from_each_public_ats_list(self):
        long = DUTIES
        cases = {
            "ats_greenhouse": {"content": "&lt;p&gt;" + long.replace("<", "&lt;").replace(">", "&gt;") + "&lt;/p&gt;"},
            "ats_lever": {"descriptionPlain": "About the role.", "lists": [{"text": "What you will do", "content": long}],
                          "additionalPlain": "Equal opportunity employer."},
            "ats_workable": {"description": long, "requirements": "<p>Italian</p>"},
            "ats_ashby": {"descriptionHtml": long},
        }
        for family, item in cases.items():
            text = refresh.ats_item_description(family, item)
            self.assertIn("welcome clients", text, family)
            self.assertNotIn("<", text, family)
        self.assertIn("What you will do", refresh.ats_item_description("ats_lever", cases["ats_lever"]))
        self.assertIsNone(refresh.ats_item_description("ats_lever", {"descriptionPlain": "Apply now"}))
        self.assertIsNone(refresh.ats_item_description("ats_smartrecruiters", {"name": "x"}))

    def test_lever_list_collects_only_priority_places(self):
        board = {"family": "ats_lever", "brand": "Mulberry", "board": "mulberry"}
        payload = [
            {"text": "Retail Merchandiser", "hostedUrl": "https://jobs.lever.co/mulberry/1",
             "categories": {"location": "Milano"}, "descriptionPlain": DUTIES},
            {"text": "Retail Merchandiser", "hostedUrl": "https://jobs.lever.co/mulberry/2",
             "categories": {"location": "Manchester"}, "descriptionPlain": DUTIES},
        ]
        rows = refresh.parse_jobs(board, payload)
        self.assertEqual(len(rows), 2)
        self.assertEqual(list(refresh.COLLECTED_DESCRIPTIONS), ["https://jobs.lever.co/mulberry/1"])

    def test_sitemap_pages_in_priority_places(self):
        self.assertTrue(refresh.wants_description({"family": "sitemap_jsonld"}, {"city": "Lugano"}))
        self.assertFalse(refresh.wants_description({"family": "sitemap_jsonld"}, {"city": "Shanghai"}))
