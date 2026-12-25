#!/usr/bin/env python3
"""Fetch Microsoft Fluent Emoji (3D, MIT) pictures and render custom ones.

Reads tools/wordsrc/picmap.json (pic slug -> Fluent emoji name, written by build_words.py).
Output: web/public/assets/img/<pic>.webp, 256 px, alpha. Cache: tools/.cache (git-ignored).
Run: python -I tools/pictures.py [--contact]
"""
import io, json, os, sys, urllib.parse, urllib.request, concurrent.futures as cf
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, '.cache')
FL = os.path.join(CACHE, 'fluent')
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'img')
BASE = 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/'
SIZE = 256
KEEP = set()  # extra pictures that exist without a word (none at the moment)

DEFS = '''<defs>
<linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe36b"/><stop offset="1" stop-color="#3fa83a"/></linearGradient>
<linearGradient id="br" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9824f"/><stop offset="1" stop-color="#7b4a26"/></linearGradient>
<linearGradient id="rd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef6a55"/><stop offset="1" stop-color="#b8362a"/></linearGradient>
<linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e58b6a"/><stop offset="1" stop-color="#b9532f"/></linearGradient>
<linearGradient id="sd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d48a"/><stop offset="1" stop-color="#d1a24e"/></linearGradient>
<radialGradient id="sh"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>'''


def svg(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">{DEFS}{body}</svg>'


SHADOW = '<ellipse cx="128" cy="226" rx="88" ry="14" fill="url(#sh)"/>'


def leaf(x, y, r, s=1):
    return (f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><path d="M0 0 C 14 -26 46 -26 60 0 C 46 26 14 26 0 0 Z" fill="url(#gr)" stroke="#2f7d2c" stroke-width="3"/>'
            '<path d="M6 0 L50 0" stroke="#2f7d2c" stroke-width="3" stroke-linecap="round"/><path d="M12 -8 C 20 -14 30 -14 36 -10" stroke="#c9f5ad" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/></g>')


CUSTOM = {}
# tak: a curved branch with leaves
CUSTOM['tak'] = svg('<g transform="translate(-14 8) scale(.94)">' + SHADOW + '<path d="M30 190 C 80 150 130 150 226 80" stroke="#7b4a26" stroke-width="22" fill="none" stroke-linecap="round"/>'
                    '<path d="M30 190 C 80 150 130 150 226 80" stroke="#b9824f" stroke-width="9" fill="none" stroke-linecap="round" transform="translate(-3 -5)"/>'
                    '<path d="M110 156 C 120 120 130 100 140 84" stroke="#7b4a26" stroke-width="12" fill="none" stroke-linecap="round"/>'
                    + leaf(140, 84, -80) + leaf(176, 118, -40) + leaf(200, 74, -60, .9) + leaf(226, 80, -20, .8) + leaf(96, 160, 60, .8) + '</g>')
# mat: a doormat with stripes and fringe
CUSTOM['mat'] = svg(SHADOW + '<g>' + ''.join(f'<rect x="{34+i*20}" y="188" width="8" height="24" rx="4" fill="#d8a45b"/>' for i in range(10)) +
                    '<path d="M28 100 L228 100 L246 184 L10 184 Z" fill="#a8532f" stroke="#7b3418" stroke-width="4" stroke-linejoin="round"/>'
                    '<path d="M44 118 L212 118 L224 168 L32 168 Z" fill="#e0894a" stroke="#f7c58c" stroke-width="4" stroke-linejoin="round"/>'
                    '<path d="M62 134 L194 134 L200 152 L56 152 Z" fill="#a8532f"/><path d="M34 106 L220 106" stroke="#f0a77b" stroke-width="5" stroke-linecap="round"/></g>')
# dak: a roof with tiles and a chimney
tiles = ''
for r in range(5):
    for c in range(8 - r):
        x = 50 + r * 13 + c * 26 + (0)
        y = 168 - r * 24
        tiles += f'<path d="M{x} {y} h26 v10 a13 13 0 0 1 -26 0 z" fill="url(#rd)" stroke="#8c2a20" stroke-width="2.5"/>'
CUSTOM['dak'] = svg(SHADOW + '<rect x="164" y="40" width="30" height="64" rx="4" fill="#c97a54" stroke="#8a4a2c" stroke-width="4"/><rect x="158" y="34" width="42" height="14" rx="5" fill="#a85f3c"/>'
                    '<path d="M18 196 L128 56 L238 196 Z" fill="#e0523f" stroke="#8c2a20" stroke-width="5" stroke-linejoin="round"/>'
                    '<path d="M44 196 L128 90 L212 196 Z" fill="#f08a6a" opacity=".35"/>'
                    + ''.join(f'<path d="M{34+i*22+ (j%2)*11} {150+j*0} h0" />' for i in range(0) for j in range(0))
                    + ''.join(f'<path d="M{x1} {y} L{x2} {y}" stroke="#8c2a20" stroke-width="3" stroke-linecap="round"/>' for x1, x2, y in [(48, 208, 188), (68, 188, 164), (86, 170, 140), (104, 152, 116), (118, 138, 92)]))
# muur: brick wall
bricks = ''
for r in range(6):
    off = 0 if r % 2 == 0 else 26
    for c in range(-1, 5):
        x = 24 + off + c * 52
        if x < 14 or x + 48 > 244:
            continue
        bricks += f'<rect x="{x}" y="{44+r*30}" width="48" height="26" rx="5" fill="url(#bk)" stroke="#8a3a1f" stroke-width="2.5"/>'
CUSTOM['muur'] = svg(SHADOW + '<rect x="14" y="38" width="228" height="184" rx="10" fill="#d9c3a5"/>' + bricks)
# schuur: a red barn
CUSTOM['schuur'] = svg(SHADOW + '<path d="M28 108 L128 44 L228 108 L228 214 L28 214 Z" fill="url(#rd)" stroke="#8c2a20" stroke-width="5" stroke-linejoin="round"/>'
                       '<path d="M18 112 L128 38 L238 112" stroke="#f2e9dc" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
                       '<rect x="82" y="124" width="92" height="90" rx="4" fill="#f4ece0" stroke="#8c2a20" stroke-width="5"/>'
                       '<path d="M82 124 L174 214 M174 124 L82 214 M128 124 L128 214" stroke="#c9453a" stroke-width="6"/>'
                       '<circle cx="128" cy="84" r="14" fill="#f4ece0" stroke="#8c2a20" stroke-width="4"/>')

CUSTOM['deurmat'] = CUSTOM['mat']
GL = '<linearGradient id="bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cc4f5"/><stop offset="1" stop-color="#2f78c4"/></linearGradient>' \
     '<linearGradient id="mt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".5" stop-color="#c3ccd4"/><stop offset="1" stop-color="#8e9aa6"/></linearGradient>' \
     '<linearGradient id="pk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9ccb"/><stop offset="1" stop-color="#e0558e"/></linearGradient>' \
     '<linearGradient id="yl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#f0a928"/></linearGradient>'
def svg2(body):
    return svg(GL + body)
# vaas
CUSTOM['vaas'] = svg2(SHADOW + '<path d="M104 70 C104 90 70 110 70 160 C70 200 92 214 128 214 C164 214 186 200 186 160 C186 110 152 90 152 70 Z" fill="url(#bl)" stroke="#1f5a9c" stroke-width="5"/>'
    '<rect x="98" y="58" width="60" height="16" rx="8" fill="#5aa8e8" stroke="#1f5a9c" stroke-width="5"/>'
    '<path d="M88 150 C86 175 96 196 112 202" stroke="#fff" stroke-opacity=".6" stroke-width="8" stroke-linecap="round" fill="none"/>'
    '<path d="M128 64 L128 22 M118 64 L96 30 M138 64 L160 30" stroke="#3fa83a" stroke-width="6" stroke-linecap="round"/>'
    '<circle cx="128" cy="18" r="14" fill="#ef6a55"/><circle cx="94" cy="26" r="12" fill="#ffd54a"/><circle cx="162" cy="26" r="12" fill="#ff9ccb"/>')
# vork
CUSTOM['vork'] = svg2(SHADOW + '<path d="M84 20 L84 84 C84 108 108 112 108 128 L108 224 C108 232 148 232 148 224 L148 128 C148 112 172 108 172 84 L172 20 L156 20 L156 80 L136 80 L136 20 L120 20 L120 80 L100 80 L100 20 Z" fill="url(#mt)" stroke="#5f6c78" stroke-width="5" stroke-linejoin="round"/>')
# glas
CUSTOM['glas'] = svg2(SHADOW + '<path d="M70 40 L186 40 L172 212 C171 222 85 222 84 212 Z" fill="#dff1fb" fill-opacity=".55" stroke="#7fb4d6" stroke-width="6" stroke-linejoin="round"/>'
    '<path d="M78 108 L178 108 L172 208 C170 216 86 216 84 208 Z" fill="#6cc0f0" fill-opacity=".8"/><path d="M90 56 L98 190" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".7"/>')
# gras
blades = ''.join(f'<path d="M{x} 200 C {x+dx1} 150 {x+dx2} 110 {x+dx3} {top}" stroke="#2f8f2b" stroke-width="16" stroke-linecap="round" fill="none"/>' for x, dx1, dx2, dx3, top in
                 [(70, -10, -22, -34, 80), (100, 6, 10, 18, 56), (128, -4, 6, 4, 40), (156, 6, 18, 30, 62), (186, 10, 26, 44, 86), (112, -14, -30, -44, 110), (146, 14, 30, 46, 104)])
CUSTOM['gras'] = svg2(SHADOW + '<ellipse cx="128" cy="206" rx="96" ry="22" fill="#7b4a26"/>' + blades + '<ellipse cx="128" cy="200" rx="90" ry="14" fill="url(#gr)"/>')
# kruk
CUSTOM['kruk'] = svg2(SHADOW + '<path d="M82 110 L56 216 M174 110 L200 216 M128 118 L128 220" stroke="#7b4a26" stroke-width="16" stroke-linecap="round"/>'
    '<ellipse cx="128" cy="96" rx="82" ry="30" fill="#8c5a30"/><path d="M46 96 L46 112 C46 130 210 130 210 112 L210 96 Z" fill="#7b4a26"/><ellipse cx="128" cy="92" rx="82" ry="28" fill="#c58d57" stroke="#7b4a26" stroke-width="4"/><ellipse cx="108" cy="86" rx="38" ry="10" fill="#e3b985" opacity=".7"/>')
# blok: toy block
CUSTOM['blok'] = svg2(SHADOW + '<path d="M128 40 L212 84 L212 172 L128 216 L44 172 L44 84 Z" fill="#e0523f" stroke="#8c2a20" stroke-width="5" stroke-linejoin="round"/>'
    '<path d="M128 40 L212 84 L128 128 L44 84 Z" fill="#ff8a70" stroke="#8c2a20" stroke-width="5" stroke-linejoin="round"/>'
    '<path d="M128 128 L128 216 L44 172 L44 84 Z" fill="#c63e2d" stroke="#8c2a20" stroke-width="5" stroke-linejoin="round"/>'
    '<circle cx="128" cy="84" r="13" fill="#ffd54a"/><circle cx="86" cy="150" r="12" fill="#ffd54a"/>')
# kist: treasure chest
CUSTOM['kist'] = svg2(SHADOW + '<rect x="38" y="112" width="180" height="100" rx="10" fill="#a8683a" stroke="#6b3d1c" stroke-width="5"/>'
    '<path d="M38 112 C38 54 218 54 218 112 Z" fill="#c58a52" stroke="#6b3d1c" stroke-width="5"/>'
    '<rect x="38" y="104" width="180" height="16" fill="#f0b43c" stroke="#9a6a14" stroke-width="4"/><rect x="108" y="96" width="40" height="52" rx="8" fill="#ffd54a" stroke="#9a6a14" stroke-width="4"/><circle cx="128" cy="120" r="7" fill="#7a4a10"/>'
    '<path d="M62 130 L62 204 M194 130 L194 204" stroke="#6b3d1c" stroke-width="8" opacity=".5"/>')
# mok
CUSTOM['mok'] = svg2(SHADOW + '<path d="M186 96 C240 90 240 168 186 164" stroke="#2f78c4" stroke-width="18" fill="none" stroke-linecap="round"/>'
    '<path d="M54 62 L190 62 L180 198 C178 216 66 216 64 198 Z" fill="url(#bl)" stroke="#1f5a9c" stroke-width="5" stroke-linejoin="round"/>'
    '<ellipse cx="122" cy="62" rx="68" ry="14" fill="#fff4dc" stroke="#1f5a9c" stroke-width="5"/><ellipse cx="122" cy="64" rx="56" ry="9" fill="#a8683a"/>'
    '<path d="M76 90 L82 176" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".6"/>')
# rok: skirt
CUSTOM['rok'] = svg2(SHADOW + '<path d="M84 50 L172 50 L228 206 C190 226 66 226 28 206 Z" fill="url(#pk)" stroke="#b83a72" stroke-width="5" stroke-linejoin="round"/>'
    '<rect x="80" y="40" width="96" height="26" rx="10" fill="#ff7db8" stroke="#b83a72" stroke-width="5"/>'
    '<path d="M104 70 L84 208 M128 70 L128 214 M152 70 L172 208" stroke="#fff" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/>'
    '<circle cx="128" cy="53" r="8" fill="#ffd54a"/>')
# schep: spade
CUSTOM['schep'] = svg2(SHADOW + '<rect x="116" y="22" width="24" height="96" rx="10" fill="#c58d57" stroke="#7b4a26" stroke-width="5"/>'
    '<path d="M96 20 L160 20" stroke="#7b4a26" stroke-width="14" stroke-linecap="round"/>'
    '<path d="M70 118 L186 118 C186 176 160 222 128 232 C96 222 70 176 70 118 Z" fill="url(#mt)" stroke="#5f6c78" stroke-width="5" stroke-linejoin="round"/>'
    '<path d="M92 132 C92 170 104 200 120 214" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7" fill="none"/>')
# hek: fence
CUSTOM['hek'] = svg2(SHADOW + '<rect x="14" y="108" width="228" height="22" rx="6" fill="#d8a45b" stroke="#8a5a1e" stroke-width="4"/><rect x="14" y="160" width="228" height="22" rx="6" fill="#d8a45b" stroke="#8a5a1e" stroke-width="4"/>'
    + ''.join(f'<path d="M{x} 214 L{x} 66 L{x+19} 44 L{x+38} 66 L{x+38} 214 Z" fill="#f4e3c0" stroke="#8a5a1e" stroke-width="5" stroke-linejoin="round"/>' for x in (24, 108, 192 - 0)) if False else
    SHADOW + '<rect x="14" y="108" width="228" height="22" rx="6" fill="#d8a45b" stroke="#8a5a1e" stroke-width="4"/><rect x="14" y="160" width="228" height="22" rx="6" fill="#d8a45b" stroke="#8a5a1e" stroke-width="4"/>'
    + ''.join(f'<path d="M{x} 214 L{x} 70 L{x+17} 48 L{x+34} 70 L{x+34} 214 Z" fill="#fbefd2" stroke="#8a5a1e" stroke-width="5" stroke-linejoin="round"/>' for x in (22, 78, 134, 190)))
# tol: spinning top
CUSTOM['tol'] = svg2(SHADOW + '<rect x="120" y="22" width="16" height="40" rx="6" fill="#7b4a26"/><path d="M128 60 C 200 60 226 110 190 150 C 168 176 148 196 128 228 C 108 196 88 176 66 150 C 30 110 56 60 128 60 Z" fill="#f0a928" stroke="#9a6a14" stroke-width="5" stroke-linejoin="round"/>'
    '<path d="M52 112 C 100 136 156 136 204 112" stroke="#e0523f" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M70 150 C 110 166 146 166 186 150" stroke="#2f78c4" stroke-width="14" fill="none" stroke-linecap="round"/>'
    '<path d="M78 84 C 90 74 104 70 118 68" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".7" fill="none"/>')

# muts: knitted hat with pompom
CUSTOM['muts'] = svg2(SHADOW + '<path d="M44 172 C44 80 80 50 128 50 C176 50 212 80 212 172 Z" fill="url(#rd)" stroke="#8c2a20" stroke-width="5"/>'
    '<rect x="36" y="162" width="184" height="46" rx="20" fill="#f4ece0" stroke="#b9a98f" stroke-width="5"/>'
    + ''.join(f'<path d="M{x} 166 L{x} 204" stroke="#d6c7ae" stroke-width="5" stroke-linecap="round"/>' for x in range(64, 200, 24))
    + '<circle cx="128" cy="38" r="26" fill="#f4ece0" stroke="#b9a98f" stroke-width="5"/><path d="M80 120 C 110 100 150 100 180 120" stroke="#fff" stroke-opacity=".4" stroke-width="8" fill="none" stroke-linecap="round"/>')
# kast: wardrobe
CUSTOM['kast'] = svg2(SHADOW + '<rect x="44" y="24" width="168" height="196" rx="12" fill="#c58d57" stroke="#7b4a26" stroke-width="5"/>'
    '<rect x="56" y="38" width="68" height="168" rx="6" fill="#d9a46c" stroke="#7b4a26" stroke-width="4"/><rect x="132" y="38" width="68" height="168" rx="6" fill="#d9a46c" stroke="#7b4a26" stroke-width="4"/>'
    '<circle cx="112" cy="124" r="7" fill="#ffd54a" stroke="#9a6a14" stroke-width="3"/><circle cx="144" cy="124" r="7" fill="#ffd54a" stroke="#9a6a14" stroke-width="3"/>'
    '<rect x="64" y="46" width="52" height="60" rx="4" fill="#eac590"/><rect x="140" y="46" width="52" height="60" rx="4" fill="#eac590"/>')
# riem: belt
CUSTOM['riem'] = svg2(SHADOW + '<path d="M20 112 C 20 100 30 96 40 96 L216 96 C 226 96 236 100 236 112 L236 144 C 236 156 226 160 216 160 L40 160 C 30 160 20 156 20 144 Z" fill="url(#br)" stroke="#5a3318" stroke-width="5"/>'
    '<rect x="88" y="78" width="80" height="100" rx="14" fill="none" stroke="#c3ccd4" stroke-width="14"/><rect x="88" y="78" width="80" height="100" rx="14" fill="none" stroke="#8e9aa6" stroke-width="4"/>'
    '<rect x="150" y="116" width="54" height="24" rx="6" fill="#c58d57" opacity="0"/>' + ''.join(f'<circle cx="{x}" cy="128" r="6" fill="#4a2a10"/>' for x in (190, 210, 54, 34, 70)))
# gum: eraser
CUSTOM['gum'] = svg2(SHADOW + '<g transform="rotate(-18 128 128)"><rect x="36" y="86" width="184" height="84" rx="16" fill="#ff9ccb" stroke="#b83a72" stroke-width="5"/>'
    '<rect x="88" y="86" width="100" height="84" fill="#2f78c4" stroke="#1f5a9c" stroke-width="5"/><rect x="48" y="96" width="30" height="12" rx="6" fill="#fff" opacity=".6"/></g>')
# xylofoon
bars = ''.join(f'<rect x="{x}" y="{y}" width="30" height="{h}" rx="8" fill="{c}" stroke="#00000030" stroke-width="3"/>' for x, y, h, c in
               [(30, 70, 120, '#ef6a55'), (66, 78, 108, '#f0a928'), (102, 86, 96, '#ffd54a'), (138, 94, 84, '#6bd05a'), (174, 102, 72, '#4aa8e8')])
CUSTOM['xylofoon'] = svg2(SHADOW + '<path d="M20 70 L220 118 M20 194 L220 150" stroke="#7b4a26" stroke-width="14" stroke-linecap="round" opacity="0"/>'
    '<rect x="20" y="64" width="208" height="14" rx="6" fill="#a8683a"/><rect x="40" y="188" width="170" height="14" rx="6" fill="#a8683a"/>' + bars
    + '<path d="M196 30 L150 118" stroke="#c58d57" stroke-width="8" stroke-linecap="round"/><circle cx="198" cy="26" r="14" fill="#ef6a55"/><path d="M226 40 L190 126" stroke="#c58d57" stroke-width="8" stroke-linecap="round"/><circle cx="228" cy="36" r="14" fill="#2f78c4"/>')
# schommel
CUSTOM['schommel'] = svg2(SHADOW + '<path d="M28 224 L84 28 L172 28 L228 224" stroke="#7b4a26" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    '<rect x="70" y="20" width="116" height="16" rx="8" fill="#a8683a" stroke="#7b4a26" stroke-width="4"/>'
    '<path d="M104 36 L104 160 M152 36 L152 160" stroke="#c3ccd4" stroke-width="6"/><rect x="88" y="158" width="80" height="18" rx="8" fill="#ef6a55" stroke="#8c2a20" stroke-width="4"/>')
# pop: rag doll
CUSTOM['pop'] = svg2(SHADOW + '<path d="M96 120 L160 120 L196 214 L60 214 Z" fill="url(#bl)" stroke="#1f5a9c" stroke-width="5" stroke-linejoin="round"/>'
    '<path d="M96 126 L52 160 M160 126 L204 160" stroke="#f3c9a0" stroke-width="16" stroke-linecap="round"/>'
    '<circle cx="128" cy="84" r="46" fill="#ffe0bd" stroke="#c99a6c" stroke-width="4"/><path d="M82 78 C 84 30 172 30 174 78 C 160 52 100 52 82 78 Z" fill="#b8681e" stroke="#7b4a10" stroke-width="4"/>'
    '<circle cx="110" cy="92" r="6" fill="#3a2a1a"/><circle cx="146" cy="92" r="6" fill="#3a2a1a"/><path d="M112 108 Q128 120 144 108" stroke="#c9453a" stroke-width="5" fill="none" stroke-linecap="round"/>'
    '<circle cx="98" cy="104" r="8" fill="#ff9ccb" opacity=".7"/><circle cx="158" cy="104" r="8" fill="#ff9ccb" opacity=".7"/>'
    '<circle cx="80" cy="56" r="12" fill="#ef6a55"/><circle cx="176" cy="56" r="12" fill="#ef6a55"/>')

# doek: folded blue cloth
CUSTOM['doek'] = svg2(SHADOW + '<path d="M26 84 C 70 60 110 100 150 80 C 190 62 214 76 232 70 L 226 176 C 204 188 170 170 130 190 C 92 208 56 190 22 202 Z" fill="url(#bl)" stroke="#1f5a9c" stroke-width="5" stroke-linejoin="round"/>'
    + ''.join(f'<path d="M{x} {y} l 0 0" stroke="#fff" stroke-width="1"/>' for x, y in [(0, 0)])
    + '<path d="M60 76 L52 196 M110 90 L104 202 M160 84 L156 182 M206 72 L200 182" stroke="#fff" stroke-opacity=".35" stroke-width="10"/>'
    '<path d="M30 112 C 80 90 120 128 160 110 C 190 98 212 106 228 100 M26 150 C 76 130 118 168 158 150 C 190 138 212 146 224 140" stroke="#fff" stroke-opacity=".35" stroke-width="10" fill="none"/>')
# dwerg: garden gnome
CUSTOM['dwerg'] = svg2(SHADOW + '<path d="M70 214 C 66 160 90 128 128 128 C 166 128 190 160 186 214 Z" fill="url(#bl)" stroke="#1f5a9c" stroke-width="5"/>'
    '<rect x="108" y="170" width="40" height="14" rx="6" fill="#7b4a26"/><ellipse cx="96" cy="216" rx="24" ry="10" fill="#5a3318"/><ellipse cx="160" cy="216" rx="24" ry="10" fill="#5a3318"/>'
    '<path d="M72 112 C 96 60 112 36 134 12 C 156 40 170 80 186 112 Z" fill="url(#rd)" stroke="#8c2a20" stroke-width="5" stroke-linejoin="round"/>'
    '<path d="M86 104 C 90 92 166 92 170 104 L 172 118 C 140 130 116 130 84 118 Z" fill="#f3c9a0" stroke="#c99a6c" stroke-width="4"/>'
    '<path d="M82 112 C 70 160 96 190 128 196 C 160 190 186 160 174 112 C 160 140 96 140 82 112 Z" fill="#fff" stroke="#c3ccd4" stroke-width="5"/>'
    '<circle cx="128" cy="132" r="14" fill="#f0a77b" stroke="#c9764c" stroke-width="3"/><circle cx="108" cy="116" r="5" fill="#3a2a1a"/><circle cx="148" cy="116" r="5" fill="#3a2a1a"/>')
# lucht: sky with clouds
def cloud(x, y, k):
    return (f'<g transform="translate({x} {y}) scale({k})"><circle cx="0" cy="0" r="26" fill="#fff"/><circle cx="30" cy="-10" r="32" fill="#fff"/><circle cx="64" cy="2" r="24" fill="#fff"/>'
            '<rect x="-24" y="0" width="112" height="26" rx="13" fill="#fff"/><path d="M-20 22 L84 22" stroke="#cfe3f5" stroke-width="6" stroke-linecap="round"/></g>')
CUSTOM['lucht'] = svg('<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4aa3ec"/><stop offset="1" stop-color="#b7e0fa"/></linearGradient></defs>'
    '<rect x="12" y="12" width="232" height="232" rx="34" fill="url(#sk)"/>' + cloud(56, 96, 1.0) + cloud(120, 170, .9) + cloud(150, 70, .6))
# mol: mole
CUSTOM['mol'] = svg2(SHADOW + '<ellipse cx="128" cy="212" rx="104" ry="26" fill="#7b4a26"/><ellipse cx="128" cy="204" rx="92" ry="18" fill="#a8683a"/>'
    '<path d="M60 206 C 50 120 80 70 128 70 C 176 70 206 120 196 206 Z" fill="#6b5a66" stroke="#3f3340" stroke-width="5"/>'
    '<ellipse cx="128" cy="116" rx="40" ry="34" fill="#7d6a78"/><ellipse cx="128" cy="128" rx="16" ry="12" fill="#ff9ccb" stroke="#c9588e" stroke-width="3"/>'
    '<circle cx="106" cy="98" r="5" fill="#111"/><circle cx="150" cy="98" r="5" fill="#111"/>'
    '<ellipse cx="68" cy="176" rx="22" ry="14" fill="#ffb8d6" stroke="#c9588e" stroke-width="3"/><ellipse cx="188" cy="176" rx="22" ry="14" fill="#ffb8d6" stroke="#c9588e" stroke-width="3"/>'
    '<path d="M54 172 L50 164 M62 168 L60 160 M74 168 L76 160 M182 168 L180 160 M194 168 L196 160 M202 172 L206 164" stroke="#c9588e" stroke-width="3" stroke-linecap="round"/>')
# straat: road with houses
CUSTOM['straat'] = svg('<rect x="12" y="12" width="232" height="232" rx="34" fill="#bfe6fb"/><rect x="12" y="128" width="232" height="116" rx="0" fill="#7fcf6a"/>'
    '<path d="M12 196 L12 244 L244 244 L244 196 Z" fill="#7fcf6a"/>'
    '<path d="M104 128 L152 128 L236 244 L20 244 Z" fill="#7b8794" stroke="#56606b" stroke-width="4" stroke-linejoin="round"/>'
    '<path d="M128 138 L128 152 M128 164 L128 186 M128 200 L128 232" stroke="#fff" stroke-width="8" stroke-linecap="round"/>'
    '<rect x="28" y="70" width="58" height="60" fill="#f0a77b" stroke="#8a4a2c" stroke-width="4"/><path d="M22 74 L57 42 L92 74 Z" fill="#e0523f" stroke="#8c2a20" stroke-width="4" stroke-linejoin="round"/><rect x="48" y="96" width="18" height="34" fill="#7b4a26"/>'
    '<rect x="170" y="62" width="62" height="68" fill="#ffe27a" stroke="#9a6a14" stroke-width="4"/><path d="M164 66 L201 32 L238 66 Z" fill="#2f78c4" stroke="#1f5a9c" stroke-width="4" stroke-linejoin="round"/><rect x="192" y="96" width="18" height="34" fill="#7b4a26"/>')
# yoghurt: bowl with yoghurt and strawberry
CUSTOM['yoghurt'] = svg2(SHADOW + '<path d="M30 112 L226 112 C 226 190 188 220 128 220 C 68 220 30 190 30 112 Z" fill="url(#bl)" stroke="#1f5a9c" stroke-width="5"/>'
    '<ellipse cx="128" cy="112" rx="98" ry="22" fill="#fffaf0" stroke="#1f5a9c" stroke-width="5"/><ellipse cx="128" cy="108" rx="78" ry="14" fill="#fff"/>'
    '<path d="M128 124 C 100 100 106 70 128 66 C 150 70 156 100 128 124 Z" fill="#ef4a5a" stroke="#a82638" stroke-width="4"/><path d="M118 66 L128 52 L138 66" fill="#3fa83a" stroke="#2f7d2c" stroke-width="4" stroke-linejoin="round"/>'
    '<path d="M54 150 C 56 180 70 196 92 204" stroke="#fff" stroke-opacity=".6" stroke-width="8" stroke-linecap="round" fill="none"/>')
# zand: heap of sand
CUSTOM['zand'] = svg2(SHADOW + '<path d="M16 216 C 40 190 78 110 128 64 C 178 110 216 190 240 216 C 200 232 56 232 16 216 Z" fill="url(#sd)" stroke="#b58a3a" stroke-width="5" stroke-linejoin="round"/>'
    + ''.join(f'<circle cx="{x}" cy="{y}" r="4" fill="#b58a3a" opacity=".6"/>' for x, y in [(120, 120), (140, 150), (100, 170), (170, 180), (70, 200), (190, 206), (128, 196), (150, 104), (112, 90)])
    + '<path d="M104 94 C 118 80 130 72 140 70" stroke="#fff" stroke-opacity=".5" stroke-width="7" stroke-linecap="round" fill="none"/>')

# voet: bare foot, top view
CUSTOM['voet'] = svg2(SHADOW + '<path d="M96 40 C 60 50 56 110 80 150 C 90 168 92 190 100 206 C 112 232 160 232 168 206 C 176 186 176 168 178 140 C 182 90 160 30 96 40 Z" fill="#ffd7b0" stroke="#d49a66" stroke-width="5"/>'
    + ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="#ffe2c4" stroke="#d49a66" stroke-width="4"/>' for x, y, rx, ry in [(100, 34, 24, 22), (146, 40, 17, 17), (170, 62, 14, 14), (184, 88, 12, 12), (190, 112, 10, 10)][:0])
    + ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#ffe2c4" stroke="#d49a66" stroke-width="4"/>' for x, y, r in [(92, 34, 22), (134, 28, 16), (166, 40, 14), (186, 62, 13), (196, 88, 11)])
    + '<path d="M96 64 C 84 100 90 132 104 156" stroke="#fff" stroke-opacity=".55" stroke-width="9" stroke-linecap="round" fill="none"/>')


def fetch(name):
    """download the 3D png for a Fluent emoji name; returns local path"""
    key = name.lower().replace(' ', '_')
    dst = os.path.join(FL, key + '.png')
    if os.path.exists(dst):
        return dst
    idx = json.load(open(os.path.join(CACHE, 'paths3d.json'))) if False else None
    for p in PATHS.get(name.lower(), []):
        url = BASE + urllib.parse.quote(p)
        try:
            data = urllib.request.urlopen(url, timeout=60).read()
        except Exception as e:
            continue
        open(dst, 'wb').write(data)
        return dst
    raise RuntimeError('no file for ' + name)


def load_paths():
    t = json.load(open(os.path.join(CACHE, 'tree.json')))
    out = {}
    for x in t['tree']:
        p = x['path']
        if '/3D/' in p and p.endswith('.png'):
            n = p.split('/')[1].lower()
            out.setdefault(n, []).append(p)
    for n in out:
        out[n].sort(key=lambda s: ('Default' not in s))  # yellow Default file first
    return out


def to_webp(img, dst):
    img = img.convert('RGBA')
    bb = img.getbbox()
    if bb:
        img = img.crop(bb)
    w, h = img.size
    s = SIZE / max(w, h) * 0.96
    img = img.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    canvas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(img, ((SIZE - img.width) // 2, (SIZE - img.height) // 2), img)
    canvas.save(dst, 'WEBP', quality=82, method=4)
    return canvas


def render_svg(s):
    import resvg_py
    data = bytes(resvg_py.svg_to_bytes(svg_string=s, width=SIZE * 2, height=SIZE * 2))
    return Image.open(io.BytesIO(data))


def bos_image():
    a = Image.open(fetch('Evergreen tree')).convert('RGBA')
    b = Image.open(fetch('Deciduous tree')).convert('RGBA')
    W = 640
    c = Image.new('RGBA', (W, 400), (0, 0, 0, 0))
    def put(im, x, y, h):
        im = im.crop(im.getbbox()); s = h / im.height
        im = im.resize((round(im.width * s), h), Image.LANCZOS)
        c.paste(im, (x, y - h), im)
    put(a, 30, 330, 250); put(b, 400, 330, 250); put(b, 130, 395, 330); put(a, 330, 400, 340); put(a, 230, 340, 200)
    return c


def main():
    global PATHS
    PATHS = load_paths()
    os.makedirs(FL, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    pm = json.load(open(os.path.join(HERE, 'wordsrc', 'picmap.json')))
    need = sorted({v for v in pm.values() if not v.startswith('@')} | {'Evergreen tree', 'Deciduous tree'})
    with cf.ThreadPoolExecutor(16) as ex:
        list(ex.map(fetch, need))
    n = 0
    for slug, name in pm.items():
        dst = os.path.join(OUT, slug + '.webp')
        if name.startswith('@'):
            if slug == 'bos':
                to_webp(bos_image(), dst)
            else:
                to_webp(render_svg(CUSTOM[slug]), dst)
        else:
            to_webp(Image.open(fetch(name)), dst)
        n += 1
    stale = os.path.join(CACHE, 'stale'); os.makedirs(stale, exist_ok=True)
    for fn in os.listdir(OUT):
        if fn.endswith('.webp') and fn[:-5] not in pm and fn[:-5] not in KEEP:
            os.replace(os.path.join(OUT, fn), os.path.join(stale, fn))
    print('pictures written', n)
    if '--contact' in sys.argv:
        contact(pm)


def contact(pm, per=48, cols=8):
    words = json.load(open(os.path.join(ROOT, 'content', 'words.json'), encoding='utf-8'))
    cdir = os.path.join(CACHE, 'contact'); os.makedirs(cdir, exist_ok=True)
    font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 18)
    cell = 150
    for si in range(0, len(words), per):
        chunk = words[si:si + per]
        rows = (len(chunk) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * cell, rows * (cell + 28)), 'white')
        d = ImageDraw.Draw(sheet)
        for i, w in enumerate(chunk):
            x, y = (i % cols) * cell, (i // cols) * (cell + 28)
            im = Image.open(os.path.join(OUT, w['pic'] + '.webp')).convert('RGBA').resize((cell - 10, cell - 10))
            sheet.paste(im, (x + 5, y + 2), im)
            d.text((x + 4, y + cell), w['w'][:18], fill='black', font=font)
        sheet.save(os.path.join(cdir, f'sheet{si // per + 1:02d}.png'))
    print('contact sheets in', cdir)


if __name__ == '__main__':
    main()
