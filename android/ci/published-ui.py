#!/usr/bin/env python3
"""Small uiautomator XML helper for android/ci/published-test.sh (stdlib only).

Subcommands:
  dump          --out FILE [--attempts N]
  find          --xml FILE (--text STR | --contains STR | --regex RE) [--exact] [--clickable]
  contains      --xml FILE --text STR
  sum           --xml FILE
  dialog-button --xml FILE
  text          --xml FILE
  logcat-check  --file FILE --package PKG
  fallback-pos  --name (welcome|gear|hold) --width W --height H
"""
import argparse
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

BUTTON_TEXTS = {
    "install",
    "update",
    "installeren",
    "bijwerken",
    "ok",
    "toestaan",
    "allow",
    "got it",
    "begrepen",
}
SYSTEM_PACKAGES = ("packageinstaller", "permissioncontroller", "android.settings", "systemui")


def adb(*args, timeout=60):
    r = subprocess.run(["adb", *args], capture_output=True, check=False, timeout=timeout)
    return r.returncode, r.stdout.decode("utf-8", errors="replace"), r.stderr.decode("utf-8", errors="replace")


def extract_xml(raw):
    start = raw.find("<?xml")
    if start < 0:
        start = raw.find("<hierarchy")
    end = raw.rfind("</hierarchy>")
    if start < 0 or end < 0 or end < start:
        return None
    snippet = raw[start : end + len("</hierarchy>")]
    try:
        ET.fromstring(snippet)
    except ET.ParseError:
        return None
    return snippet


def cmd_dump(args):
    out_dir = os.path.dirname(os.path.abspath(args.out))
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    last_err = ""
    for attempt in range(1, args.attempts + 1):
        # Clear any stale dump so we never read a previous screen.
        adb("shell", "rm", "-f", "/sdcard/rb_ui.xml", timeout=15)
        rc, out, err = adb("shell", "uiautomator", "dump", "/sdcard/rb_ui.xml", timeout=30)
        msg = (out + " " + err).strip()
        if rc == 0 and "dumped to" in msg.lower():
            _, xml_raw, _ = adb("exec-out", "cat", "/sdcard/rb_ui.xml", timeout=20)
            xml_text = extract_xml(xml_raw)
            if xml_text:
                with open(args.out, "w", encoding="utf-8", newline="\n") as f:
                    f.write(xml_text)
                print("ok")
                return 0
            last_err = "empty/invalid xml from /sdcard/rb_ui.xml"
        else:
            last_err = msg or f"rc={rc}"

        # Fallback: compressed dump directly to /dev/tty (often succeeds when animations run).
        try:
            _, tty_raw, tty_err = adb("exec-out", "uiautomator", "dump", "--compressed", "/dev/tty", timeout=30)
        except subprocess.TimeoutExpired:
            tty_raw, tty_err = "", "compressed dump timed out"
        xml_text = extract_xml(tty_raw)
        if xml_text:
            with open(args.out, "w", encoding="utf-8", newline="\n") as f:
                f.write(xml_text)
            print("ok (compressed)")
            return 0
        if tty_raw.strip() or tty_err.strip():
            last_err = (tty_err or tty_raw).strip()[:300]
        if attempt < args.attempts:
            time.sleep(1.0)

    if last_err:
        with open(args.out + ".err", "w", encoding="utf-8", newline="\n") as f:
            f.write(last_err + "\n")
    print(f"dump failed after {args.attempts} attempts: {last_err}", file=sys.stderr)
    return 1


def load_root(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return ET.fromstring(f.read())


def parse_bounds(s):
    m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", s or "")
    if not m:
        return None
    x1, y1, x2, y2 = map(int, m.groups())
    if x2 <= x1 or y2 <= y1:
        return None
    return x1, y1, x2, y2


def node_labels(n):
    out = []
    for attr in ("text", "content-desc"):
        v = (n.get(attr) or "").strip()
        if v and v not in out:
            out.append(v)
    return out


def cmd_find(args):
    root = load_root(args.xml)
    matches = []
    needle = (args.text or args.contains or "").strip().lower()
    pat = re.compile(args.regex, re.IGNORECASE) if args.regex else None
    for n in root.iter("node"):
        if args.clickable and n.get("clickable") != "true":
            continue
        b = parse_bounds(n.get("bounds"))
        if not b:
            continue
        labels = node_labels(n)
        for lbl in labels:
            low = lbl.lower()
            ok = False
            if args.regex:
                ok = bool(pat.search(lbl))
            elif args.exact:
                ok = low == needle
            else:
                ok = needle in low
            if ok:
                x1, y1, x2, y2 = b
                cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
                clickable = n.get("clickable") == "true"
                exact_hit = (not args.regex) and (low == needle)
                # Prefer clickable nodes, exact matches, then lower on screen (helps avoid headings/prompts).
                score = (0 if clickable else 1, 0 if exact_hit else 1, -cy)
                matches.append((score, cx, cy, lbl))
                break
    if not matches:
        return 1
    matches.sort(key=lambda m: m[0])
    _, cx, cy, lbl = matches[0]
    print(f"{cx} {cy} {lbl}")
    return 0


def cmd_contains(args):
    root = load_root(args.xml)
    needle = args.text.strip().lower()
    parts = []
    for n in root.iter("node"):
        for lbl in node_labels(n):
            if needle in lbl.lower():
                print(lbl)
                return 0
            parts.append(lbl)
    joined = " ".join(parts)
    if needle in joined.lower():
        print(args.text)
        return 0
    return 1


def cmd_sum(args):
    root = load_root(args.xml)
    parts = []
    pat = re.compile(r"\b(\d{1,3})\s*\+\s*(\d{1,3})\b")
    for n in root.iter("node"):
        for lbl in node_labels(n):
            m = pat.search(lbl)
            if m:
                a, b = int(m.group(1)), int(m.group(2))
                print(a + b)
                print(f"{a} + {b}", file=sys.stderr)
                return 0
            parts.append(lbl)
    joined = " ".join(parts)
    m = pat.search(joined)
    if m:
        a, b = int(m.group(1)), int(m.group(2))
        print(a + b)
        print(f"{a} + {b}", file=sys.stderr)
        return 0
    return 1


def cmd_dialog_button(args):
    root = load_root(args.xml)
    for n in root.iter("node"):
        if n.get("clickable") != "true":
            continue
        pkg = (n.get("package") or "").lower()
        if not any(s in pkg for s in SYSTEM_PACKAGES):
            continue
        text = (n.get("text") or "").strip()
        desc = (n.get("content-desc") or "").strip()
        rid = (n.get("resource-id") or "").lower()
        hit = (
            text.lower() in BUTTON_TEXTS
            or desc.lower() in BUTTON_TEXTS
            or rid.endswith(("/button1", "/ok_button", "/positive_button"))
        )
        if not hit:
            continue
        b = parse_bounds(n.get("bounds"))
        if not b:
            continue
        x1, y1, x2, y2 = b
        print(f"{(x1 + x2) // 2} {(y1 + y2) // 2} {text or desc or rid}")
        return 0
    return 1


def cmd_text(args):
    root = load_root(args.xml)
    seen = []
    for n in root.iter("node"):
        for lbl in node_labels(n):
            if lbl not in seen:
                seen.append(lbl)
    print(" | ".join(seen)[:600])
    return 0


def cmd_logcat_check(args):
    with open(args.file, encoding="utf-8", errors="replace") as f:
        lines = f.read().splitlines()
    pkg = args.package
    pkg_fatals = []
    other_fatals = []
    anrs = []
    for i, line in enumerate(lines):
        if "FATAL EXCEPTION" in line:
            block = "\n".join(lines[i : i + 12])
            if pkg in block:
                pkg_fatals.append(block.replace("\n", " | ")[:300])
            else:
                other_fatals.append(line[:200])
        elif re.search(rf"(ANR in {re.escape(pkg)}|am_anr.*{re.escape(pkg)})", line):
            anrs.append(line[:300])
    if other_fatals:
        print(f"NOTE: {len(other_fatals)} FATAL EXCEPTION line(s) not referencing {pkg}: {other_fatals[0]}")
    if pkg_fatals:
        print(f"FATAL: {pkg_fatals[0]}")
        return 1
    if anrs:
        print(f"ANR: {anrs[0]}")
        return 1
    print(f"clean ({len(lines)} lines scanned)")
    return 0


def cmd_fallback_pos(args):
    """Fixed layout positions derived from web/src/main.tsx, world.css, ui.css, tokens.css."""
    w, h = float(args.width), float(args.height)
    u = max(40.0, min(w / 16.0, h / 10.0))
    stage_x = (w - 16.0 * u) / 2.0
    stage_y = (h - 10.0 * u) / 2.0
    if args.name == "gear":
        # .rb-gear: right: 0.3u, bottom: 0.3u, size: --touch = 1.2u -> center at (15.1u, 9.1u)
        x, y = stage_x + 15.1 * u, stage_y + 9.1 * u
    elif args.name == "welcome":
        # .rb-welcome-card centered; "Ik ben Mila!" button sits below Sparky (3.2u), title, sub
        x, y = w / 2.0, h / 2.0 + 1.88 * u
    elif args.name == "hold":
        # .rb-gate-card at (50%, 50%) translate(-50%, -45%); .rb-hold is 3u x 3u below text
        x, y = w / 2.0, h / 2.0 + 0.8 * u
    else:
        sys.exit(f"unknown position: {args.name}")
    print(f"{round(x)} {round(y)}")
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("dump")
    p.add_argument("--out", required=True)
    p.add_argument("--attempts", type=int, default=4)

    p = sub.add_parser("find")
    p.add_argument("--xml", required=True)
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument("--text")
    g.add_argument("--contains")
    g.add_argument("--regex")
    p.add_argument("--exact", action="store_true")
    p.add_argument("--clickable", action="store_true")

    p = sub.add_parser("contains")
    p.add_argument("--xml", required=True)
    p.add_argument("--text", required=True)

    p = sub.add_parser("sum")
    p.add_argument("--xml", required=True)

    p = sub.add_parser("dialog-button")
    p.add_argument("--xml", required=True)

    p = sub.add_parser("text")
    p.add_argument("--xml", required=True)

    p = sub.add_parser("logcat-check")
    p.add_argument("--file", required=True)
    p.add_argument("--package", required=True)

    p = sub.add_parser("fallback-pos")
    p.add_argument("--name", choices=["welcome", "gear", "hold"], required=True)
    p.add_argument("--width", type=int, required=True)
    p.add_argument("--height", type=int, required=True)

    args = ap.parse_args()
    handlers = {
        "dump": cmd_dump,
        "find": cmd_find,
        "contains": cmd_contains,
        "sum": cmd_sum,
        "dialog-button": cmd_dialog_button,
        "text": cmd_text,
        "logcat-check": cmd_logcat_check,
        "fallback-pos": cmd_fallback_pos,
    }
    return handlers[args.cmd](args)


if __name__ == "__main__":
    sys.exit(main())
