"""Encrypted user backup on synthetic data only (23/12/2026)."""
import contextlib
import io
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import hunt_backup as hb

HERE = Path(__file__).parent
FIXTURES = HERE / "fixtures"
MARKERS = [b"FIXTURE-PRIVATO", b"fixture-privato", "FIXTURE-PRIVATO".encode("utf-16-le")]


def keygen(dirpath):
    key = Path(dirpath) / "id.key"
    subprocess.run(["age-keygen", "-o", str(key)], check=True, capture_output=True)
    public = subprocess.run(["age-keygen", "-y", str(key)], check=True, capture_output=True, text=True).stdout.strip()
    return key, public


def run(argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        hb.main(argv)
    return out.getvalue()


class Roundtrip(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.key, public = keygen(self.tmp)
        emergency = self.tmp / "emergency"
        emergency.mkdir()
        self.key2, public2 = keygen(emergency)
        self.recipients = self.tmp / "recipients.txt"
        self.recipients.write_text(f"# principale\n{public}\n# emergenza (carta)\n{public2}\n")
        self.plain = hb.private_dir(str(self.tmp))
        shutil.copy(FIXTURES / "data.json", self.plain / "data.json")
        shutil.copytree(FIXTURES / "files", self.plain / "files")
        self.out = self.tmp / "backup.age"
        self.log = run(["pack", "--dir", str(self.plain), "--recipients", str(self.recipients), "--out", str(self.out)])

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_plain_directory_is_private_and_deleted(self):
        self.assertFalse(self.plain.exists())
        d = hb.private_dir(str(self.tmp))
        self.assertEqual(oct(d.stat().st_mode & 0o777), "0o700")

    def test_nothing_readable_in_the_encrypted_file_or_the_log(self):
        blob = self.out.read_bytes()
        for marker in MARKERS:
            self.assertNotIn(marker, blob)
        self.assertNotIn("FIXTURE-PRIVATO", self.log)
        self.assertNotIn("fixture-privato", self.log)
        self.assertNotIn("example.invalid", self.log)
        self.assertTrue(blob.startswith(b"age-encryption.org/v1"))

    def test_verify_with_main_and_emergency_key(self):
        for key in (self.key, self.key2):
            log = run(["verify", "--file", str(self.out), "--identity", str(key)])
            self.assertIn("Copia verificata", log)
            self.assertNotIn("FIXTURE-PRIVATO", log)

    def test_wrong_key_is_refused(self):
        other, _ = keygen(Path(tempfile.mkdtemp(dir=self.tmp)))
        with self.assertRaises(SystemExit) as e:
            run(["verify", "--file", str(self.out), "--identity", str(other)])
        self.assertIn("Decifratura non riuscita", str(e.exception))

    def test_altered_copy_is_refused(self):
        blob = bytearray(self.out.read_bytes())
        blob[-40] ^= 0xFF
        self.out.write_bytes(bytes(blob))
        with self.assertRaises(SystemExit):
            run(["verify", "--file", str(self.out), "--identity", str(self.key)])

    def test_recipients_must_be_age_public_keys(self):
        bad = self.tmp / "bad.txt"
        bad.write_text("ssh-rsa AAAA\n")
        d = hb.private_dir(str(self.tmp))
        shutil.copy(FIXTURES / "data.json", d / "data.json")
        with self.assertRaises(SystemExit):
            run(["pack", "--dir", str(d), "--recipients", str(bad), "--out", str(self.tmp / "x.age")])

    def test_restore_never_targets_production(self):
        for url in ("postgresql://u:p@db.dfiokxjfgqoboxckcuut.supabase.co:5432/postgres",
                    "postgresql://u.p:x@aws-0-eu-central-1.pooler.supabase.com:6543/postgres"):
            with self.assertRaises(SystemExit) as e:
                run(["restore-test", "--file", str(self.out), "--identity", str(self.key), "--pg-url", url])
            self.assertIn("produzione", str(e.exception))

    @unittest.skipUnless(os.environ.get("HUNT_BACKUP_TEST_PG"), "PostgreSQL di prova non configurato")
    def test_restore_into_scratch_postgres(self):
        log = run(["restore-test", "--file", str(self.out), "--identity", str(self.key),
                   "--pg-url", os.environ["HUNT_BACKUP_TEST_PG"]])
        self.assertIn("Ripristino di prova riuscito", log)
        data = json.loads((FIXTURES / "data.json").read_text())
        counts = json.loads(log.split(": ", 1)[1])
        self.assertEqual(counts["profiles"], len(data["tables"]["profiles"]))
        self.assertEqual(counts["auth_users"], 2)
        self.assertNotIn("FIXTURE-PRIVATO", log)
        left = subprocess.run(["psql", os.environ["HUNT_BACKUP_TEST_PG"], "-X", "-At", "-c",
                               "select count(*) from pg_namespace where nspname='hunt_restore_test'"],
                              capture_output=True, text=True).stdout.strip()
        self.assertEqual(left, "0")

    def test_scratch_schema_name_is_checked(self):
        with self.assertRaises(SystemExit):
            run(["restore-test", "--file", str(self.out), "--identity", str(self.key),
                 "--pg-url", "postgresql://localhost/x", "--schema", "x; drop table y"])


if __name__ == "__main__":
    unittest.main()
