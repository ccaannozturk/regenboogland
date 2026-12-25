"""Letter sounds (ph/<grapheme>): pure sounds cut from the voice and sustained, plus objective measurements.

Every sound is made by synthesising the phoneme inside nonsense carriers (so the voice produces a natural,
fully articulated sound), picking the best candidate by measurement against the same sound inside real words of
the same voice, and then sustaining it (WSOLA time stretch) or cutting it short (plosives). Nothing here says "uh".
"""
import numpy as np

import voice_lib as L

# grapheme -> (kind, tokens). kinds: vowel, diph, cont (continuant), plos, combo
SOUNDS = {
    # short vowels as in kat, bed, vis, bos, bus
    "a": ("vowel", ["ɑ"]), "e": ("vowel", ["ɛ"]), "i": ("vowel", ["ɪ"]), "o": ("vowel", ["ɔ"]), "u": ("vowel", ["ɵ"]),
    "aa": ("vowel", ["a", "ː"]), "ee": ("vowel", ["e", "ː"]), "oo": ("vowel", ["o", "ː"]), "oe": ("vowel", ["u"]),
    "uu": ("vowel", ["y"]), "eu": ("vowel", ["ø", "ː"]), "ie": ("vowel", ["i"]),
    "ij": ("diph", ["ɛ", "ɪ"]), "ei": ("diph", ["ɛ", "ɪ"]), "ou": ("diph", ["ʌ", "ʊ"]), "au": ("diph", ["ʌ", "ʊ"]),
    "ui": ("diph", ["œ", "y"]),
    "m": ("cont", ["m"]), "n": ("cont", ["n"]), "ng": ("cont", ["ŋ"]), "l": ("cont", ["l"]), "r": ("cont", ["r"]),
    "s": ("cont", ["s"]), "z": ("cont", ["z"]), "f": ("cont", ["f"]), "v": ("cont", ["v"]), "h": ("cont", ["h"]),
    "ch": ("cont", ["x"]), "g": ("cont", ["x"]), "j": ("cont", ["j"]), "y": ("cont", ["j"]), "w": ("cont", ["ʋ"]),
    "p": ("plos", ["p"]), "t": ("plos", ["t"]), "k": ("plos", ["k"]), "b": ("plos", ["b"]), "d": ("plos", ["d"]),
    "c": ("plos", ["k"]), "q": ("plos", ["k"]),
    # combinations of two sounds
    "nk": ("combo", ["ng", "k"]), "x": ("combo", ["k", "s"]), "sch": ("combo", ["s", "ch"]),
}
PH_VERSION = 1       # bump when the sound recipes change
GRAPHEMES = list(SOUNDS)
UNIQUE = {g: g for g in GRAPHEMES}
# target durations in seconds
DUR = {"vowel": 0.75, "diph": 0.8, "cont": 0.7, "plos_u": 0.095, "plos_v": 0.06}
DUR_OVERRIDE = {"j": 0.55, "y": 0.55, "w": 0.55, "h": 0.5, "r": 0.7, "l": 0.7}

# real words used as in-voice reference for every sound (the first phonemisation that contains the tokens)
REF_WORDS = """kat mat bal zak tak pan ram lam bed pen hen net jet vel zes wen vis kip pit mik bril lip dik tip bos pop kop hok
bol vos mop pot bus mus kus gus bud nul put maan kaas haan raam kaars been beet neef eet boom roos poot hoofd boek hoed koe
poes zoek vuur muur duur ijs tijd zijn rijst ei trein kei mei kou hout bouw koud huis muis tuin bruin neus deur reus keus
tien kies vier bier piet mama raam mond hond lang ring bank vink slang ding zon zee zus zeep zaag vork vis fiets film vuur
vogel water wiel wolk wit jas jam jaar jong haas huis hand hoed lamp lepel leeuw riem rood raap sok sap soep slang
pet pen pot pijp tafel tand tuin tas teen kam kop kous kist kaas bal bed boom bril bus dak dag dier deur dop dik""".split()

_REF_CACHE = {}


# ---------------------------------------------------------------- features
def _mel_fb(sr, nfft, nb=24, fmin=100.0, fmax=8000.0):
    def hz2m(h): return 2595 * np.log10(1 + h / 700)
    def m2hz(m): return 700 * (10 ** (m / 2595) - 1)
    pts = m2hz(np.linspace(hz2m(fmin), hz2m(fmax), nb + 2))
    fr = np.fft.rfftfreq(nfft, 1 / sr)
    fb = np.zeros((nb, len(fr)))
    for i in range(nb):
        lo, c, hi = pts[i], pts[i + 1], pts[i + 2]
        fb[i] = np.clip(np.minimum((fr - lo) / (c - lo), (hi - fr) / (hi - c)), 0, None)
    return fb


_FB = {}


def mel_frames(y, sr, win=0.025, hop=0.01):
    n, h = int(win * sr), int(hop * sr)
    if len(y) < n:
        y = np.pad(y, (0, n - len(y)))
    nfft = 1024
    key = (sr, nfft)
    if key not in _FB:
        _FB[key] = _mel_fb(sr, nfft)
    w = np.hanning(n)
    fr = np.stack([y[i: i + n] * w for i in range(0, len(y) - n + 1, h)])
    p = np.abs(np.fft.rfft(fr, nfft, axis=1)) ** 2
    m = 10 * np.log10(p @ _FB[key].T + 1e-10)
    return np.maximum(m, m.max(1, keepdims=True) - 60.0)   # floor 60 dB under each frame's peak band


def shape(y, sr):
    """Level-independent spectral envelope: mean of per-frame cepstral coefficients 1..12 of the mel spectrum."""
    from scipy.fft import dct
    m = mel_frames(y, sr)
    c = dct(m, type=2, norm="ortho", axis=1)[:, 1:13]
    return c.mean(0)


def frame_shapes(y, sr):
    from scipy.fft import dct
    return dct(mel_frames(y, sr), type=2, norm="ortho", axis=1)[:, 1:13]


def shape_dist(a, b):
    return float(np.linalg.norm(a - b) / np.sqrt(len(a)) * 3.0)


def wobble(y, sr):
    """How much the envelope moves inside a sustained sound (lower is steadier)."""
    f = frame_shapes(y, sr)
    return float(np.mean(np.std(f, 0))) * 3.0


def steady_window(seg, sr, win=0.1):
    """The steadiest stretch of seg (smallest movement of the envelope), at most `win` seconds. Returns (piece, wobble)."""
    n = int(win * sr)
    if len(seg) <= n:
        return seg, wobble(seg, sr)
    f = frame_shapes(seg, sr)                       # one frame per 10 ms
    k = max(2, int(win / 0.01) - 2)
    lvl = mel_frames(seg, sr).max(1)
    best = None
    for a in range(0, len(f) - k):
        w = f[a: a + k]
        if lvl[a: a + k].min() < lvl.max() - 12:     # skip the weak edges of the segment
            continue
        v = float(np.mean(np.std(w, 0))) * 3.0
        if best is None or v < best[0]:
            best = (v, a)
    if best is None:
        return seg, wobble(seg, sr)
    a = best[1] * int(0.01 * sr)
    return seg[a: a + n], best[0]


def formant_track(y, sr, ceil=5000):
    import parselmouth
    pad = int(0.05 * sr)
    snd = parselmouth.Sound(np.pad(y, (pad, pad)).astype(np.float64), sr)
    f = snd.to_formant_burg(time_step=0.005, max_number_of_formants=5, maximum_formant=ceil, window_length=0.03,
                            pre_emphasis_from=50)
    ts = [t for t in f.xs() if pad / sr <= t <= (len(y) + pad) / sr]
    return np.array([[f.get_value_at_time(i, t) for i in (1, 2, 3)] for t in ts])


def mid_formants(y, sr, lo=0.25, hi=0.75):
    F = formant_track(y, sr)
    if len(F) == 0:
        return np.full(3, np.nan)
    a, b = int(len(F) * lo), max(int(len(F) * lo) + 1, int(len(F) * hi))
    seg = F[a:b]
    seg = seg[~np.isnan(seg).any(1)]
    return np.median(seg, 0) if len(seg) else np.full(3, np.nan)


def formant_dist(f, ref):
    """Distance in octaves-ish between two (F1,F2,F3) triples; F1/F2 count double."""
    if np.isnan(f).any() or np.isnan(ref).any():
        return 9.0
    d = np.log2(f / ref)
    return float(np.sqrt(2 * d[0] ** 2 + 2 * d[1] ** 2 + d[2] ** 2))


def f0_median(y, sr):
    import parselmouth
    p = parselmouth.Sound(y.astype(np.float64), sr).to_pitch(time_step=0.01, pitch_floor=75, pitch_ceiling=500)
    f = p.selected_array["frequency"]
    f = f[f > 0]
    return float(np.median(f)) if len(f) else 0.0


def voicing(y, sr):
    """Harmonicity 0..1 of a short stretch (autocorrelation peak between 70 and 450 Hz)."""
    if len(y) < int(0.012 * sr):
        return 0.0
    y = y - y.mean()
    ac = np.correlate(y, y, "full")[len(y) - 1:]
    if ac[0] <= 1e-9:
        return 0.0
    ac = ac / ac[0]
    lo, hi = int(sr / 450), min(len(ac) - 1, int(sr / 70))
    return float(ac[lo:hi].max()) if hi > lo else 0.0


def burst_onset(y, sr):
    """Sample index of the release burst: biggest jump of high-frequency energy."""
    from scipy.signal import butter, sosfiltfilt
    h = sosfiltfilt(butter(2, 1500 / (sr / 2), "high", output="sos"), y)
    fr = int(0.002 * sr)
    n = len(h) // fr
    if n < 3:
        return 0
    e = np.sqrt((h[: n * fr].reshape(n, fr) ** 2).mean(1)) + 1e-9
    jump = np.diff(np.log(e))
    return int(np.argmax(jump) + 1) * fr


# ---------------------------------------------------------------- references from real words
def instances(eng, tokens, nmax=14):
    """Audio segments of `tokens` (consecutive espeak phonemes) inside real words of this voice."""
    key = (id(eng), tuple(tokens))
    if key in _REF_CACHE:
        return _REF_CACHE[key]
    out = []
    for w in REF_WORDS:
        ph = eng.phon(w)
        if not set(tokens) <= set(ph):
            continue
        a, b = eng.run(ph + ["."], 1.0)
        names = [x[0] for x in b]
        for i in range(len(names) - len(tokens) + 1):
            if names[i: i + len(tokens)] == tokens:
                s, e = b[i][1], b[i + len(tokens) - 1][2]
                if e - s > int(0.03 * eng.sr):
                    out.append((a[max(0, s - int(0.03 * eng.sr)): e + int(0.03 * eng.sr)], int(0.03 * eng.sr), e - s,
                                w, i, names))
                break
        if len(out) >= nmax:
            break
    _REF_CACHE[key] = out
    return out


def ref_formants(eng, tokens):
    """Reference (mean envelope, spread) of a vowel inside real words of this voice (central 60 percent)."""
    sh = []
    for seg, pre, dur, *_ in instances(eng, tokens):
        core = seg[pre: pre + dur]
        k = int(len(core) * 0.2)
        core = core[k: len(core) - k]
        if len(core) > int(0.03 * eng.sr):
            sh.append(shape(core, eng.sr))
    if not sh:
        return None, 1.0
    m = np.mean(sh, 0)
    return m, max(float(np.mean([shape_dist(x, m) for x in sh])), 0.5)


def ref_diph(eng, tokens):
    """Start and end envelope of a diphthong in words, with spread."""
    st, en = [], []
    for seg, pre, dur, *_ in instances(eng, tokens):
        core = seg[pre: pre + dur]
        q = len(core) // 4
        if q > int(0.02 * eng.sr):
            st.append(shape(core[:q * 2 // 1][: q], eng.sr)); en.append(shape(core[-q:], eng.sr))
    if not st:
        return None, None, 1.0
    ms, me = np.mean(st, 0), np.mean(en, 0)
    spread = float(np.mean([shape_dist(x, ms) for x in st] + [shape_dist(x, me) for x in en]))
    return ms, me, max(spread, 0.5)


def ref_shape(eng, tokens, burst=False):
    shapes = []
    for seg, pre, dur, *_ in instances(eng, tokens):
        core = seg[pre: pre + dur]
        if burst:
            o = burst_onset(core, eng.sr)
            core = core[max(0, o - int(0.004 * eng.sr)): o + int(0.04 * eng.sr)]
        else:
            k = len(core) // 5
            core = core[k: len(core) - k] if len(core) > 5 * k + 400 else core
        if len(core) > int(0.02 * eng.sr):
            shapes.append(shape(core, eng.sr))
    if not shapes:
        return None, 1.0
    m = np.mean(shapes, 0)
    spread = float(np.mean([shape_dist(s, m) for s in shapes]))
    return m, max(spread, 0.5)


# ---------------------------------------------------------------- candidate generation
V_CONTEXTS = [("p", "t"), ("t", "k"), ("k", "p"), ("h", "t"), ("s", "s")]
C_CONTEXTS = [("ɑ", "ɑ"), ("u", "u"), ("i", "i"), ("ɔ", "ɔ"), ("ɛ", "ɛ")]


def _span(bounds, start_idx, n):
    return bounds[start_idx][1], bounds[start_idx + n - 1][2]


def _stretch_to(seg, sr, dur):
    factor = max(1.0, dur * sr / max(1, len(seg)))
    return L.wsola(seg, factor, sr)[: int(dur * sr)]


def _sustain_final(y, sr, dur, fin=0.03, fout=0.12):
    y = L.fade(y, sr, fin, fout)
    return y


def vowel_candidates(eng, tokens, tries=2):
    for ctx in V_CONTEXTS:
        for rep in (1, 2):
            for length in (1.6, 2.4):
                for t in range(tries):
                    ph = [ctx[0], "ˈ"] + tokens * rep + [ctx[1], "."]
                    a, b = eng.run(ph, length)
                    names = [x[0] for x in b]
                    i = 2 if names[1] == "ˈ" else 1
                    s, e = _span(b, i, len(tokens) * rep)
                    yield dict(ctx=ctx, rep=rep, length=length, audio=a, span=(s, e))


def make_vowel(eng, g, kind, tokens):
    if kind == "vowel":
        rs, spread = ref_formants(eng, tokens)
    else:
        r_st, r_en, spread = ref_diph(eng, tokens)
    best = None
    for c in vowel_candidates(eng, tokens):
        s, e = c["span"]
        seg = c["audio"][s:e]
        if len(seg) < int(0.06 * eng.sr):
            continue
        k = len(seg) // (4 if kind == "vowel" else 12)
        core = seg[k: len(seg) - k]
        if len(core) < int(0.05 * eng.sr):
            continue
        if kind == "vowel":
            core, wob = steady_window(core, eng.sr, 0.09)
            d = shape_dist(shape(core, eng.sr), rs) / spread
            score = d + 0.8 * wob
        else:
            q = len(core) // 4
            d = (shape_dist(shape(core[:q], eng.sr), r_st) + shape_dist(shape(core[-q:], eng.sr), r_en)) / spread
            score = d - 1.0 * min(len(core) / eng.sr, 0.35)
        if best is None or score < best[0]:
            best = (score, core, c)
    score, piece, c = best
    dur = DUR_OVERRIDE.get(g, DUR[kind])
    y = _stretch_to(piece, eng.sr, dur)
    return _sustain_final(y, eng.sr, dur), dict(score=round(score, 3), ctx="".join(c["ctx"]), rep=c["rep"], length=c["length"])


def cont_candidates(eng, tokens):
    for ctx in C_CONTEXTS:
        for rep in (1, 2, 3):
            for length in (1.5, 2.4):
                ph = [ctx[0]] + tokens * rep + [ctx[1], "."]
                a, b = eng.run(ph, length)
                names = [x[0] for x in b]
                i = 1
                s, e = _span(b, i, len(tokens) * rep)
                yield dict(ctx=ctx, rep=rep, length=length, audio=a, span=(s, e))


def make_cont(eng, g, tokens):
    rshape, spread = ref_shape(eng, tokens)
    best = None
    for c in cont_candidates(eng, tokens):
        s, e = c["span"]
        seg = c["audio"][s:e]
        n = len(seg)
        if n < int(0.05 * eng.sr):
            continue
        core = seg[int(n * 0.2): int(n * 0.85)]
        if len(core) < int(0.04 * eng.sr):
            core = seg
        core, stab = steady_window(core, eng.sr, 0.1)
        d = shape_dist(shape(core, eng.sr), rshape) / spread if rshape is not None else 0
        v_edge = L.gated_rms_db(core, eng.sr)
        score = d + 0.8 * stab
        if v_edge < -50:
            continue
        if best is None or score < best[0]:
            best = (score, core, c)
    score, core, c = best
    dur = DUR_OVERRIDE.get(g, DUR["cont"])
    y = _stretch_to(core, eng.sr, dur)
    return _sustain_final(y, eng.sr, dur, 0.04, 0.12), dict(score=round(score, 3), ctx="".join(c["ctx"]), rep=c["rep"], length=c["length"])


def plos_candidates(eng, tokens):
    for ctx in [("ɑ", None), ("ɑ", "ɑ"), ("ɛ", None), ("ɔ", None), ("u", None), ("i", None), ("ɪ", None)]:
        for length in (1.2, 1.8):
            for t in range(2):
                ph = [ctx[0]] + tokens + ([ctx[1]] if ctx[1] else []) + ["."]
                a, b = eng.run(ph, length)
                s, e = _span(b, 1, len(tokens))
                yield dict(ctx=ctx, length=length, audio=a, span=(s, e), t=t)


def make_plos(eng, g, tokens):
    voiced = tokens[0] in ("b", "d")
    rshape, spread = ref_shape(eng, tokens, burst=True)
    dur = DUR["plos_v"] if voiced else DUR["plos_u"]
    best = None
    for c in plos_candidates(eng, tokens):
        s, e = c["span"]
        a = c["audio"]
        win = a[max(0, s - int(0.01 * eng.sr)): e + int(0.06 * eng.sr)]
        o = burst_onset(win, eng.sr)
        st = max(0, o - int(0.006 * eng.sr))
        clip = win[st: st + int(dur * eng.sr)]
        if len(clip) < int(0.04 * eng.sr):
            continue
        bshape = shape(clip[: int(0.045 * eng.sr)], eng.sr)
        d = shape_dist(bshape, rshape) / spread if rshape is not None else 0
        tail = clip[int(len(clip) * 0.6):]
        tail_db = L.gated_rms_db(tail, eng.sr) - L.gated_rms_db(clip, eng.sr)
        voice_tail = voicing(clip[-int(0.03 * eng.sr):], eng.sr)
        score = d + (3.0 * max(0.0, voice_tail - 0.35) if not voiced else 1.0 * max(0.0, voice_tail - 0.6)) + 0.05 * max(0.0, tail_db + 12)
        if best is None or score < best[0]:
            best = (score, clip, c)
    score, clip, c = best
    y = L.fade(clip, eng.sr, 0.002, 0.022 if not voiced else 0.02)
    return y, dict(score=round(score, 3), ctx="".join(x for x in c["ctx"] if x), length=c["length"])


def make_ph(eng, g, built=None):
    """Return (float audio at eng.sr, info) for grapheme g. `built` caches already made component sounds."""
    kind, tokens = SOUNDS[g]
    built = built if built is not None else {}
    if kind in ("vowel", "diph"):
        y, info = make_vowel(eng, g, kind, tokens)
    elif kind == "cont":
        y, info = make_cont(eng, g, tokens)
    elif kind == "plos":
        y, info = make_plos(eng, g, tokens)
    else:  # combo: parts joined with a short crossfade, shortened
        parts = []
        for sub in tokens:
            if sub not in built:
                built[sub] = make_ph(eng, sub, built)
            parts.append(built[sub][0])
        if g == "nk":
            a = parts[0][: int(0.45 * eng.sr)]
            y = np.concatenate([L.fade(a, eng.sr, 0.01, 0.01), np.zeros(int(0.015 * eng.sr), np.float32), parts[1]])
        elif g == "x":
            y = np.concatenate([parts[0], np.zeros(int(0.005 * eng.sr), np.float32), parts[1][: int(0.4 * eng.sr)]])
        else:  # sch
            a = parts[0][: int(0.3 * eng.sr)]
            b = parts[1][: int(0.45 * eng.sr)]
            y = np.concatenate([L.fade(a, eng.sr, 0.01, 0.01), b])
        info = dict(score=0.0, parts=tokens)
    built[g] = (y, info)
    return y, info


def finish_ph(y, sr, g):
    y = L.highpass(y, sr, 60.0)
    kind = SOUNDS[g][0]
    if kind == "plos":
        y = y * (0.8 / (np.abs(y).max() + 1e-9))
        return y.astype(np.float32)
    return L.normalise(y, sr, L.TARGET_RMS_DB - 1.0)


# ---------------------------------------------------------------- objective checks of finished ph clips
def analyse(eng, g, y):
    """Measurements of a finished ph clip y (float, eng.sr). Returns dict with metrics and a list of problems."""
    sr = eng.sr
    kind, tokens = SOUNDS[g]
    r = dict(g=g, kind=kind, dur=round(len(y) / sr, 3), peak=round(float(np.abs(y).max()), 3))
    probs = []
    # click: largest sample step compared with the typical step (not for plosives, whose burst is a step)
    d1 = np.abs(np.diff(y))
    r["click"] = round(float(d1.max() / (np.percentile(d1, 99) + 1e-9)), 1)
    if kind != "plos" and r["click"] > 12:
        probs.append("click")
    if abs(float(y[0])) > 0.02 or abs(float(y[-1])) > 0.02:
        probs.append("ends not at zero")
    if kind == "plos":
        lim = (0.03, 0.14)
    elif kind == "combo":
        lim = (0.5, 1.0)
    else:
        lim = (0.45, 0.95)
    if not (lim[0] <= r["dur"] <= lim[1]):
        probs.append("duration")
    # tail: spectral shape of the last 120 ms vs the middle (sustained sounds keep their shape: no added "uh")
    if kind in ("vowel", "diph", "cont"):
        n = len(y)
        mid = y[int(n * 0.3): int(n * 0.6)]
        tail = y[int(n * 0.7): int(n * 0.88)]
        if kind == "diph":
            r["tail_shift"] = 0.0
        else:
            r["tail_shift"] = round(shape_dist(shape(mid, sr), shape(tail, sr)), 2)
            if r["tail_shift"] > 3.0:
                probs.append("tail differs from sound")
        r["f0"] = round(f0_median(y, sr)) if kind != "cont" or tokens[0] in ("m", "n", "ŋ", "l", "r", "z", "v", "j", "ʋ") else None
    if kind == "plos":
        o = burst_onset(y, sr)
        post = y[o + int(0.04 * sr):]
        r["after_burst_db"] = round(L.gated_rms_db(post, sr) - 20 * np.log10(np.abs(y).max() + 1e-9), 1) if len(post) > int(0.012 * sr) else -90.0
        r["tail_voicing"] = round(voicing(y[-int(0.03 * sr):], sr), 2)
        if tokens[0] in ("p", "t", "k") and r["tail_voicing"] > 0.5 and r["after_burst_db"] > -30:
            probs.append("vowel tail")
    # match to the same sound inside words of the same voice (envelope distance, in units of the spread between words)
    if kind == "vowel":
        rs, spread = ref_formants(eng, tokens)
        n = len(y)
        r["fdist"] = round(shape_dist(shape(y[int(n * 0.2): int(n * 0.8)], sr), rs) / spread, 2)
        r["wobble"] = round(wobble(y[int(n * 0.2): int(n * 0.8)], sr), 2)
        if r["fdist"] > 2.5:
            probs.append("vowel differs from the vowel in words")
    elif kind == "diph":
        a_, b_, spread = ref_diph(eng, tokens)
        q = len(y) // 4
        r["fdist"] = round((shape_dist(shape(y[:q], sr), a_) + shape_dist(shape(y[-q:], sr), b_)) / spread, 2)
        if r["fdist"] > 4.0:
            probs.append("glide differs from words")
    elif kind == "cont":
        rs, spread = ref_shape(eng, tokens)
        n = len(y)
        r["shape_dist"] = round(shape_dist(shape(y[int(n * 0.25): int(n * 0.75)], sr), rs) / spread, 2) if rs is not None else None
        if r["shape_dist"] is not None and r["shape_dist"] > 3.0:
            probs.append("differs from the sound in words")
    elif kind == "plos":
        rs, spread = ref_shape(eng, tokens, burst=True)
        o = burst_onset(y, sr)
        r["shape_dist"] = round(shape_dist(shape(y[max(0, o - int(0.004 * sr)): o + int(0.045 * sr)], sr), rs) / spread, 2) if rs is not None else None
        if r["shape_dist"] is not None and r["shape_dist"] > 3.0:
            probs.append("burst differs from words")
    r["problems"] = probs
    return r


def vowel_separation(eng, clips):
    """Classify each vowel clip by nearest in-word reference. Returns (confusions, closest reference pairs)."""
    refs = {g: ref_formants(eng, SOUNDS[g][1])[0] for g in clips if SOUNDS[g][0] == "vowel"}
    refs = {g: r for g, r in refs.items() if r is not None}
    gs = list(refs)
    conf = {}
    for g in gs:
        n = len(clips[g])
        sh = shape(clips[g][int(n * 0.2): int(n * 0.8)], eng.sr)
        ds = {h: shape_dist(sh, refs[h]) for h in gs}
        best = min(ds, key=ds.get)
        if best != g:
            conf[g] = best
    pairs = sorted(((shape_dist(refs[a], refs[b]), f"{a}/{b}") for i, a in enumerate(gs) for b in gs[i + 1:]))[:4]
    return conf, [(n, round(d, 2)) for d, n in pairs]
