#!/usr/bin/env python3
"""Writes version.json for a release (read by the app's updater).

  make_version_json.py --apk X.apk --name 1.2.3 --code 10203 --tag v1.2.3 --notes notes.md --out version.json
"""
import argparse
import hashlib
import json
import os

REPO = "ccaannozturk/regenboogland"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apk", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--code", type=int, required=True)
    ap.add_argument("--tag", required=True)
    ap.add_argument("--notes", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    h = hashlib.sha256()
    with open(a.apk, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    with open(a.notes, encoding="utf-8") as f:
        notes = [line.strip().lstrip("-* ").strip() for line in f.read().strip().splitlines() if line.strip()]
    data = {
        "versionCode": a.code,
        "versionName": a.name,
        "sha256": h.hexdigest(),
        "size": os.path.getsize(a.apk),
        "apk": f"https://github.com/{REPO}/releases/download/{a.tag}/{os.path.basename(a.apk)}",
        "notes": notes,
    }
    with open(a.out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


if __name__ == "__main__":
    main()
