#!/usr/bin/env python3
"""Content lint for Regenboogland. Run: python -I tools/content_lint.py   (exit 1 on errors)

Checks words.json, words-extra.json, wordgroups.json, credits.json and, when present, sentences.json, books/*.json,
songs/*.json, voice-lines.json, voice-lines/*.json, curriculum*.json: shapes, g/syl joins, groups, pictures,
decodability, duplicate ids, same-picture conflicts, coverage per grapheme.
"""
import json, os, re, sys, glob, collections

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import build_words as bw  # grapheme tables and splitter (same repo)

C = os.path.join(ROOT, 'content')
IMG = os.path.join(ROOT, 'web', 'public', 'assets', 'img')
SIGHT = {'de', 'het', 'een', 'en', 'is', 'ik', 'in', 'op', 'van', 'zij', 'hij', 'wij', 'je'}
NAMES = {'mila', 'sparky'}
errors, warns = [], []


def err(m): errors.append(m)
def warn(m): warns.append(m)


def jload(p, required=True):
    if not os.path.exists(p):
        if required: err('missing file ' + os.path.relpath(p, ROOT))
        return None
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception as e:
        err(f'{os.path.relpath(p, ROOT)}: invalid JSON ({e})'); return None


def check_word(e, pictured, where):
    w = e.get('w')
    if not isinstance(w, str) or not w:
        err(f'{where}: no w'); return
    g, syl = e.get('g'), e.get('syl')
    if not isinstance(g, list) or ''.join(g or []) != w:
        err(f'{w}: g does not join to w')
    if not isinstance(syl, list) or ''.join(syl or []) != w:
        err(f'{w}: syl does not join to w')
    if isinstance(g, list):
        for x in g:
            if x not in bw.G2GROUP and x not in 'abcdefghijklmnopqrstuvwxyzëéï':
                err(f'{w}: odd grapheme {x!r}')
        try:
            grp = max(bw.G2GROUP.get(x, 8) for x in g)
            if e.get('group') != grp:
                err(f'{w}: group {e.get("group")} but graphemes need {grp}')
        except Exception:
            pass
    if e.get('art') not in ('de', 'het', None):
        err(f'{w}: art {e.get("art")!r}')
    if e.get('pos') == 'noun' and e.get('art') is None:
        err(f'{w}: noun without article')
    for k in ('rhyme', 'first', 'last'):
        if not isinstance(e.get(k), str) or not e.get(k):
            err(f'{w}: no {k}')
    if not e.get('theme'):
        err(f'{w}: no theme')
    if pictured:
        pic = e.get('pic')
        if not pic or not os.path.exists(os.path.join(IMG, pic + '.webp')):
            err(f'{w}: picture {pic!r} missing')
        elif os.path.getsize(os.path.join(IMG, pic + '.webp')) > 60000:
            warn(f'{w}: picture over 60 KB')
    else:
        if 'pic' in e: err(f'{w}: extra word has pic')


def tokens(text):
    return [t.lower() for t in re.findall(r"[A-Za-zÀ-ÿ]+(?:'[a-z]+)?", text)]


def decodable(tok, group, bank):
    if tok in SIGHT or tok in NAMES:
        return True
    e = bank.get(tok)
    g = e['g'] if e else bw.split_syl(tok)
    need = max(bw.G2GROUP.get(x, 8) for x in g) if not e or 'g' in e else 0
    if e and e.get('sight'):
        return e['group'] <= group
    return need <= group


def check_text(label, text, group, bank):
    for t in tokens(text):
        t0 = t.replace("'", '')
        if not decodable(t0, group, bank):
            err(f'{label}: "{t}" not decodable at group {group}')


def main():
    words = jload(os.path.join(C, 'words.json')) or []
    extra = jload(os.path.join(C, 'words-extra.json')) or []
    wg = jload(os.path.join(C, 'wordgroups.json')) or {}
    cred = jload(os.path.join(C, 'credits.json'))
    bank = {}
    ids = collections.Counter(e.get('w') for e in words + extra)
    for w, n in ids.items():
        if n > 1: err(f'duplicate word {w}')
    for e in words:
        check_word(e, True, 'words.json'); bank[e['w']] = e
    for e in extra:
        check_word(e, False, 'words-extra.json'); bank.setdefault(e['w'], e)
    # counts
    if len(words) < 650: err(f'only {len(words)} pictured words (need 650)')
    if len(extra) < 350: err(f'only {len(extra)} extra words (need 350)')
    # same picture and alt
    bypic = collections.defaultdict(list)
    for e in words:
        bypic[e['pic']].append(e)
        for a in e.get('alt', []):
            if a == e['w']: err(f'{e["w"]}: alt contains itself')
    for pic, es in bypic.items():
        if len(es) > 1:
            for a in es:
                for b in es:
                    if a is not b and b['w'] not in a.get('alt', []):
                        err(f'picture {pic}: {a["w"]} and {b["w"]} share it but alt of {a["w"]} lacks {b["w"]}')
    # identical sounds (homophones) among pictured
    snd = collections.defaultdict(list)
    for e in words:
        k = ''.join(bw.SOUND.get(x, x) for x in e['g'][:-1]) + bw.sound(e['g'][-1], True)
        snd[k].append(e)
    for k, es in snd.items():
        if len(es) > 1 and len({x['pic'] for x in es}) > 1:
            for a in es:
                for b in es:
                    if a['w'] < b['w'] and b['w'] not in a.get('alt', []):
                        warn(f'same sound, different pictures: {a["w"]} / {b["w"]} (add alt?)')
    # first sounds
    fs = collections.Counter(e['first'] for e in words)
    if len(fs) < 25: err(f'only {len(fs)} distinct first sounds')
    big = [k for k, n in fs.items() if n >= 3]
    if len(big) < 20: err(f'only {len(big)} first sounds with 3+ pictured words')
    # groups file
    if wg:
        for k in ('rhymes', 'themes', 'opposites', 'oddOneOut', 'minimalPairs', 'plurals', 'diminutives'):
            if k not in wg: err(f'wordgroups.json lacks {k}')
        if len(wg.get('themes', [])) < 16: err('fewer than 16 themes')
        if len(wg.get('opposites', [])) < 40: err(f'only {len(wg.get("opposites", []))} opposite pairs (need 40)')
        for r in wg.get('rhymes', []):
            for w in r['words']:
                if w not in bank: err(f'rhyme {r["key"]}: unknown word {w}')
        for r in wg.get('opposites', []):
            for w in (r['a'], r['b']):
                if w not in bank or 'pic' not in bank[w]: err(f'opposite {r}: {w} has no picture')
        for r in wg.get('minimalPairs', []):
            for w in (r['a'], r['b']):
                if w not in bank: err(f'minimal pair {r}: unknown {w}')
        for c in wg.get('oddOneOut', []):
            if len(c['words']) < 5: warn(f'odd-one-out {c["id"]}: only {len(c["words"])} words')
            for w in c['words']:
                if w not in bank: err(f'oddOneOut {c["id"]}: unknown {w}')
        sixplus = sum(1 for r in wg.get('rhymes', []) if r['n'] >= 6)
        if sixplus < 15: err(f'only {sixplus} rhyme families with 6+ words')
    # credits
    if cred is not None:
        if not isinstance(cred, (list, dict)) or not cred: err('credits.json empty')
    # sentences, books, songs, voice lines, curriculum
    s = jload(os.path.join(C, 'sentences.json'), False)
    if s is not None:
        seen = set()
        for x in s:
            for k in ('id', 't', 'group'):
                if k not in x: err(f'sentence {x.get("id")}: lacks {k}')
            if x.get('id') in seen: err(f'duplicate sentence id {x.get("id")}')
            seen.add(x.get('id'))
            check_text('sentence ' + str(x.get('id')), x.get('t', ''), x.get('group', 0), bank)
            for p in [x.get('pic')] + x.get('wrongPics', []):
                if p and not os.path.exists(os.path.join(IMG, p + '.webp')): err(f'sentence {x.get("id")}: picture {p} missing')
    bids = set()
    for p in sorted(glob.glob(os.path.join(C, 'books', '*.json'))):
        b = jload(p)
        if not b: continue
        if b.get('id') in bids: err(f'duplicate book id {b.get("id")}')
        bids.add(b.get('id'))
        for k in ('id', 'title', 'group', 'cover', 'pages'):
            if k not in b: err(f'book {p}: lacks {k}')
        for i, pg in enumerate(b.get('pages', [])):
            check_text(f'book {b.get("id")} p{i + 1}', pg.get('t', ''), b.get('group', 0), bank)
            for q in pg.get('pics', []):
                if not os.path.exists(os.path.join(IMG, q + '.webp')): err(f'book {b.get("id")} p{i + 1}: picture {q} missing')
        for q in b.get('questions', []):
            for pp in [q.get('right')] + q.get('wrong', []):
                if not os.path.exists(os.path.join(IMG, str(pp) + '.webp')): err(f'book {b.get("id")}: question picture {pp} missing')
        if b.get('cover') and not os.path.exists(os.path.join(IMG, b['cover'] + '.webp')): err(f'book {b.get("id")}: cover missing')
    sids = set()
    for p in sorted(glob.glob(os.path.join(C, 'songs', '*.json'))):
        sg = jload(p)
        if not sg: continue
        for k in ('id', 'title', 'bpm', 'beats', 'level', 'key', 'source', 'notes'):
            if k not in sg: err(f'song {p}: lacks {k}')
        if sg.get('id') in sids: err(f'duplicate song id {sg.get("id")}')
        sids.add(sg.get('id'))
        for n in sg.get('notes', []):
            if 'm' not in n or 'd' not in n: err(f'song {sg.get("id")}: bad note {n}')
    vl = []
    for p in [os.path.join(C, 'voice-lines.json')] + sorted(glob.glob(os.path.join(C, 'voice-lines', '*.json'))):
        d = jload(p, False)
        if d: vl += d if isinstance(d, list) else d.get('lines', [])
    vseen = set()
    for x in vl:
        if 'id' not in x or 'text' not in x: err(f'voice line bad shape {x}'); continue
        if x['id'] in vseen: err(f'duplicate voice line {x["id"]}')
        vseen.add(x['id'])
        if not x['id'].startswith('name.') and re.search(r'\bMila\b', x['text']): err(f'voice line {x["id"]} contains the name')
    for p in glob.glob(os.path.join(C, 'curriculum*.json')):
        jload(p)
    # coverage
    cov = []
    allw = words + extra
    for n in range(0, 8):
        for gph in bw.GROUPS[n].split():
            pic = [e for e in words if gph in e['g']]
            reg = [e for e in allw if gph in e['g'] and not e.get('irr') and not e.get('sight') and e['group'] <= n]
            cov.append((n, gph, len(pic), len(reg)))
            if len(pic) < 12: warn(f'coverage: {gph} has {len(pic)} pictured words (< 12)')
            if len(reg) < 6: warn(f'coverage: {gph} has {len(reg)} regular words at group <= {n} (< 6)')
    print('group grapheme pictured regular')
    for n, gph, a, b in cov:
        print(f'{n:>5} {gph:>8} {a:>8}{"*" if a < 12 else " "} {b:>6}{"*" if b < 6 else " "}')
    print(f'pictured {len(words)}  extra {len(extra)}  first sounds {len(fs)}')
    for w in warns: print('WARN ', w)
    for e in errors: print('ERROR', e)
    print(f'{len(errors)} errors, {len(warns)} warnings')
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
