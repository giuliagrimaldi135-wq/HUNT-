import json
import unittest
import urllib.error
from unittest import mock

import refresh

BOARD = {"family": refresh.CURATED_FAMILY, "brand": "Hermès",
         "job_url_regex": r"^https://talents\.hermes\.com/(?:en|it|fr)/sites/CX/job/\d+/?$",
         "generic_titles": ["Join Careers", "Page not found"], "title_suffixes": [" - Generation H"]}
PAGE = '<html><head><meta property="og:title" content="{}"/></head></html>'


def item(num, **extra):
    return {"brand": "Hermès", "url": f"https://talents.hermes.com/en/sites/CX/job/{num}",
            "city": "Milano", "country": "IT", "published_at": None, **extra}


class CuratedPages(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(refresh, "PAGE_DELAY_SECONDS", 0)
        patcher.start()
        self.addCleanup(patcher.stop)

    def scan(self, items, pages):
        def fake(url, accept, max_bytes=None):
            answer = pages[url]
            if isinstance(answer, Exception):
                raise answer
            return answer.encode()
        with mock.patch.object(refresh, "fetch", side_effect=fake):
            return refresh.scan_curated_board(BOARD, items)

    def test_live_page_gives_title_from_official_page(self):
        entries, keep = self.scan([item(13997)], {item(13997)["url"]: PAGE.format("Welcomist Internship - Boutique Milano")})
        self.assertEqual(entries[0]["title"], "Welcomist Internship - Boutique Milano")
        self.assertEqual(entries[0]["city"], "Milano")
        self.assertIsNone(entries[0]["published_at"])  # Never guessed.
        self.assertIn(item(13997)["url"], keep)

    def test_html_entities_and_suffix_cleaned(self):
        entries, _ = self.scan([item(1)], {item(1)["url"]: PAGE.format("Client Intern - Fragrance &amp; Beauty - Generation H")})
        self.assertEqual(entries[0]["title"], "Client Intern - Fragrance & Beauty")

    def test_closed_page_is_dropped(self):
        url = item(2)["url"]
        entries, keep = self.scan([item(2)], {url: "<title>Page not found</title>"})
        self.assertEqual(entries, [])
        self.assertNotIn(url, keep)
        entries, keep = self.scan([item(2)], {url: PAGE.format("Join Careers")})
        self.assertEqual((entries, keep), ([], set()))

    def test_404_dropped_but_network_trouble_kept(self):
        a, b = item(3)["url"], item(4)["url"]
        entries, keep = self.scan([item(3), item(4)], {
            a: urllib.error.HTTPError(a, 404, "nf", {}, None),
            b: urllib.error.URLError("reset")})
        self.assertEqual(entries, [])
        self.assertEqual(keep, {b})

    def test_only_brand_pages_never_aggregators(self):
        other = {"brand": "Hermès", "url": "https://freehire.me/jobs/welcomist"}
        wrong_brand = item(5, brand="Chanel")
        entries, keep = self.scan([other, wrong_brand], {})
        self.assertEqual((entries, keep), ([], set()))

    def test_published_date_kept_only_when_written(self):
        entries, _ = self.scan([item(6, published_at="2026-12-01")], {item(6)["url"]: PAGE.format("Retail Merchandiser")})
        self.assertTrue(entries[0]["published_at"].startswith("2026-12-01"))

    def test_curated_file_is_valid(self):
        data = json.loads((refresh.HERE / refresh.CURATED_FILE).read_text(encoding="utf-8"))
        boards = {b["brand"]: b for b in json.loads((refresh.HERE / "boards.json").read_text())["boards"]
                  if b["family"] == refresh.CURATED_FAMILY}
        import re
        for job in data["jobs"]:
            self.assertIn(job["brand"], boards)
            self.assertRegex(job["url"], re.compile(boards[job["brand"]]["job_url_regex"]))
            self.assertIn("found_at", job)


if __name__ == "__main__":
    unittest.main()
