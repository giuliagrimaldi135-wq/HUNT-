"""Jobs that disappear from a COMPLETE official listing are removed at once."""
import datetime as dt
import json
import unittest
from pathlib import Path
from unittest import mock

import refresh

NOW = dt.datetime.now(dt.timezone.utc)
ISO = lambda d: d.strftime("%Y-%m-%dT%H:%M:%SZ")
BOARD = {"family": "ats_lever", "board": "mulberry", "brand": "Mulberry"}


def lever_item(n):
    return {"text": f"Merchandising Assistant {n}", "hostedUrl": f"https://jobs.lever.co/mulberry/{n}",
            "createdAt": int((NOW - dt.timedelta(days=2)).timestamp() * 1000),
            "categories": {"location": "London"}}


def old_job(url, key):
    return {"id": url[-6:], "brand": "Mulberry", "title": "Old title", "role": "", "level": "unspecified",
            "city": "London", "country": "", "published_at": ISO(NOW - dt.timedelta(days=3)),
            "first_seen_at": ISO(NOW - dt.timedelta(days=3)), "last_verified_at": ISO(NOW - dt.timedelta(days=1)),
            "url": url, "ats": key.split(":")[0], "origin": "official_ats", "source_key": key}


def run(pages, old_jobs):
    cfg = {"boards": [BOARD]}
    written = {}
    with mock.patch.object(refresh, "get_json", side_effect=pages), \
         mock.patch.object(refresh, "HERE", Path("closed_test")), \
         mock.patch.object(Path, "read_text", lambda self, **k: json.dumps(
             cfg if self.name == "boards.json" else {"jobs": old_jobs})), \
         mock.patch.object(Path, "write_text", lambda self, t, **k: written.__setitem__("out", t)), \
         mock.patch.object(Path, "replace", lambda self, target: None):
        refresh.refresh()
    return {j["url"] for j in json.loads(written["out"])["jobs"]}


class ClosedListings(unittest.TestCase):
    def test_closed_job_is_removed_and_others_are_kept(self):
        old = [old_job("https://jobs.lever.co/mulberry/1", "ats_lever:mulberry"),
               old_job("https://jobs.lever.co/mulberry/CLOSED", "ats_lever:mulberry"),
               old_job("https://boards.greenhouse.io/other/9", "ats_greenhouse:other"),
               {**old_job("https://jobs.lever.co/mulberry/LEGACY", "x"), "source_key": None}]
        urls = run([[lever_item(1)]], old)
        self.assertIn("https://jobs.lever.co/mulberry/1", urls)
        self.assertNotIn("https://jobs.lever.co/mulberry/CLOSED", urls)
        self.assertIn("https://boards.greenhouse.io/other/9", urls)       # other source untouched
        self.assertIn("https://jobs.lever.co/mulberry/LEGACY", urls)      # no key: ages out as before

    def test_listing_that_may_be_cut_short_removes_nothing(self):
        full = [lever_item(i) for i in range(100)]
        old = [old_job("https://jobs.lever.co/mulberry/CLOSED", "ats_lever:mulberry")]
        urls = run(lambda url: full, old)  # every page full: listing never known to be complete
        self.assertIn("https://jobs.lever.co/mulberry/CLOSED", urls)

    def test_job_whose_real_date_turns_out_too_old_is_removed(self):
        board = {"family": refresh.CURATED_FAMILY, "brand": "Hermès", "job_url_regex": "^https://talents"}
        url = "https://talents.hermes.com/en/sites/CX/job/23088"
        known = {**old_job(url, "curated_official_pages:Hermès"), "published_at": None, "brand": "Hermès"}
        entry = {"title": "Department Manager - Boutique Roma", "city": "Roma", "url": url,
                 "published_at": ISO(NOW - dt.timedelta(days=130)), "country": "IT", "brand": "Hermès"}
        written = {}
        with mock.patch.object(refresh, "scan_curated_board", return_value=([entry], {url})), \
             mock.patch.object(refresh, "HERE", Path("closed_test")), \
             mock.patch.object(Path, "read_text", lambda self, **k: json.dumps(
                 {"boards": [board]} if self.name == "boards.json" else {"jobs": [known]})), \
             mock.patch.object(Path, "write_text", lambda self, t, **k: written.__setitem__("out", t)), \
             mock.patch.object(Path, "replace", lambda self, target: None):
            refresh.refresh()
        self.assertEqual(json.loads(written["out"])["jobs"], [])

    def test_new_jobs_carry_their_source(self):
        self.assertEqual(refresh.source_key(BOARD), "ats_lever:mulberry")
        job = refresh.public_job({"title": "Merchandising Intern", "city": "London", "url": "https://jobs.lever.co/mulberry/7",
                                  "published_at": ISO(NOW)}, BOARD, None, NOW)
        self.assertEqual(job["source_key"], "ats_lever:mulberry")


class NetworkRetry(unittest.TestCase):
    def test_one_retry_on_network_blip_never_on_http_answers(self):
        import urllib.error
        calls = []
        def flaky(url, accept, max_bytes=None):
            calls.append(url)
            if len(calls) == 1:
                raise urllib.error.URLError("temporary failure in name resolution")
            return b"ok"
        with mock.patch.object(refresh, "_fetch_once", side_effect=flaky), \
             mock.patch.object(refresh, "RETRY_DELAY_SECONDS", 0):
            self.assertEqual(refresh.fetch("https://x.example/a", "*/*"), b"ok")
        self.assertEqual(len(calls), 2)
        calls.clear()
        def missing(url, accept, max_bytes=None):
            calls.append(url)
            raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)
        with mock.patch.object(refresh, "_fetch_once", side_effect=missing), \
             mock.patch.object(refresh, "RETRY_DELAY_SECONDS", 0):
            with self.assertRaises(urllib.error.HTTPError):
                refresh.fetch("https://x.example/b", "*/*")
        self.assertEqual(len(calls), 1)


if __name__ == "__main__":
    unittest.main()


class MovedSitemap(unittest.TestCase):
    BOARD = {"family": "sitemap_jsonld", "brand": "Prada Group",
             "sitemap_urls": ["https://jobs.pradagroup.com/sitemap.xml"], "link_hosts": ["jobs.pradagroup.com"],
             "job_url_regex": r"^https://jobs\.pradagroup\.com/job/[^/]+/\d+/?$"}

    def sitemap(self, locs):
        body = "".join(f"<url><loc>{l}</loc></url>" for l in locs)
        return f'<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'.encode()

    def test_sitemap_that_moved_to_another_host_is_an_error_not_silence(self):
        moved = self.sitemap(["https://jobs.1913group.com/job/Novara-Intern/1452618933/"])
        with mock.patch.object(refresh, "fetch", return_value=moved):
            with self.assertRaises(RuntimeError):
                refresh.sitemap_job_urls(self.BOARD)

    def test_normal_sitemap_still_lists_jobs(self):
        ok = self.sitemap(["https://jobs.pradagroup.com/job/Novara-Intern/1452618933/"])
        with mock.patch.object(refresh, "fetch", return_value=ok):
            self.assertEqual(len(refresh.sitemap_job_urls(self.BOARD)), 1)


class WorkflowLimit(unittest.TestCase):
    def test_workflow_validation_accepts_every_job_the_radar_may_publish(self):
        import re
        wf = (Path(__file__).resolve().parents[2] / ".github/workflows/hunt-public-radar.yml").read_text()
        limit = int(re.search(r"len\(p\['jobs'\]\) <= (\d+)", wf).group(1))
        self.assertGreaterEqual(limit, refresh.MAX_JOBS)


class CutConnection(unittest.TestCase):
    def test_answer_cut_short_is_a_network_error_not_a_crash(self):
        import http.client
        import urllib.error

        class Resp:
            status = 200
            headers = {}
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self, n): raise http.client.IncompleteRead(b"")

        with mock.patch.object(refresh.urllib.request, "urlopen", return_value=Resp()):
            with self.assertRaises(urllib.error.URLError):
                refresh._fetch_once("https://example.org/job/1", "text/html")
