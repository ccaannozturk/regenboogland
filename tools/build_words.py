#!/usr/bin/env python3
"""Build content/words.json, words-extra.json and wordgroups.json from tools/wordsrc/*.txt.

Source line:  word|art|themes|fluent emoji name|opts
  word   hyphen = syllable break, ~ = break inside an ng/nk (one grapheme), * = stressed syllable (last one counts)
  art    de | het | x (none)
  opts   ; separated: irr, alt=a,b  pic=slug  r=rhyme  f=first  l=last  g=g1.g2  grp=n  pl=..  dim=..  nopl  nodim
         pos=noun|verb|adj|num|colour|other  sight  skip
Run:  python -I tools/build_words.py
"""
import json, os, re, sys, unicodedata, collections

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(HERE, 'wordsrc')
OUT = os.path.join(ROOT, 'content')

DIGRAPHS = ['sch', 'ch', 'ng', 'nk', 'aa', 'ee', 'oo', 'uu', 'oe', 'ij', 'eu', 'ie', 'ui', 'ei', 'ou', 'au']
GROUPS = {
    0: 'i k m s', 1: 'p aa r e v', 2: 'n t ee b oo', 3: 'd oe z ij h', 4: 'w o a u j',
    5: 'eu ie l ou uu', 6: 'g au ui f ei', 7: 'ch ng nk sch', 8: 'c q x y',
}
G2GROUP = {g: n for n, s in GROUPS.items() for g in s.split()}
G2GROUP['ï'] = 0
VOWELS = set('aeiouyï')
THEME_TITLES = {
    'dieren': 'Dieren', 'huisdieren': 'Huisdieren', 'boerderij': 'Boerderij', 'zee': 'Zee en water',
    'insecten': 'Kriebeldiertjes', 'vogels': 'Vogels', 'eten': 'Eten', 'drinken': 'Drinken', 'fruit': 'Fruit',
    'groente': 'Groente', 'lichaam': 'Lichaam', 'kleding': 'Kleren', 'huis': 'In huis', 'school': 'School',
    'speelgoed': 'Speelgoed', 'sport': 'Sport', 'voertuigen': 'Voertuigen', 'natuur': 'Natuur', 'weer': 'Weer',
    'planten': 'Planten en bloemen', 'gevoelens': 'Gevoelens', 'beroepen': 'Beroepen', 'muziek': 'Muziek',
    'feest': 'Feest', 'kleuren': 'Kleuren', 'getallen': 'Getallen', 'mensen': 'Mensen', 'gereedschap': 'Gereedschap',
    'plaatsen': 'Plaatsen', 'ruimte': 'Ruimte', 'vormen': 'Vormen', 'tijd': 'Tijd', 'acties': 'Doen',
    'sprookjes': 'Sprookjes', 'richtingen': 'Richtingen', 'woordjes': 'Woordjes', 'sight': 'Veelgebruikte woorden',
}


def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')


def split_syl(syl):
    out, i = [], 0
    while i < len(syl):
        for d in DIGRAPHS:
            if syl.startswith(d, i):
                out.append(d); i += len(d); break
        else:
            out.append(syl[i]); i += 1
    return out


def parse_word(spec):
    """returns text, syllables, graphemes, stress index"""
    parts = re.split(r'([-~])', spec)
    syls, seps = [], []
    for p in parts:
        if p in '-~' and p:
            seps.append(p)
        else:
            syls.append(p)
    stress = 0
    clean = []
    for i, s in enumerate(syls):
        if s.startswith('*'):
            stress = i; s = s[1:]
        clean.append(s)
    g = []
    for i, s in enumerate(clean):
        toks = split_syl(s)
        if i > 0 and seps[i - 1] == '~':
            assert g[-1] == 'n' and toks[0] in ('g', 'k'), spec
            g[-1] = 'n' + toks[0]; toks = toks[1:]
        g.extend(toks)
    return ''.join(clean), clean, g, stress


SOUND = {'ei': 'ij', 'au': 'ou', 'c': 'k', 'q': 'k', 'ï': 'i', 'y': 'ie'}
FINAL = {'d': 't', 'b': 'p', 'g': 'ch', 'z': 's', 'v': 'f'}


def rhyme_key(g, syls, stress):
    # graphemes from the vowel of the stressed syllable on
    start = sum(len(split_syl(s)) for s in syls[:stress])
    # account for ~ merges: recompute by counting letters
    pos = 0
    for gi, x in enumerate(g):
        if pos >= sum(len(s) for s in syls[:stress]):
            start = gi; break
        pos += len(x)
    toks = g[start:]
    while toks and toks[0] not in VOWELS and toks[0] not in ('aa', 'ee', 'oo', 'uu', 'oe', 'ij', 'eu', 'ie', 'ui', 'ei', 'ou', 'au'):
        toks = toks[1:]
    out = []
    for i, x in enumerate(toks):
        x = SOUND.get(x, x)
        if i == len(toks) - 1 and x in FINAL:
            x = FINAL[x]
        out.append(x)
    return ''.join(out)


def sound(x, final=False):
    x = SOUND.get(x, x)
    if final and x in FINAL:
        x = FINAL[x]
    return x


def is_vowel_g(x):
    return x in VOWELS or x in ('aa', 'ee', 'oo', 'uu', 'oe', 'ij', 'eu', 'ie', 'ui', 'ei', 'ou', 'au')


def auto_irr(w, g, syls, stress):
    if g[-1] in ('d', 'b') and len(g) > 1:
        return True
    if w.endswith('ig') or w.endswith('lijk') or w.endswith('ing') and len(syls) > 1 and stress != len(syls) - 1 and False:
        return True
    if any(x in ('c', 'q', 'x', 'y') for x in g):
        return True
    # open stressed syllable ending in a single vowel letter (long vowel spelled with one letter)
    pos = 0
    for si, s in enumerate(syls):
        n = len(split_syl(s))
        sg = g[pos:pos + n] if si == 0 else None
        pos += n
    # recompute syllable graphemes robustly
    i = 0
    for si, s in enumerate(syls):
        L = len(s); acc = 0; sg = []
        while acc < L and i < len(g):
            sg.append(g[i]); acc += len(g[i]); i += 1
        if acc > L:  # a ~ merged grapheme crosses the boundary: not a vowel issue
            continue
        if sg and sg[-1] in ('a', 'e', 'o', 'u') and (si == stress or si == len(syls) - 1 and len(syls) > 1):
            # last grapheme of the syllable is a single vowel: open syllable
            if si == stress or sg[-1] in ('a', 'o', 'u'):
                return True
    return False


def group_of(g):
    return max(G2GROUP[x] for x in g)


def parse_line(line, extra):
    f = line.rstrip('\n').split('|')
    if len(f) < 4:
        raise ValueError('bad line: ' + line)
    spec, art, themes, fluent = f[0], f[1], f[2], f[3]
    opts = f[4] if len(f) > 4 else ''
    o = {}
    for part in [p for p in opts.split(';') if p]:
        if '=' in part:
            k, v = part.split('=', 1); o[k] = v
        else:
            o[k := part] = True
    if o.get('skip'):
        return None
    w, syls, g, stress = parse_word(spec)
    if 'g' in o:
        g = o['g'].split('.')
        assert ''.join(g) == w, (w, g)
    assert ''.join(g) == w
    assert ''.join(syls) == w
    art = None if art in ('x', '', None) else art
    th = [t for t in themes.split(',') if t]
    irr = bool(o.get('irr')) or auto_irr(w, g, syls, stress)
    e = {
        'w': w, 'g': g, 'syl': syls,
        'art': art, 'theme': th,
        'group': int(o['grp']) if 'grp' in o else group_of(g),
        'rhyme': o.get('r') or rhyme_key(g, syls, stress),
        'first': o.get('f') or sound(g[0]),
        'last': o.get('l') or sound(g[-1], True),
    }
    if irr:
        e['irr'] = True
    pos = o.get('pos')
    if not pos:
        if art: pos = 'noun'
        elif 'acties' in th: pos = 'verb'
        elif 'kleuren' in th: pos = 'colour'
        elif 'getallen' in th: pos = 'num'
        elif 'gevoelens' in th: pos = 'adj'
        else: pos = 'other'
    e['pos'] = pos
    if not extra:
        e['pic'] = o.get('pic') or re.sub(r'[^a-z]', '', fold(w).lower())
        e['_fluent'] = fluent
    if 'alt' in o:
        e['alt'] = [a for a in o['alt'].split(',') if a and a != w]
    if o.get('sight'):
        e['sight'] = True
    e['_o'] = o
    e['_stress'] = stress
    return e


# ---------------------------------------------------------------- plural and diminutive
LONG_DOUBLE = {'aa': 'a', 'ee': 'e', 'oo': 'o', 'uu': 'u'}


def split_final(g):
    """returns (head graphemes, vowel graphemes of last vowel group, trailing consonants)"""
    i = len(g)
    while i > 0 and not is_vowel_g(g[i - 1]):
        i -= 1
    cons = g[i:]
    j = i
    while j > 0 and is_vowel_g(g[j - 1]):
        j -= 1
    return g[:j], g[j:i], cons


UNSTRESSED = set('el er en em tel kel del gel zel pel sel ter der ger ker mer ner per ver ven ten ken gen den len ren nen sem zem dem tem fel stel bel rel us ing ig fer ster tor mel vel'.split())


def last_stressed(e):
    n = len(e['syl'])
    if n == 1 or e['_stress'] == n - 1:
        return True
    return e['syl'][-1] not in UNSTRESSED


WL = None
def wordlist():
    global WL
    if WL is None:
        fp = os.path.join(HERE, '.cache', 'opentaal.txt')
        WL = set(x.strip().lower() for x in open(fp, encoding='utf-8')) if os.path.exists(fp) else set()
    return WL


def plural_candidates(e):
    w, g = e['w'], e['g']
    c = []
    r = plural_rule(e)
    if r: c.append(r)
    head, vow, cons = split_final(g)
    stem = ''.join(head); v = ''.join(vow); cc = ''.join(cons)
    c += [w + 'en', w + 's', w + "'s"]
    if w.endswith('us'): c.append(w + 'sen')
    if cons:
        c.append(w + cons[-1] + 'en')
        sv = LONG_DOUBLE.get(v, v)
        zc = cc[:-1] + ({'s': 'z', 'f': 'v'}.get(cc[-1], cc[-1]))
        c.append(stem + sv + zc + 'en')
        c.append(stem + v + zc + 'en')
        c.append(stem + sv + cc + 'en')
        c.append(stem + sv + cc[:-1] + {'s': 'z', 'f': 'v'}.get(cc[-1], cc[-1]) * 1 + 'en')
    if w.endswith('ee'): c.append(w + 'ën')
    if w.endswith('oe'): c.append(w + 'ien')
    return c


def plural(e):
    o = e['_o']
    if 'pl' in o:
        return o['pl']
    if o.get('nopl') or e['w'] in NOPL:
        return None
    if e['w'] in PLFIX:
        return PLFIX[e['w']]
    wl = wordlist()
    cands = plural_candidates(e)
    if wl:
        for x in cands:
            if x.lower() in wl:
                return x
        UNRES.append((e['w'], cands[0]))
    return cands[0]


UNRES = []
DIMFIX = {'giraf': 'giraffetje', 'koning': 'koninkje', 'hotdog': 'hotdogje'}
NOPL = set('spek bestek tennis post broccoli knoflook chocolade rijst popcorn voetstappen yoghurt aarde herfst lente zomer winter melk zand gras goud zilver brons sneeuw honing boter regen wind vlees zout snoep ijs soep thee water hout vuur melkweg nacht dag ochtend avond lucht geld'.split())
PLFIX = {'wolf': 'wolven', 'hamster': 'hamsters', 'gat': 'gaten', 'vat': 'vaten', 'schaar': 'scharen', 'koffer': 'koffers', 'stad': 'steden', 'weg': 'wegen', 'trommel': 'trommels', 'schommel': 'schommels', 'heuvel': 'heuvels', 'golf': 'golven', 'cupcake': 'cupcakes', 'liniaal': 'linialen', 'viool': 'violen', 'schip': 'schepen', 'sla': "sla's", 'kind': 'kinderen', 'ei': 'eieren', 'blad': 'bladeren', 'ei': 'eieren'}
NODIM = set('kok juf melk sneeuw zand gras goud zilver brons tennis geld vlees rijst popcorn hout zout honing boter aarde melkweg lente herfst zomer winter bruiloft vulkaan voetstappen tankstation station tankwagen vrachtwagen sneltrein stoomtrein benzinepomp ambulance tractor circus megafoon spelcomputer kompas uurwerk zonsopgang windhoos bouwplaats film wind regen mist bliksem nacht dag ochtend avond lucht straat vuur vuurtje vlam vuurpijl vuurwerk water zee golf thee soep snoep ijs'.split())


def plural_rule(e):
    o = e['_o']
    if 'pl' in o:
        return o['pl']
    w, g = e['w'], e['g']
    if o.get('nopl'):
        return None
    stressed = last_stressed(e)
    last = e['syl'][-1]
    if not stressed and last in ('el', 'er', 'em', 'en', 'ter', 'der', 'ger', 'ker', 'tel', 'kel', 'del', 'gel', 'zel', 'ber', 'ven', 'sem', 'ten', 'ken', 'ker', 'mer', 'ner', 'per', 'ver', 'ren', 'zem', 'pel', 'fel', 'nen', 'rel', 'bel', 'ner', 'sel'):
        return w + 's'
    if w.endswith('aar') or w.endswith('eur') and False:
        return w + 's'
    if g[-1] in ('a', 'o', 'u', 'i', 'y', 'ï'):
        return w + "'s"
    head, vow, cons = split_final(g)
    stem = ''.join(head)
    if not cons:
        # ends in a vowel grapheme
        if vow == ['ee']: return w + 'ën'
        if vow == ['oe']: return w + 'ien'
        if vow == ['ui']: return w + 'en'
        return w + 'en'
    v = ''.join(vow)
    c = ''.join(cons)
    if len(cons) == 1:
        c1 = cons[0]
        if len(vow) == 1 and len(v) == 1 and v in 'aeiou':
            if c1 in ('ch', 'ng', 'nk', 'sch'):
                return w + 'en'
            return stem + v + c1 + c1 + 'en'
        if len(vow) == 1 and v in LONG_DOUBLE:
            v = LONG_DOUBLE[v]
        if c1 == 's': c = 'z'
        elif c1 == 'f': c = 'v'
        return stem + v + c + 'en'
    return w + 'en'


def dim(e):
    o = e['_o']
    if 'dim' in o:
        return o['dim']
    if e['w'] in DIMFIX:
        return DIMFIX[e['w']]
    if o.get('nodim') or e['w'] in NODIM or e['w'].endswith('je'):
        return None
    w, g = e['w'], e['g']
    if g[-1] in ('a', 'o', 'u', 'i', 'y', 'ï'):
        return None
    stressed = last_stressed(e)
    last = e['syl'][-1]
    head, vow, cons = split_final(g)
    c = ''.join(cons)
    if not cons:
        return w + 'tje'
    if cons[-1] == 'w':
        return w + 'tje'
    if cons[-1] == 'm' and len(cons) > 1:
        return w + 'pje'
    if w.endswith('us') and not stressed:
        return w + 'je'
    if not stressed and len(e['syl']) > 1:
        if w.endswith('ing'):
            return w[:-3] + 'inkje'
        if cons[-1] == 'm':
            return w + 'pje'
        if cons[-1] in ('l', 'n', 'r'):
            return w + 'tje'
    short = len(vow) == 1 and len(''.join(vow)) == 1
    last_c = cons[-1]
    if len(cons) == 1 and short and stressed:
        if last_c in ('l', 'n', 'r', 'm', 'g', 'b'):
            return w + last_c + 'etje'
        if last_c in ('ng',):
            return w + 'etje'
        if last_c == 'f':
            return w + 'je'
        return w + 'je'
    if len(cons) == 1 and last_c in ('l', 'n', 'r'):
        return w + 'tje'
    if len(cons) == 1 and last_c == 'm':
        return w + 'pje'
    if len(cons) == 1 and last_c == 'ng':
        return w + 'etje'
    return w + 'je'


# ---------------------------------------------------------------- main
def load(path_glob_dir, extra):
    items = []
    for fn in sorted(os.listdir(path_glob_dir)):
        if not fn.endswith('.txt'):
            continue
        for ln in open(os.path.join(path_glob_dir, fn), encoding='utf-8'):
            if not ln.strip() or ln.startswith('#'):
                continue
            try:
                e = parse_line(ln, extra)
            except Exception as ex:
                print('ERROR', fn, ln.strip(), ex); sys.exit(1)
            if e:
                e['_file'] = fn
                items.append(e)
    return items


def clean(e):
    return {k: v for k, v in e.items() if not k.startswith('_')}


def main():
    pics = load(SRC, False)
    extra = load(os.path.join(SRC, 'extra'), True)
    seen = {}
    outp = []
    drop = set(open(os.path.join(SRC, 'drop.lst'), encoding='utf-8').read().split())
    moved = []
    for e in list(pics):
        if e['w'] in drop:
            pics.remove(e); moved.append(e)
    for e in moved:  # no picture: keep as plain word when it is an ordinary noun/word
        for k in ('pic', '_fluent', 'alt'):
            e.pop(k, None)
        extra.append(e)
    for e in pics:
        if e['w'] in seen:
            print('dup pictured word dropped:', e['w']); continue
        seen[e['w']] = e; outp.append(e)
    outx = []
    for e in extra:
        if e['w'] in seen:
            # a sight word that also has a picture: mark it there
            if e.get('sight'):
                seen[e['w']]['sight'] = True
            continue
        seen[e['w']] = e; outx.append(e)
    # pic slug uniqueness is allowed only with mutual alt (checked by lint)
    manifest = {}
    for e in outp:
        manifest.setdefault(e['pic'], e['_fluent'])
    json.dump({k: v for k, v in manifest.items()}, open(os.path.join(HERE, 'wordsrc', 'picmap.json'), 'w'), indent=0, sort_keys=True)
    os.makedirs(OUT, exist_ok=True)
    order = lambda e: (e['group'], e['w'])
    outp_s = sorted(outp, key=order)
    outx_s = sorted(outx, key=order)
    json.dump([clean(e) for e in outp_s], open(os.path.join(OUT, 'words.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    json.dump([clean(e) for e in outx_s], open(os.path.join(OUT, 'words-extra.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    build_groups(outp, outx, seen)
    print('pictured', len(outp), 'extra', len(outx))


def build_groups(outp, outx, seen):
    allw = outp + outx
    # rhyme families
    fam = collections.defaultdict(list)
    for e in allw:
        if e.get('sight'):
            continue
        fam[e['rhyme']].append(e)
    rhymes = []
    for k, v in fam.items():
        if len(v) < 3:
            continue
        pic = [x['w'] for x in v if 'pic' in x]
        rhymes.append({'key': k, 'words': sorted(x['w'] for x in v), 'pictured': sorted(pic), 'n': len(v),
                       'group': max(x['group'] for x in v)})
    rhymes.sort(key=lambda r: (-r['n'], r['key']))
    # themes
    th = collections.defaultdict(list)
    for e in outp:
        for t in e['theme']:
            th[t].append(e['w'])
    themes = [{'id': t, 'title': THEME_TITLES.get(t, t.capitalize()), 'words': sorted(set(ws))} for t, ws in sorted(th.items(), key=lambda kv: -len(kv[1]))]
    # plural and diminutive
    plur, dims = [], []
    for e in outp:
        if e['pos'] != 'noun' or not e['art']:
            continue
        p = plural(e)
        if p:
            plur.append({'w': e['w'], 'pl': p})
        d = dim(e)
        if d:
            dims.append({'w': e['w'], 'dim': d})
    if UNRES:
        print('plurals not in OpenTaal (check/override with pl=):', UNRES)
    cur = json.load(open(os.path.join(HERE, 'wordsrc', 'curated.json'), encoding='utf-8'))
    # odd one out: categories of primary theme
    prim = collections.defaultdict(list)
    for e in outp:
        if e['pos'] == 'noun':
            prim[e['theme'][0]].append(e['w'])
    odd = [{'id': t, 'title': THEME_TITLES.get(t, t), 'words': sorted(ws)} for t, ws in prim.items() if len(ws) >= 8 and t not in ('woordjes',)]
    odd += cur['oddOneOut']
    missing = []

    def ok(w):
        if w not in seen:
            missing.append(w); return False
        return True
    opp = [p for p in cur['opposites'] if ok(p[0]) and ok(p[1]) and 'pic' in seen[p[0]] and 'pic' in seen[p[1]]]
    mp = [p for p in cur['minimalPairs'] if ok(p[0]) and ok(p[1])]
    for c in odd:
        c['words'] = [w for w in c['words'] if ok(w)]
    out = {'rhymes': rhymes, 'themes': themes, 'opposites': [{'a': a, 'b': b} for a, b in opp],
           'oddOneOut': odd, 'minimalPairs': [{'a': a, 'b': b} for a, b in mp],
           'plurals': plur, 'diminutives': dims}
    json.dump(out, open(os.path.join(OUT, 'wordgroups.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    if missing:
        print('curated words missing:', sorted(set(missing)))
    print('rhyme families', len(rhymes), '>=6:', sum(1 for r in rhymes if r['n'] >= 6), 'themes', len(themes),
          'opposites', len(opp), 'odd', len(odd), 'minpairs', len(mp), 'pl', len(plur), 'dim', len(dims))


if __name__ == '__main__':
    main()
