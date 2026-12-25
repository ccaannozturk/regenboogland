#!/usr/bin/env python3
"""Prints the notes of one version from docs/CHANGELOG.md.

  release_notes.py docs/CHANGELOG.md 1.2.3 > notes.md

Accepted headings: "## 1.2.3", "## [1.2.3]", "## v1.2.3", optionally followed by " - date".
Exits 1 if the version has no section or the section is empty (a release must say what changed).
"""
import re
import sys


def extract(text, version):
    lines = text.splitlines()
    head = re.compile(r"^##\s+\[?v?" + re.escape(version) + r"\]?(\s|$|-)")
    start = None
    for i, line in enumerate(lines):
        if head.match(line):
            start = i + 1
            break
    if start is None:
        return None
    body = []
    for line in lines[start:]:
        if re.match(r"^##\s", line):
            break
        body.append(line)
    out = "\n".join(body).strip()
    return out or None


def main():
    if len(sys.argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    with open(sys.argv[1], encoding="utf-8") as f:
        notes = extract(f.read(), sys.argv[2])
    if notes is None:
        print(f"No notes for {sys.argv[2]} in {sys.argv[1]}", file=sys.stderr)
        return 1
    print(notes)
    return 0


if __name__ == "__main__":
    sys.exit(main())
