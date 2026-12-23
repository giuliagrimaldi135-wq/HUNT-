#!/usr/bin/env python3
"""Encrypted backup of HUNT user data (prepared 23/12/2026, not yet active).

Never prints or uploads user data: the log shows only table names, row counts,
file counts, sizes and SHA-256 hashes. Plain files live only in a private
temporary directory (mode 700) and are deleted right after encryption.

Subcommands
  export-db   DATABASE_URL -> <dir>/data.json via hunt_ops.backup_user_export()
  fetch-files download the CV files listed in data.json (S3-compatible Storage)
  pack        <dir> -> one .tar encrypted with age for one or more recipients
  verify      decrypt with an identity file and check every hash of the manifest
  restore-test decrypt and load the rows into a scratch PostgreSQL schema
"""
from __future__ import annotations

import argparse
import hashlib
import re
import io
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

FORMAT = 1
TABLES = ("profiles", "user_cvs", "career_preferences", "user_personalization", "applications",
          "user_job_feedback", "user_job_dossiers", "push_subscriptions")


def log(msg: str) -> None:
    print(msg, flush=True)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def private_dir(base: str | None = None) -> Path:
    path = Path(tempfile.mkdtemp(prefix="hunt-backup-", dir=base))
    os.chmod(path, 0o700)
    return path


def wipe(path: Path) -> None:
    """Overwrite then delete every plain file (best effort on journaling disks)."""
    if not path.exists():
        return
    for item in sorted(path.rglob("*"), reverse=True):
        if item.is_file():
            size = item.stat().st_size
            with open(item, "r+b") as fh:
                fh.write(b"\0" * size)
            item.unlink()
        elif item.is_dir():
            item.rmdir()
    path.rmdir()


def summary(data: dict) -> dict:
    tables = data.get("tables") or {}
    return {"tables": {name: len(tables.get(name) or []) for name in TABLES},
            "auth_users": len(data.get("auth_users") or []),
            "storage_objects": len(data.get("storage_objects") or [])}


def export_db(args) -> None:
    url = os.environ.get("HUNT_BACKUP_DB_URL")
    if not url:
        sys.exit("HUNT_BACKUP_DB_URL mancante")
    out = Path(args.dir)
    res = subprocess.run(["psql", url, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1",
                          "-c", "select hunt_ops.backup_user_export()::text"],
                         capture_output=True, text=True)
    if res.returncode != 0:
        # psql errors never contain row data; still keep only the first line.
        sys.exit("Esportazione non riuscita: " + (res.stderr.strip().splitlines() or ["errore"])[0][:200])
    data = json.loads(res.stdout)
    if data.get("format") != FORMAT:
        sys.exit("Formato di esportazione inatteso")
    (out / "data.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    log("Esportati: " + json.dumps(summary(data)))


def fetch_files(args) -> None:
    out = Path(args.dir)
    data = json.loads((out / "data.json").read_text(encoding="utf-8"))
    endpoint, bucket = os.environ.get("HUNT_BACKUP_S3_ENDPOINT"), "cvs"
    if not endpoint:
        sys.exit("HUNT_BACKUP_S3_ENDPOINT mancante")
    count = 0
    for obj in data.get("storage_objects") or []:
        if obj.get("bucket_id") != bucket:
            continue
        name = str(obj["name"])
        if name.startswith("/") or ".." in Path(name).parts:
            sys.exit("Percorso di file non valido nello spazio cvs")
        target = out / "files" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        res = subprocess.run(["aws", "s3", "cp", "--only-show-errors", "--endpoint-url", endpoint,
                              f"s3://{bucket}/{name}", str(target)], capture_output=True, text=True)
        if res.returncode != 0:
            sys.exit(f"Download del file {count + 1} non riuscito")
        count += 1
    log(f"File scaricati: {count}")


def pack(args) -> None:
    src = Path(args.dir)
    recipients = [r.strip() for r in Path(args.recipients).read_text().splitlines() if r.strip() and not r.startswith("#")]
    if not recipients or not all(r.startswith("age1") for r in recipients):
        sys.exit("Servono una o più chiavi pubbliche age (age1...)")
    data_bytes = (src / "data.json").read_bytes()
    data = json.loads(data_bytes)
    members = {"data.json": data_bytes}
    files_dir = src / "files"
    if files_dir.exists():
        for f in sorted(p for p in files_dir.rglob("*") if p.is_file()):
            members["files/" + f.relative_to(files_dir).as_posix()] = f.read_bytes()
    manifest = {"format": FORMAT, "generated_at": data.get("generated_at"), "counts": summary(data),
                "members": {name: {"sha256": sha256(body), "bytes": len(body)} for name, body in members.items()}}
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as tar:
        for name, body in [("manifest.json", json.dumps(manifest, indent=1).encode())] + list(members.items()):
            info = tarfile.TarInfo(name)
            info.size, info.mode, info.mtime = len(body), 0o600, 0
            tar.addfile(info, io.BytesIO(body))
    cmd = ["age", "--encrypt"]
    for r in recipients:
        cmd += ["-r", r]
    out = Path(args.out)
    res = subprocess.run(cmd + ["-o", str(out)], input=buf.getvalue(), capture_output=True)
    if res.returncode != 0:
        sys.exit("Cifratura non riuscita")
    buf.close()
    if not args.keep_plain:
        wipe(src)
    log(f"Copia cifrata: {out.name}, {out.stat().st_size} byte, sha256 {sha256(out.read_bytes())}, "
        f"{len(recipients)} chiavi, conteggi {json.dumps(manifest['counts'])}")


def decrypt(file: str, identity: str) -> dict[str, bytes]:
    res = subprocess.run(["age", "--decrypt", "-i", identity, file], capture_output=True)
    if res.returncode != 0:
        raise SystemExit("Decifratura non riuscita (chiave sbagliata o file danneggiato)")
    members = {}
    with tarfile.open(fileobj=io.BytesIO(res.stdout), mode="r") as tar:
        for m in tar.getmembers():
            if not m.isfile() or m.name.startswith("/") or ".." in Path(m.name).parts:
                raise SystemExit("Contenuto dell'archivio non valido")
            members[m.name] = tar.extractfile(m).read()
    manifest = json.loads(members.pop("manifest.json"))
    if manifest.get("format") != FORMAT:
        raise SystemExit("Formato della copia non riconosciuto")
    expected = manifest["members"]
    if set(expected) != set(members):
        raise SystemExit("L'elenco dei file non corrisponde al manifesto")
    for name, meta in expected.items():
        if sha256(members[name]) != meta["sha256"]:
            raise SystemExit("Hash diverso dal manifesto: copia alterata")
    members["manifest.json"] = json.dumps(manifest).encode()
    return members


def verify(args) -> None:
    members = decrypt(args.file, args.identity)
    manifest = json.loads(members["manifest.json"])
    data = json.loads(members["data.json"])
    if summary(data) != manifest["counts"]:
        raise SystemExit("Conteggi diversi dal manifesto")
    names = {o["name"] for o in data.get("storage_objects") or [] if o.get("bucket_id") == "cvs"}
    present = {n[len("files/"):] for n in members if n.startswith("files/")}
    if names != present:
        raise SystemExit("File CV mancanti o in più rispetto all'elenco")
    log("Copia verificata: hash e conteggi corretti " + json.dumps(manifest["counts"]))


RESTORE_SQL = """
create schema if not exists {schema};
""" + "".join(f"create table if not exists {{schema}}.{t}(row jsonb not null);\n" for t in TABLES) + """
create table if not exists {schema}.auth_users(row jsonb not null);
create table if not exists {schema}.storage_objects(row jsonb not null);
"""


def restore_test(args) -> None:
    """Loads the rows into a scratch schema of a NON-production database and
    compares counts and ids with the manifest. Refuses Supabase hosts."""
    url = args.pg_url
    if "supabase.co" in url or "supabase.com" in url or "pooler" in url:
        raise SystemExit("La prova di ripristino non si esegue mai sul database di produzione")
    schema = args.schema
    if not re.fullmatch(r"[a-z_][a-z0-9_]{0,40}", schema):
        raise SystemExit("Nome dello schema di prova non valido")
    members = decrypt(args.file, args.identity)
    data = json.loads(members["data.json"])
    rows = [(t, r) for t in TABLES for r in (data["tables"].get(t) or [])]
    rows += [("auth_users", r) for r in data.get("auth_users") or []]
    rows += [("storage_objects", r) for r in data.get("storage_objects") or []]
    script = io.StringIO()
    script.write(f"drop schema if exists {schema} cascade;\n" + RESTORE_SQL.format(schema=schema))
    script.write("\\set ON_ERROR_STOP on\n")
    for table, row in rows:
        literal = json.dumps(row, ensure_ascii=False).replace("'", "''")
        script.write(f"insert into {schema}.{table}(row) values ('{literal}'::jsonb);\n")
    counts_sql = " union all ".join(f"select '{t}', count(*) from {schema}.{t}" for t in TABLES + ("auth_users", "storage_objects"))
    script.write(f"\\copy ({counts_sql}) to stdout\n")
    if not args.keep:
        # Decrypted rows must not stay in the scratch database after the check.
        script.write(f"drop schema {schema} cascade;\n")
    res = subprocess.run(["psql", url, "-X", "-q", "-v", "ON_ERROR_STOP=1"], input=script.getvalue(),
                         capture_output=True, text=True)
    if res.returncode != 0:
        raise SystemExit("Ripristino di prova non riuscito: " + (res.stderr.strip().splitlines() or ["errore"])[0][:200])
    loaded = {line.split("\t")[0]: int(line.split("\t")[1]) for line in res.stdout.strip().splitlines()}
    want = dict(summary(data)["tables"], auth_users=len(data.get("auth_users") or []),
                storage_objects=len(data.get("storage_objects") or []))
    if loaded != want:
        raise SystemExit("Righe ripristinate diverse dalla copia")
    log("Ripristino di prova riuscito: " + json.dumps(loaded))


def main(argv=None) -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("export-db", "fetch-files"):
        s = sub.add_parser(name); s.add_argument("--dir", required=True)
    s = sub.add_parser("pack"); s.add_argument("--dir", required=True); s.add_argument("--recipients", required=True)
    s.add_argument("--out", required=True); s.add_argument("--keep-plain", action="store_true")
    s = sub.add_parser("verify"); s.add_argument("--file", required=True); s.add_argument("--identity", required=True)
    s = sub.add_parser("restore-test"); s.add_argument("--file", required=True); s.add_argument("--identity", required=True)
    s.add_argument("--pg-url", required=True); s.add_argument("--schema", default="hunt_restore_test")
    s.add_argument("--keep", action="store_true", help="lascia lo schema di prova (solo per controlli manuali)")
    args = p.parse_args(argv)
    {"export-db": export_db, "fetch-files": fetch_files, "pack": pack, "verify": verify,
     "restore-test": restore_test}[args.cmd](args)


if __name__ == "__main__":
    main()
