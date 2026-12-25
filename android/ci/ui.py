#!/usr/bin/env python3
"""Drives the system install dialog with uiautomator dumps and taps (no instrumentation, because the
test process dies when the app under test is replaced).

  ui.py click-install --package PKG --version-code N --timeout 240 --shots DIR
  ui.py pngsize FILE

Exit 0 when the installed versionCode reaches N, 1 on timeout.
"""
import argparse
import os
import re
import struct
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

BUTTON_TEXTS = {"install", "update", "installeren", "bijwerken", "ok", "toestaan", "allow", "got it", "begrepen"}
SYSTEM_PACKAGES = ("packageinstaller", "permissioncontroller", "android.settings", "systemui")


def adb(*args, check=True, binary=False):
    r = subprocess.run(["adb", *args], capture_output=True, check=False)
    if check and r.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} failed: {r.stderr.decode(errors='replace')}")
    return r.stdout if binary else r.stdout.decode(errors="replace")


def installed_version_code(pkg):
    out = adb("shell", "dumpsys", "package", pkg, check=False)
    m = re.search(r"versionCode=(\d+)", out)
    return int(m.group(1)) if m else -1


def dump_ui():
    adb("shell", "uiautomator", "dump", "--compressed", "/sdcard/rb_ui.xml", check=False)
    xml = adb("exec-out", "cat", "/sdcard/rb_ui.xml", check=False)
    try:
        return ET.fromstring(xml)
    except ET.ParseError:
        return None


def find_buttons(root):
    found = []
    for n in root.iter("node"):
        text = (n.get("text") or "").strip()
        pkg = n.get("package") or ""
        rid = n.get("resource-id") or ""
        if n.get("clickable") != "true" or not any(s in pkg for s in SYSTEM_PACKAGES):
            continue
        if text.lower() in BUTTON_TEXTS or rid.endswith(("/button1", "/ok_button", "/positive_button")):
            m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds") or "")
            if m:
                x1, y1, x2, y2 = map(int, m.groups())
                found.append((text or rid, (x1 + x2) // 2, (y1 + y2) // 2))
    return found


def screenshot(path):
    data = adb("exec-out", "screencap", "-p", binary=True, check=False)
    if data:
        with open(path, "wb") as f:
            f.write(data)


def click_install(pkg, target, timeout, shots):
    os.makedirs(shots, exist_ok=True)
    end = time.time() + timeout
    taps = 0
    while time.time() < end:
        if installed_version_code(pkg) == target:
            print(f"versionCode is now {target}")
            return 0
        root = dump_ui()
        if root is not None:
            buttons = find_buttons(root)
            if buttons:
                label, x, y = buttons[0]
                screenshot(os.path.join(shots, f"install-dialog-{taps}.png"))
                print(f"tapping '{label}' at {x},{y}")
                adb("shell", "input", "tap", str(x), str(y), check=False)
                taps += 1
                time.sleep(4)
                continue
        time.sleep(2)
    screenshot(os.path.join(shots, "install-timeout.png"))
    print(f"timeout: installed versionCode is {installed_version_code(pkg)}, wanted {target}", file=sys.stderr)
    return 1


def app_bounds(pkg):
    """Union of the bounds of all UI nodes of our package, as (w, h)."""
    root = dump_ui()
    if root is None:
        return None
    x1 = y1 = 10**9
    x2 = y2 = -1
    for n in root.iter("node"):
        if n.get("package") != pkg:
            continue
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds") or "")
        if m:
            a, b, c, d = map(int, m.groups())
            x1, y1, x2, y2 = min(x1, a), min(y1, b), max(x2, c), max(y2, d)
    return (x2 - x1, y2 - y1) if x2 >= 0 else None


def png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    return struct.unpack(">II", head[16:24])


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("click-install")
    c.add_argument("--package", required=True)
    c.add_argument("--version-code", type=int, required=True)
    c.add_argument("--timeout", type=int, default=240)
    c.add_argument("--shots", required=True)
    b = sub.add_parser("app-landscape")
    b.add_argument("--package", required=True)
    s = sub.add_parser("pngsize")
    s.add_argument("file")
    a = ap.parse_args()
    if a.cmd == "app-landscape":
        size = app_bounds(a.package)
        print(f"app content bounds: {size}")
        return 0 if size and size[0] > size[1] else 1
    if a.cmd == "pngsize":
        w, h = png_size(a.file)
        print(f"{w} {h}")
        return 0 if w > h else 1
    return click_install(a.package, a.version_code, a.timeout, a.shots)


if __name__ == "__main__":
    sys.exit(main())
