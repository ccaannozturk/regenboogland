"""Generates the launcher icon (Android vector drawables) and an SVG preview from one shape list.

Run:  python android/icon/make_icon.py
Writes res/drawable/ic_launcher_foreground.xml, res/drawable/ic_launcher_background.xml,
res/drawable/ic_launcher_monochrome.xml, res/mipmap-anydpi-v26/ic_launcher*.xml,
res/mipmap-anydpi/ic_launcher.xml (Android 7.x fallback) and android/icon/icon.svg.
Original artwork, drawn for this project.
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, "..", "app", "src", "main", "res")

RAINBOW = ["#FF5A5F", "#FF9F43", "#FFD84D", "#5BD66F", "#4DB6FF", "#A06BFF"]
CX, CY = 54, 70


def arc(r):
    return f"M{CX - r:g},{CY}A{r:g},{r:g} 0 0 1 {CX + r:g},{CY}"


def ellipse(cx, cy, rx, ry):
    return f"M{cx - rx:g},{cy:g}a{rx:g},{ry:g} 0 1 0 {2 * rx:g},0a{rx:g},{ry:g} 0 1 0 {-2 * rx:g},0z"


def mirror_poly(points):
    return "M" + "L".join(f"{108 - x:g},{y:g}" for x, y in points) + "z"


def poly(points):
    return "M" + "L".join(f"{x:g},{y:g}" for x, y in points) + "z"


def foreground():
    """List of dicts: d, fill, stroke, sw, cap, alpha."""
    s = []
    for i, c in enumerate(RAINBOW):
        s.append(dict(d=arc(32 - i * 3.4), stroke=c, sw=3.5, cap="round"))
    # clouds at the rainbow ends
    for cx in (28, 80):
        s.append(dict(d=ellipse(cx, 72, 7.5, 5), fill="#FFFFFF"))
        s.append(dict(d=ellipse(cx + (3 if cx < 50 else -3), 69, 5, 4), fill="#FFFFFF"))
    # mane tufts behind the head
    s.append(dict(d=ellipse(38.5, 56, 7.5, 11), fill="#FF8CC6"))
    s.append(dict(d=ellipse(69.5, 56, 7.5, 11), fill="#FF8CC6"))
    s.append(dict(d=ellipse(36, 63, 5, 7), fill="#C79BFF"))
    s.append(dict(d=ellipse(72, 63, 5, 7), fill="#C79BFF"))
    # ears
    s.append(dict(d=poly([(40, 52), (40, 36), (50, 46)]), fill="#FFFFFF", stroke="#E6D3F5", sw=0.8))
    s.append(dict(d=mirror_poly([(40, 52), (40, 36), (50, 46)]), fill="#FFFFFF", stroke="#E6D3F5", sw=0.8))
    s.append(dict(d=poly([(41.8, 48), (41.8, 41), (46.5, 45.5)]), fill="#FFB3D1"))
    s.append(dict(d=mirror_poly([(41.8, 48), (41.8, 41), (46.5, 45.5)]), fill="#FFB3D1"))
    # head and muzzle
    s.append(dict(d=ellipse(54, 62, 17, 18), fill="#FFFFFF", stroke="#E6D3F5", sw=0.8))
    s.append(dict(d=ellipse(54, 72.5, 10, 6.5), fill="#FFE3F1"))
    # forelock
    s.append(dict(d=ellipse(54, 46.5, 6, 4), fill="#FF8CC6"))
    # horn
    s.append(dict(d=poly([(50.2, 47), (54, 23.5), (57.8, 47)]), fill="#FFD23F", stroke="#E9A400", sw=0.6))
    for (x1, y1, x2, y2) in [(50.9, 42, 57.1, 40), (51.8, 35.5, 56.2, 34), (52.6, 29, 55.4, 28)]:
        s.append(dict(d=f"M{x1:g},{y1:g}L{x2:g},{y2:g}", stroke="#E9A400", sw=1.3, cap="round"))
    # face
    s.append(dict(d=ellipse(47, 62, 2.6, 3.4), fill="#3B2A5A"))
    s.append(dict(d=ellipse(61, 62, 2.6, 3.4), fill="#3B2A5A"))
    s.append(dict(d=ellipse(47.8, 60.7, 1, 1), fill="#FFFFFF"))
    s.append(dict(d=ellipse(61.8, 60.7, 1, 1), fill="#FFFFFF"))
    s.append(dict(d=ellipse(41.5, 69, 3.2, 2.4), fill="#FFB3D1", alpha=0.85))
    s.append(dict(d=ellipse(66.5, 69, 3.2, 2.4), fill="#FFB3D1", alpha=0.85))
    s.append(dict(d=ellipse(51, 72, 0.9, 1.1), fill="#C9739B"))
    s.append(dict(d=ellipse(57, 72, 0.9, 1.1), fill="#C9739B"))
    s.append(dict(d="M50.5,75.5Q54,78.8 57.5,75.5", stroke="#3B2A5A", sw=1.3, cap="round"))
    return s


def monochrome():
    s = []
    for i in range(6):
        s.append(dict(d=arc(32 - i * 3.4), stroke="#000000", sw=3.0, cap="round"))
    s.append(dict(d=ellipse(54, 62, 17, 18), fill="#000000"))
    s.append(dict(d=poly([(40, 52), (40, 36), (50, 46)]), fill="#000000"))
    s.append(dict(d=mirror_poly([(40, 52), (40, 36), (50, 46)]), fill="#000000"))
    s.append(dict(d=poly([(50.2, 47), (54, 23.5), (57.8, 47)]), fill="#000000"))
    return s


def vd_path(sh, indent="    "):
    a = [f'{indent}<path', f'{indent}    android:pathData="{sh["d"]}"']
    if "fill" in sh:
        a.append(f'{indent}    android:fillColor="{sh["fill"]}"')
    if "stroke" in sh:
        a.append(f'{indent}    android:strokeColor="{sh["stroke"]}"')
        a.append(f'{indent}    android:strokeWidth="{sh.get("sw", 1)}"')
        if sh.get("cap"):
            a.append(f'{indent}    android:strokeLineCap="{sh["cap"]}"')
    if "alpha" in sh:
        a.append(f'{indent}    android:fillAlpha="{sh["alpha"]}"')
    return "\n".join(a) + " />"


HEAD = ('<?xml version="1.0" encoding="utf-8"?>\n'
        '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
        '    xmlns:aapt="http://schemas.android.com/aapt"\n'
        '    android:width="108dp"\n    android:height="108dp"\n'
        '    android:viewportWidth="108"\n    android:viewportHeight="108">\n')

BG_PATH = ('    <path android:pathData="M0,0h108v108h-108z">\n'
           '        <aapt:attr name="android:fillColor">\n'
           '            <gradient\n                android:type="linear"\n'
           '                android:startX="54" android:startY="0"\n'
           '                android:endX="54" android:endY="108"\n'
           '                android:startColor="#FF8FD3FF"\n                android:endColor="#FFFFD9EE" />\n'
           '        </aapt:attr>\n    </path>\n')

BG_ROUND = ('    <path android:pathData="M22,0h64a22,22 0 0 1 22,22v64a22,22 0 0 1 -22,22h-64a22,22 0 0 1 -22,-22v-64a22,22 0 0 1 22,-22z">\n'
            '        <aapt:attr name="android:fillColor">\n'
            '            <gradient\n                android:type="linear"\n'
            '                android:startX="54" android:startY="0"\n'
            '                android:endX="54" android:endY="108"\n'
            '                android:startColor="#FF8FD3FF"\n                android:endColor="#FFFFD9EE" />\n'
            '        </aapt:attr>\n    </path>\n')


def write(rel, text):
    p = os.path.normpath(os.path.join(RES, rel))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def main():
    fg = foreground()
    write("drawable/ic_launcher_foreground.xml", HEAD + '    <group android:translateY="-3">\n' + "\n".join(vd_path(x, "        ") for x in fg) + "\n    </group>\n</vector>\n")
    write("drawable/ic_launcher_background.xml", HEAD + BG_PATH + "</vector>\n")
    write("drawable/ic_launcher_monochrome.xml", HEAD + '    <group android:translateY="-3">\n' + "\n".join(vd_path(x, "        ") for x in monochrome()) + "\n    </group>\n</vector>\n")
    adaptive = ('<?xml version="1.0" encoding="utf-8"?>\n'
                '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '    <background android:drawable="@drawable/ic_launcher_background" />\n'
                '    <foreground android:drawable="@drawable/ic_launcher_foreground" />\n'
                '    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />\n'
                '</adaptive-icon>\n')
    write("mipmap-anydpi-v26/ic_launcher.xml", adaptive)
    write("mipmap-anydpi-v26/ic_launcher_round.xml", adaptive)
    # Android 7.x: no adaptive icons, so one full-colour vector with rounded corners; content enlarged to fill it.
    legacy = (HEAD + BG_ROUND + '    <group android:scaleX="1.35" android:scaleY="1.35" android:pivotX="54" android:pivotY="54">\n'
              + '    <group android:translateY="-3">\n' + "\n".join(vd_path(x, "        ") for x in fg) + "\n    </group>\n    </group>\n</vector>\n")
    write("mipmap-anydpi/ic_launcher.xml", legacy)

    # SVG preview (same shapes): icon.svg plus masked previews
    def svg_shape(sh):
        a = f'<path d="{sh["d"]}"'
        a += f' fill="{sh.get("fill", "none")}"'
        if "alpha" in sh:
            a += f' fill-opacity="{sh["alpha"]}"'
        if "stroke" in sh:
            a += f' stroke="{sh["stroke"]}" stroke-width="{sh.get("sw", 1)}"'
            if sh.get("cap"):
                a += f' stroke-linecap="{sh["cap"]}"'
        return a + "/>"

    body = '<g transform="translate(0,-3)">' + "".join(svg_shape(x) for x in fg) + "</g>"
    defs = ('<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="#8FD3FF"/><stop offset="1" stop-color="#FFD9EE"/></linearGradient></defs>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="432" height="432">{defs}'
           f'<rect width="108" height="108" fill="url(#g)"/>{body}</svg>')
    with open(os.path.join(HERE, "icon.svg"), "w", encoding="utf-8", newline="\n") as f:
        f.write(svg)
    preview = f"""<!doctype html><meta charset=utf-8><body style="margin:0;background:#888;display:flex;gap:24px;padding:24px;align-items:center">
<div style="width:216px;height:216px;overflow:hidden;border-radius:50%"><svg viewBox="18 18 72 72" width="216" height="216">{defs}<rect x="0" y="0" width="108" height="108" fill="url(#g)"/>{body}</svg></div>
<div style="width:216px;height:216px;overflow:hidden;border-radius:22%"><svg viewBox="18 18 72 72" width="216" height="216">{defs}<rect x="0" y="0" width="108" height="108" fill="url(#g)"/>{body}</svg></div>
<div style="width:96px;height:96px;overflow:hidden;border-radius:50%"><svg viewBox="18 18 72 72" width="96" height="96">{defs}<rect x="0" y="0" width="108" height="108" fill="url(#g)"/>{body}</svg></div>
<svg viewBox="0 0 108 108" width="324" height="324">{defs}<rect width="108" height="108" fill="url(#g)"/>{body}<circle cx="54" cy="54" r="36" fill="none" stroke="#000" stroke-dasharray="2 2" stroke-width=".4"/></svg>
"""
    with open(os.path.join(HERE, "preview.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(preview)


main()
