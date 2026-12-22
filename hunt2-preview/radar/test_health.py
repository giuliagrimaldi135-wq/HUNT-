"""Second try for sources that time out, and alerts when a big source stops (22/12/2026)."""
import datetime as dt
import json
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

import refresh

NOW = dt.datetime(2026, 12, 22, 12, 0, tzinfo=dt.timezone.utc)
ISO = lambda d: d.strftime("%Y-%m-%dT%H:%M:%SZ")
BOARD = {"family": "ats_lever", "board": "mulberry", "brand": "Mulberry"}
KEY = "ats_lever:mulberry"


def lever_item(n):
    return {"text": f"Merchandising Assistant {n}", "hostedUrl": f"https://jobs.lever.co/mulberry/{n}",
            "createdAt": int((dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=2)).timestamp() * 1000),
            "categories": {"location": "London"}}


def run(get_json, health=None):
    files = {"boards.json": {"boards": [BOARD]}, "jobs.json": {"jobs": []},
             "source-health.json": health or {"sources": {}}}
    written, sleeps = {}, []
    with mock.patch.object(refresh, "get_json", side_effect=get_json), \
         mock.patch.object(refresh.time, "sleep", lambda s: sleeps.append(s)), \
         mock.patch.object(refresh, "HERE", Path("health_test")), \
         mock.patch.object(Path, "read_text", lambda self, **k: json.dumps(files.get(self.name, {}))), \
         mock.patch.object(Path, "write_text", lambda self, t, **k: written.__setitem__(self.name, t)), \
         mock.patch.object(Path, "replace", lambda self, target: None):
        try:
            refresh.refresh()
        except RuntimeError:
            pass  # No source succeeded: the previous snapshot is kept.
    return written, sleeps


class LateRetry(unittest.TestCase):
    def test_timeout_is_retried_once_at_the_end(self):
        calls = []

        def get_json(url):
            calls.append(url)
            if len(calls) == 1:  # The first attempt of the run times out.
                raise urllib.error.URLError(TimeoutError("timed out"))
            return [lever_item(1)]

        with mock.patch.object(refresh, "_fetch_once", side_effect=AssertionError("no direct fetch")):
            written, sleeps = run(lambda url: get_json(url))
        out = json.loads(written["jobs.json.tmp"])
        self.assertEqual(out["sources_failed"], [])
        self.assertEqual(len(out["jobs"]), 1)
        self.assertIn(refresh.LATE_RETRY_SECONDS, sleeps)

    def test_http_errors_are_not_retried(self):
        calls = []

        def get_json(url):
            calls.append(url)
            raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)

        written, sleeps = run(get_json)
        self.assertEqual(len(calls), 1)
        self.assertNotIn(refresh.LATE_RETRY_SECONDS, sleeps)

    def test_network_failure(self):
        self.assertTrue(refresh.network_failure(urllib.error.URLError("timed out")))
        self.assertTrue(refresh.network_failure(TimeoutError()))
        self.assertFalse(refresh.network_failure(urllib.error.HTTPError("u", 403, "x", {}, None)))
        self.assertFalse(refresh.network_failure(ValueError("bad json")))


class Health(unittest.TestCase):
    def test_big_source_down_for_a_day_raises_an_alert(self):
        before = {"sources": {KEY: {"brand": "Mulberry", "last_ok_at": ISO(NOW - dt.timedelta(days=2)),
                                    "failing_since": ISO(NOW - dt.timedelta(hours=30)), "jobs": 25}}}
        health = refresh.update_health(before,
                                       {KEY: {"brand": "Mulberry", "ok": False, "error": "URLError: timed out"}},
                                       [], NOW)
        self.assertEqual([a["kind"] for a in health["alerts"]], ["down"])
        self.assertEqual(health["sources"][KEY]["jobs"], 25)

    def test_short_or_small_failures_do_not_alert(self):
        recent = {"sources": {KEY: {"brand": "Mulberry", "failing_since": ISO(NOW - dt.timedelta(hours=3)), "jobs": 25}}}
        small = {"sources": {KEY: {"brand": "Mulberry", "failing_since": ISO(NOW - dt.timedelta(days=3)), "jobs": 4}}}
        fail = {KEY: {"brand": "Mulberry", "ok": False, "error": "URLError"}}
        self.assertEqual(refresh.update_health(recent, fail, [], NOW)["alerts"], [])
        self.assertEqual(refresh.update_health(small, fail, [], NOW)["alerts"], [])

    def test_first_failure_starts_the_clock(self):
        health = refresh.update_health({"sources": {}}, {KEY: {"brand": "Mulberry", "ok": False, "error": "x"}}, [], NOW)
        self.assertEqual(health["sources"][KEY]["failing_since"], ISO(NOW))
        self.assertEqual(health["alerts"], [])

    def test_big_source_that_lists_nothing_raises_an_alert(self):
        before = {"sources": {KEY: {"brand": "Mulberry", "jobs": 40}}}
        health = refresh.update_health(before, {KEY: {"brand": "Mulberry", "ok": True}}, [], NOW)
        self.assertEqual([a["kind"] for a in health["alerts"]], ["empty"])

    def test_recovery_clears_the_failure(self):
        before = {"sources": {KEY: {"brand": "Mulberry", "failing_since": ISO(NOW - dt.timedelta(days=3)), "jobs": 25}}}
        jobs = [{"source_key": KEY}] * 12
        health = refresh.update_health(before, {KEY: {"brand": "Mulberry", "ok": True}}, jobs, NOW)
        self.assertEqual(health["alerts"], [])
        self.assertIsNone(health["sources"][KEY]["failing_since"])
        self.assertEqual(health["sources"][KEY]["jobs"], 12)
        self.assertEqual(health["sources"][KEY]["last_ok_at"], ISO(NOW))

    def test_saved_in_the_run(self):
        written, _ = run(lambda url: [lever_item(1)])
        health = json.loads(written["source-health.json"])
        self.assertTrue(health["sources"][KEY]["last_ok_at"])
        self.assertEqual(health["alerts"], [])


if __name__ == "__main__":
    unittest.main()
