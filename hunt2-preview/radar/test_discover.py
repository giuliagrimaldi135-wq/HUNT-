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

    def test_malformed_links_are_skipped(self):
        links = discover.links_in('<a href="https://ok.example.com/careers">x</a> https://[bad]+/x', "https://www.example.com/")
        self.assertIn("https://ok.example.com/careers", links)
        self.assertFalse(any("[bad]" in l for l in links))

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
            added = discover.discover(find=find, count=lambda b: 5 if b["board"] == "alpha" else 0, sites=lambda s, r, l: [])
            self.assertEqual([a["brand"] for a in added], ["Alpha"])
            self.assertIn("sito ufficiale https://alpha.com/careers", added[0]["note"])
            state = json.loads(discover.STATE.read_text())
            self.assertEqual(state["Beta"]["result"], "board_without_jobs")
            self.assertNotIn("Known", state)
            # A site that answered nothing is recorded as unreadable, not as "no link".
            self.assertEqual(state["Closed"]["result"], "site_unreadable")
            # Checked brands are not re-read for 3 weeks.
            again = discover.discover(find=lambda s, r: self.fail("re-read too early"), count=lambda b: 0, sites=lambda s, r, l: [])
            self.assertEqual(again, [])


class FakeRobots:
    def __init__(self, sitemaps=None, blocked=()):
        self.maps, self.blocked = sitemaps or {}, blocked

    def allowed(self, url):
        return not any(url.startswith(b) for b in self.blocked)

    def sitemaps(self, origin):
        return self.maps.get(origin, [])


JOB_PAGE = '<html><script type="application/ld+json">{"@type":"JobPosting","title":"Buyer Intern","datePosted":"2026-12-10"}</script></html>'


class CareerSites(unittest.TestCase):
    def test_origins_from_links_and_own_career_subdomains(self):
        seed = {"brand": "Alpha", "website": "https://www.alpha.com"}
        links = ["https://career5.successfactors.eu/career?company=alpha", "https://www.instagram.com/alpha",
                 "https://careers.alpha.com/it", "https://www.alpha.com/it/lavora-con-noi", "http://jobs.old.com"]
        origins = list(discover.career_origins(seed, links))
        self.assertEqual(origins[:2], ["https://career5.successfactors.eu", "https://careers.alpha.com"])
        self.assertIn("https://jobs.alpha.com", origins)
        self.assertNotIn("https://www.instagram.com", origins)
        self.assertNotIn("https://www.alpha.com", origins)

    def test_site_kept_only_when_its_sitemap_pages_declare_job_postings(self):
        seed = {"brand": "Alpha", "website": "https://www.alpha.com"}
        sitemap = ('<urlset><url><loc>https://jobs.alpha.com/about</loc></url>'
                   '<url><loc>https://jobs.alpha.com/job/Milano-Buyer/1234</loc></url>'
                   '<url><loc>https://jobs.alpha.com/job/Paris-PR/5678</loc></url>'
                   '<url><loc>https://other.com/job/1</loc></url></urlset>')
        pages = {"https://jobs.alpha.com/sitemap.xml": sitemap, "https://jobs.alpha.com/job/Milano-Buyer/1234": JOB_PAGE}
        read = lambda url, robots, accept="": pages.get(url, "")
        robots = FakeRobots({"https://jobs.alpha.com": ["https://jobs.alpha.com/sitemap.xml"]})
        board = discover.probe_career_site(seed, "https://jobs.alpha.com", robots, read)
        self.assertEqual(board["family"], "sitemap_jsonld")
        self.assertEqual(board["sitemap_urls"], ["https://jobs.alpha.com/sitemap.xml"])
        self.assertEqual(board["link_hosts"], ["jobs.alpha.com"])
        self.assertRegex("https://jobs.alpha.com/job/Paris-PR/5678", board["job_url_regex"])
        self.assertNotRegex("https://jobs.alpha.com/about", board["job_url_regex"])
        self.assertEqual(board["_listed"], 2)
        # Pages without a JobPosting, or a site closed by robots.txt, give nothing.
        self.assertIsNone(discover.probe_career_site(seed, "https://jobs.alpha.com", robots, lambda u, r, a="": sitemap if u.endswith(".xml") else "<html></html>"))
        self.assertIsNone(discover.probe_career_site(seed, "https://jobs.alpha.com", FakeRobots(blocked=["https://jobs.alpha.com"]), read))

    def test_group_brands_and_new_career_sites_in_discover(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            discover.SEEDS, discover.BOARDS, discover.STATE = d / "s.json", d / "b.json", d / "st.json"
            discover.SEEDS.write_text(json.dumps({"brands": [{"brand": "Diesel", "website": "https://www.diesel.com"},
                                                             {"brand": "Gamma", "website": "https://www.gamma.com"},
                                                             {"brand": "Delta", "website": "https://www.delta.com"}]}))
            discover.BOARDS.write_text(json.dumps({"boards": [{"family": "sitemap_jsonld", "brand": "OTB", "link_hosts": ["careers.otb.net"], "brands_from_hiring_org": ["Diesel"]}]}))
            site = lambda s, r, l: ([{"family": "sitemap_jsonld", "brand": "Gamma", "sitemap_urls": ["https://jobs.gamma.com/sitemap.xml"],
                                      "link_hosts": ["jobs.gamma.com"], "job_url_regex": "^https://jobs\\.gamma\\.com/job/", "_listed": 7,
                                      "found_on": "https://jobs.gamma.com"}] if s["brand"] == "Gamma" else
                                    [{"family": "sitemap_jsonld", "brand": "Delta", "link_hosts": ["careers.otb.net"], "found_on": "x"}])
            added = discover.discover(find=lambda s, r: [], count=lambda b: 0, sites=site)
            self.assertEqual([a["brand"] for a in added], ["Gamma"])
            self.assertIn("7 pagine", added[0]["note"])
            self.assertNotIn("_listed", added[0])
            state = json.loads(discover.STATE.read_text())
            self.assertEqual(state["Diesel"], {"checked": state["Diesel"]["checked"], "result": "covered_by_group", "group": "OTB"})
            self.assertEqual(state["Gamma"]["result"], "added_career_site")
            self.assertEqual(state["Delta"]["result"], "already_known")


if __name__ == "__main__":
    unittest.main()


class ForeignCareerSites(unittest.TestCase):
    def test_co_uk_brand_does_not_own_every_co_uk_site(self):
        self.assertEqual(discover.registered_root("www.alighieri.co.uk"), "alighieri.co.uk")
        self.assertEqual(discover.registered_root("careers.brand.com"), "brand.com")
        self.assertFalse(discover.same_site("https://jobs.co.uk/job/1", "https://www.alighieri.co.uk"))
        self.assertTrue(discover.same_site("https://careers.alighieri.co.uk/", "https://www.alighieri.co.uk"))
        origins = discover.career_origins({"brand": "Alighieri", "website": "https://www.alighieri.co.uk"}, [])
        self.assertNotIn("https://jobs.co.uk", origins)
        self.assertIn("https://jobs.alighieri.co.uk", origins)

    def test_foreign_job_site_needs_the_brand_as_employer(self):
        self.assertTrue(discover.employer_is_brand({"hiringOrganization": {"name": "Alighieri Ltd"}}, "Alighieri"))
        self.assertFalse(discover.employer_is_brand({"hiringOrganization": {"name": "RGB Recruitment"}}, "Alighieri"))
        self.assertFalse(discover.employer_is_brand({}, "Alighieri"))
