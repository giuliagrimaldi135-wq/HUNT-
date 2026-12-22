"""Jobs of another brand posted on a group's board (Guess Europe / rag & bone, 22/12/2026)."""
import json
import unittest
from pathlib import Path

import refresh


def guess():
    cfg = json.loads((Path(refresh.__file__).parent / "boards.json").read_text(encoding="utf-8"))
    return next(b for b in cfg["boards"] if b.get("board") == "guess-europe-sagl")


def workable(title, city="Paris"):
    return {"jobs": [{"title": title, "url": "https://apply.workable.com/guess-europe-sagl/j/ABC123/",
                      "city": city, "country": "France", "published_on": "2026-12-20"}]}


class GuessBoard(unittest.TestCase):
    def test_rag_and_bone_title(self):
        for title in ("Rag&Bone - CDI 35H Conseiller(e) de vente - Flagship le Marais",
                      "rag & bone Sales Associate", "Rag and Bone Store Manager"):
            rows = refresh.parse_jobs(guess(), workable(title))
            self.assertEqual(rows[0].get("brand"), "rag & bone", title)

    def test_guess_titles_keep_the_board_brand(self):
        rows = refresh.parse_jobs(guess(), workable("Conseiller(ère) de vente H/F (CDD 35h) - Guess Roppenheim denim"))
        self.assertNotIn("brand", rows[0])
        job = refresh.public_job(rows[0], guess(), None, refresh.now())
        self.assertEqual(job["brand"], "Guess")

    def test_words_that_only_contain_the_letters_are_ignored(self):
        rows = refresh.parse_jobs(guess(), workable("Storage and bonus coordinator"))
        self.assertNotIn("brand", rows[0])

    def test_rag_and_bone_job_is_published_under_rag_and_bone(self):
        rows = refresh.parse_jobs(guess(), workable("Rag&Bone - Sales Associate"))
        job = refresh.public_job(rows[0], guess(), None, refresh.now())
        self.assertEqual(job["brand"], "rag & bone")


if __name__ == "__main__":
    unittest.main()
