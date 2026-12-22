import json
import re
import unittest
from pathlib import Path


def moncler():
    cfg = json.loads((Path(__file__).parent / "boards.json").read_text(encoding="utf-8"))
    boards = cfg["boards"] if isinstance(cfg, dict) else cfg
    return next(b for b in boards if b.get("brand") == "Moncler Group")


class MonclerUrls(unittest.TestCase):
    def test_old_and_category_paths_are_job_urls(self):
        board = moncler()
        pattern = re.compile(board["job_url_regex"])
        for url in (
            "https://jobs.monclergroup.com/jobs/33388?lang=en-us",
            "https://jobs.monclergroup.com/moncler-careers/jobs/25373?lang=en-us",
            "https://jobs.monclergroup.com/moncler-who-we-are/jobs/23755",
        ):
            self.assertTrue(pattern.search(url), url)

    def test_category_pages_and_other_hosts_are_not_jobs(self):
        pattern = re.compile(moncler()["job_url_regex"])
        for url in (
            "https://jobs.monclergroup.com/moncler-careers/jobs",
            "https://jobs.monclergroup.com/moncler-logistics",
            "https://jobs.monclergroup.com/a/b/jobs/1",
            "https://jobs.moncler.com/jobs/1",
        ):
            self.assertFalse(pattern.search(url), url)

    def test_same_posting_in_two_paths_has_one_key(self):
        dedupe = re.compile(moncler()["dedupe_regex"])
        a = dedupe.search("https://jobs.monclergroup.com/jobs/25373?lang=it-it").group(1)
        b = dedupe.search("https://jobs.monclergroup.com/moncler-careers/jobs/25373?lang=en-us").group(1)
        self.assertEqual(a, b)


if __name__ == "__main__":
    unittest.main()
