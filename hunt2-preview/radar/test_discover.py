"""Tests for discover.py: boards come only from links on the brand's own site."""
import json
import tempfile
import unittest
from pathlib import Path

import discover


class BoardLinks(unittest.TestCase):
    def test_platform_links(self):
        self.assertEqual(discover.board_from_link("https://jobs.lever.co/mulberry/abc"), {"family": "ats_lever", "board": "mulberry"})
        self.assertEqual(discover.board_from_link("https://job-boards.greenhouse.io/khaite"), {"family": "ats_greenhouse", "board": "khaite"})
        self.assertEqual(discover.board_from_link("https://careers.smartrecruiters.com/MaxMaraFashionGroup"), {"family": "ats_smartrecruiters", "board": "MaxMaraFashionGroup"})
        self.assertEqual(discover.board_from_link("https://apply.workable.com/giorgio-armani/j/123"), {"family": "ats_workable", "board": "giorgio-armani"})
        tt = discover.board_from_link("https://toteme.teamtailor.com/jobs")
        self.assertEqual(tt["feed_url"], "https://toteme.teamtailor.com/jobs.rss")
        self.assertIsNone(discover.board_from_link("https://www.linkedin.com/company/x/jobs"))
        self.assertIsNone(discover.board_from_link("https://boards.greenhouse.io/embed/job_board"))

    def test_same_site(self):
        self.assertTrue(discover.same_site("https://careers.example.com/x", "https://www.example.com"))
        self.assertFalse(discover.same_site("https://other.com/careers", "https://www.example.com"))


class Discover(unittest.TestCase):
    def test_adds_only_linked_boards_with_jobs_and_remembers_checks(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            discover.SEEDS, discover.BOARDS, discover.STATE = d / "s.json", d / "b.json", d / "st.json"
            discover.SEEDS.write_text(json.dumps({"brands": [{"brand": "Alpha", "website": "https://alpha.com"}, {"brand": "Beta", "website": "https://beta.com"}, {"brand": "Known", "website": "https://known.com"}]}))
            discover.BOARDS.write_text(json.dumps({"boards": [{"family": "ats_lever", "board": "known", "brand": "Known"}]}))
            found = {"Alpha": [{"family": "ats_greenhouse", "board": "alpha", "brand": "Alpha", "found_on": "https://alpha.com/careers"}],
                     "Beta": [{"family": "ats_lever", "board": "beta", "brand": "Beta", "found_on": "https://beta.com/"}]}
            def find(s, r):
                if s["brand"] == "Alpha":
                    r.pages_read += 1
                return found.get(s["brand"], [])
            discover.SEEDS.write_text(json.dumps({"brands": json.loads(discover.SEEDS.read_text())["brands"] + [{"brand": "Closed", "website": "https://closed.com"}]}))
            added = discover.discover(find=find, count=lambda b: 5 if b["board"] == "alpha" else 0)
            self.assertEqual([a["brand"] for a in added], ["Alpha"])
            self.assertIn("sito ufficiale https://alpha.com/careers", added[0]["note"])
            state = json.loads(discover.STATE.read_text())
            self.assertEqual(state["Beta"]["result"], "board_without_jobs")
            self.assertNotIn("Known", state)
            # A site that answered nothing is recorded as unreadable, not as "no link".
            self.assertEqual(state["Closed"]["result"], "site_unreadable")
            # Checked brands are not re-read for 3 weeks.
            again = discover.discover(find=lambda s, r: self.fail("re-read too early"), count=lambda b: 0)
            self.assertEqual(again, [])


if __name__ == "__main__":
    unittest.main()
