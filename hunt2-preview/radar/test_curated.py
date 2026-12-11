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
        search = {b["brand"]: b for b in json.loads((refresh.HERE / "boards.json").read_text())["boards"]
                  if b["family"] == refresh.SEARCH_FAMILY}
        for job in data["jobs"]:
            self.assertIn("found_at", job)
            if job.get("source"):
                self.assertIn(job["source"], search)
                self.assertRegex(job["url"], re.compile(search[job["source"]]["job_url_regex"]))
                self.assertTrue(refresh.parse_date(job.get("last_seen")))
                continue
            self.assertIn(job["brand"], boards)
            self.assertRegex(job["url"], re.compile(boards[job["brand"]]["job_url_regex"]))


if __name__ == "__main__":
    unittest.main()


class SearchListing(unittest.TestCase):
    BOARD = {"family": refresh.SEARCH_FAMILY, "brand": "LVMH (lvmh.com)",
             "job_url_regex": r"^https://www\.lvmh\.com/(?:[a-z]{2}/)?(?:join-us/our-job-offers|opportunita-di-lavoro/le-nostre-posizioni|nous-rejoindre/nos-offres)/[A-Z0-9]+/?$"}
    NOW = refresh.dt.datetime(2026, 12, 11, 12, tzinfo=refresh.UTC)

    def item(self, code, seen, **extra):
        return {"source": "LVMH (lvmh.com)", "brand": "Fendi", "title": "Internship within Merchandising",
                "url": f"https://www.lvmh.com/en/join-us/our-job-offers/{code}", "city": "Roma", "country": "IT",
                "published_at": None, "last_seen": seen, **extra}

    def test_kept_only_while_the_search_still_finds_it(self):
        with mock.patch.object(refresh, "fetch", side_effect=AssertionError("pages are never fetched")):
            entries, keep, seen = refresh.search_listing_entries(
                self.BOARD, [self.item("FEND1", "2026-12-10"), self.item("FEND2", "2026-12-01")], self.NOW)
        self.assertEqual([e["url"][-5:] for e in entries], ["FEND1"])
        self.assertEqual(entries[0]["brand"], "Fendi")
        self.assertIsNone(entries[0]["published_at"])
        self.assertEqual(set(seen), keep)

    def test_only_lvmh_pages_and_this_source(self):
        foreign = {**self.item("X1", "2026-12-10"), "url": "https://it.indeed.com/viewjob?jk=1"}
        hermes = {**self.item("X2", "2026-12-10"), "source": None}
        entries, keep, _ = refresh.search_listing_entries(self.BOARD, [foreign, hermes], self.NOW)
        self.assertEqual((entries, keep), ([], set()))

    def test_verified_date_is_the_day_the_search_saw_it(self):
        entries, keep, seen = refresh.search_listing_entries(self.BOARD, [self.item("FEND1", "2026-12-10")], self.NOW)
        job = refresh.public_job(entries[0], self.BOARD, None, self.NOW)
        self.assertEqual(job["origin"], "web_search_unverified")
        self.assertTrue(seen[entries[0]["url"]].startswith("2026-12-10"))
