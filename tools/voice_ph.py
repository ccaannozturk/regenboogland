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


def make_breath(eng, g, dur):
    """h: Piper only gives a voiced, vowel-like h in isolation (100 % voiced, harmonics up to 4 kHz). The sound of the
    letter h is a breath: noise with a neutral open-vowel envelope, slow attack, gentle decay, no pitch."""
    sr = eng.sr
    n = int(dur * sr)
    rng = np.random.default_rng(5)
    gain = lambda f: _hp(f, 300, 2) * (0.25 + _bump(f, 800, 0.4) + 0.8 * _bump(f, 1300, 0.35) + 0.6 * _bump(f, 2700, 0.3)
                                       + 0.3 * _bump(f, 3600, 0.3)) * _lp(f, 6500, 2)
    y = _shape_noise(n, sr, rng, gain)
    t = np.arange(n) / sr
    env = np.clip(t / 0.05, 0, 1) * np.where(t > dur - 0.15, np.cos(np.clip((t - (dur - 0.15)) / 0.15, 0, 1) * np.pi / 2) ** 2, 1.0)
    y = (y * env).astype(np.float32)
    return y / (np.abs(y).max() + 1e-9), dict(score=0.0, ctx="breath noise")


# ---- fricatives ---------------------------------------------------------------------------------------------
# Why f, s, ch, g were "voiced" with a ripple: a 100 ms stretch of the source was time-stretched 6-7x with WSOLA, which
# repeats the same few frames (loop period 11.6 ms / 23.2 ms in the autocorrelation, 0.5-0.9). In real words the voice's
# f and s are voiceless (voiced fraction 0 in all but 2 of 19 instances). So the noise sounds are now made fresh: noise
# shaped with the average spectrum of the same sound in real words (no loop, hence no period), with slow level movement.
FRIC_DUR = 0.6
X_STANDARD = lambda f: _hp(f, 700, 3) * (_bump(f, 1500, 0.55) + 0.3 * _bump(f, 3000, 0.7) + 0.1) * _lp(f, 7500, 2)


def ref_gain(eng, tokens, maxvoiced=0.2, minn=3):
    """Magnitude curve gain(f) of the voiceless instances of `tokens` in real words of this voice (1/4-octave smoothed)."""
    from scipy.signal import welch
    sr = eng.sr
    ps = []
    for seg, pre, dur, *_ in instances(eng, tokens):
        core = seg[pre: pre + dur]
        k = len(core) // 5
        core = core[k: len(core) - k]
        if len(core) < int(0.035 * sr):
            continue
        m = burst_metrics(np.concatenate([np.zeros(800, np.float32), core.astype(np.float32), np.zeros(800, np.float32)]), sr)
        if m["voiced"] > maxvoiced:
            continue
        f, p = welch(core, sr, nperseg=min(len(core), 512), nfft=2048)
        ps.append(p / p.sum())
    if len(ps) < minn:
        return None, len(ps)
    pm = np.mean(ps, 0)
    lg = np.linspace(np.log(80), np.log(10500), 300)
    pl = np.interp(lg, np.log(np.maximum(f, 1.0)), pm)
    w = np.exp(-0.5 * (np.arange(-12, 13) * (lg[1] - lg[0]) / (0.25 * np.log(2) / 2.355 * 2)) ** 2)
    pl = np.convolve(np.pad(pl, 12, mode="edge"), w / w.sum(), "valid")
    amp = np.sqrt(pl)
    return (lambda fr: _hp(fr, 220, 2) * np.interp(np.log(np.maximum(fr, 1.0)), lg, amp)), len(ps)


def _slow_noise(n, sr, rng, rate=7.0):
    from scipy.signal import butter, sosfiltfilt
    x = rng.standard_normal(n)
    x = sosfiltfilt(butter(2, rate / (sr / 2), "low", output="sos"), x)
    return x / (np.abs(x).max() + 1e-9)


def synth_fric(gain, sr, dur=FRIC_DUR, seed=1, voiced=0.0, f0=135.0):
    """Steady noise shaped by gain(f); optionally with a voicing source (voiced = buzz level re noise, rms)."""
    rng = np.random.default_rng(seed)
    n = int(dur * sr)
    y = _shape_noise(n, sr, rng, gain)
    y /= np.sqrt((y ** 2).mean()) + 1e-9
    t = np.arange(n) / sr
    y *= 1.0 + 0.10 * _slow_noise(n, sr, rng)                                   # slight movement of the level
    if voiced:
        f0t = f0 * (1.0 - 0.07 * t / dur) * (1.0 + 0.012 * _slow_noise(n, sr, rng, 5.0))
        ph = np.cumsum(f0t) / sr
        buzz = sum(np.sin(2 * np.pi * h * ph + 0.3 * h) / h ** 1.1 for h in range(1, 16))
        buzz = buzz / (np.sqrt((buzz ** 2).mean()) + 1e-9)
        y = y * (0.65 + 0.35 * np.cos(2 * np.pi * ph)) + voiced * buzz            # noise pulsed with the voice + voicing
    env = np.minimum(1.0, t / 0.06) ** 1.5 * np.where(t > dur - 0.16, np.cos(np.clip((t - (dur - 0.16)) / 0.16, 0, 1) * np.pi / 2) ** 2, 1.0)
    y = (y * env).astype(np.float32)
    return y / (np.abs(y).max() + 1e-9)


_GAIN_CACHE = {}


def fric_gain(eng, tok):
    """(gain function, source description) for the voiceless fricative of token tok (f, s, x)."""
    if tok not in _GAIN_CACHE:
        g, n = ref_gain(eng, [tok]) if tok in ("f", "s") else (None, 0)
        _GAIN_CACHE[tok] = (g, f"{n} words") if g is not None else (X_STANDARD, "standard velar envelope (Piper's x is partly voiced, over 55 % of its energy below 500 Hz)")
    return _GAIN_CACHE[tok]


def make_fric(eng, g, tokens):
    tok = tokens[0]
    voiced = tok in ("z", "v")
    base = {"z": "s", "v": "f"}.get(tok, tok)
    gain, src = fric_gain(eng, base)
    best = None
    for seed in range(8):
        y = synth_fric(gain, eng.sr, FRIC_DUR, 11 + seed, voiced=1.0 if voiced else 0.0)
        m = burst_metrics(np.concatenate([np.zeros(800, np.float32), y[int(0.1 * eng.sr): int(0.5 * eng.sr)], np.zeros(800, np.float32)]), eng.sr)
        sc = m["voiced"] if not voiced else 1 - m["voiced"]
        if best is None or sc < best[0]:
            best = (sc, y, m, seed)
    sc, y, m, seed = best
    return y, dict(score=round(float(sc), 3), ctx=f"{'voiced ' if voiced else ''}noise from {src}", seed=seed)


def make_cont(eng, g, tokens):
    if tokens[0] in ("s", "f", "x", "z", "v"):
        return make_fric(eng, g, tokens)
    if tokens[0] == "h":
        return make_breath(eng, g, DUR_OVERRIDE.get(g, DUR["cont"]))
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


# ---- plosives ------------------------------------------------------------------------------------------------
# Why the old p/t/k were "uh": Piper renders a word-initial voiceless plosive as a very weak burst (about 20-30 ms) that is
# followed at once by the voiced vowel; the old cut took 95 ms from the burst, i.e. burst + vowel onset (100 % voiced,
# 95 % of the energy below 500 Hz). Word-final releases of k and p are only diffuse low-level noise without a burst; only
# the final t has a real burst. So: t is cut from a real release when one passes the criteria, k and p are synthesised
# from shaped noise (burst + decaying breath) with the spectral region measured in real words; b and d are cut short.
PLOS_LEAD = 0.04      # silence before the sound, so a tablet speaker does not cut off the start
PLOS_TARGET = {       # spectral targets of the voiceless plosives: (centroid lo, hi in Hz, max share below 500 Hz)
    "t": (3500, 8000, 0.08), "k": (1700, 2900, 0.12), "p": (700, 1700, 0.15)}
PLOS_MID = {"t": 5800, "k": 2200, "p": 1150}   # centroids of the same plosives in real words of this voice: p 1.1k, t 6.2k, k 1.8k
PLOS_RANGE = {"t": (0.06, 0.14), "k": (0.07, 0.14), "p": (0.04, 0.10)}   # audible length of the release (s)
PLOS_LEN = {"t": 0.11, "k": 0.13, "p": 0.09}     # length kept after the burst (s); p is short and soft
PLOS_GAIN_DB = {"t": 0.0, "k": 0.0, "p": -3.0}


def _hi_env(y, sr, lo=1200, ms=2):
    from scipy.signal import butter, sosfiltfilt
    h = sosfiltfilt(butter(2, lo / (sr / 2), "high", output="sos"), y)
    fr = int(ms / 1000 * sr)
    n = len(h) // fr
    return 20 * np.log10(np.sqrt((h[: n * fr].reshape(n, fr) ** 2).mean(1)) + 1e-7), fr


def burst_metrics(y, sr):
    """Measurements of a plosive clip: audible length (ms), voiced fraction (praat pitch, audible frames), share of the
    energy below 500 Hz, spectral centroid (Hz), burst jump (dB, rise of the >1.2 kHz energy within 6 ms)."""
    import parselmouth
    y = np.asarray(y, np.float64)
    k = max(1, int(0.002 * sr))
    sm = np.sqrt(np.convolve(y ** 2, np.ones(k) / k, "same"))
    aud = np.where(sm > sm.max() * 10 ** (-35 / 20))[0]
    if len(aud) < 10:
        return dict(audible_ms=0, voiced=0.0, low500=1.0, centroid=0, jump_db=0.0)
    a0, a1 = aud[0], aud[-1]
    seg = y[a0: a1 + 1]
    p = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), max(4096, len(seg)))) ** 2
    fr = np.fft.rfftfreq(max(4096, len(seg)), 1 / sr)
    low = float(p[fr < 500].sum() / p.sum())
    cen = float((p * fr).sum() / p.sum())
    pad = int(0.08 * sr)
    snd = parselmouth.Sound(np.pad(y, (pad, pad)), sr)
    pi = snd.to_pitch_ac(time_step=0.005, pitch_floor=75, pitch_ceiling=500, voicing_threshold=0.45)
    t = pi.xs()
    f0 = pi.selected_array["frequency"]
    m = (t >= (a0 + pad) / sr) & (t <= (a1 + pad) / sr)
    voiced = float((f0[m] > 0).mean()) if m.any() else 0.0
    H, fs = _hi_env(y[max(0, a0 - int(0.01 * sr)):] + 1e-4 * np.random.default_rng(0).standard_normal(len(y) - max(0, a0 - int(0.01 * sr))), sr)
    jump = float(max((H[i] - H[max(0, i - 3)] for i in range(1, len(H))), default=0.0))
    return dict(audible_ms=round((a1 - a0) / sr * 1000), voiced=round(voiced, 2), low500=round(low, 3),
                centroid=round(cen), jump_db=round(jump, 1))


def _shape_noise(n, sr, rng, gain):
    """White noise filtered with a magnitude curve gain(f) (zero-phase, in the frequency domain)."""
    x = rng.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / sr)
    X *= gain(np.maximum(f, 1.0))
    return np.fft.irfft(X, n)


def _bump(f, c, oct_w):
    return np.exp(-(np.log2(f / c) ** 2) / (2 * oct_w ** 2))


def _hp(f, fc, order=3):
    return 1 / np.sqrt(1 + (fc / f) ** (2 * order))


def _lp(f, fc, order=2):
    return 1 / np.sqrt(1 + (f / fc) ** (2 * order))


# per sound: burst layer (filter, decay), breath layer (filter, decay, level in dB re burst)
SYN = {
    "t": dict(burst=lambda f: _hp(f, 3200) * _lp(f, 10000, 1), tb=0.006, asp=lambda f: _hp(f, 2600) * _lp(f, 9000, 1), ta=0.022, al=-10),
    "k": dict(burst=lambda f: _bump(f, 2200, 0.38) * _hp(f, 900), tb=0.011, asp=lambda f: _bump(f, 2100, 0.5) * _hp(f, 900), ta=0.036, al=-9),
    "p": dict(burst=lambda f: _hp(f, 550, 3) * _bump(f, 1000, 0.9) * _lp(f, 2600, 2), tb=0.005,
              asp=lambda f: _hp(f, 550, 3) * _bump(f, 1000, 1.0) * _lp(f, 2400, 2), ta=0.016, al=-7),
}


def synth_release(g, sr, seed, tscale=1.0, total=0.16):
    """Voiceless plosive release from shaped noise: sharp burst, then a decaying breath (a little aspiration)."""
    d = SYN[g]
    rng = np.random.default_rng(seed)
    n = int(total * sr)
    t = np.arange(n) / sr
    att = np.clip(t / 0.0012, 0, 1)
    eb = att * np.exp(-t / (d["tb"] * tscale))
    ea = att * np.exp(-t / (d["ta"] * tscale)) * 10 ** (d["al"] / 20)
    xb = _shape_noise(n, sr, rng, d["burst"])
    xa = _shape_noise(n, sr, rng, d["asp"])
    xb /= np.abs(xb).max() + 1e-9
    xa /= np.abs(xa).max() + 1e-9
    y = xb * eb + xa * ea * 1.6
    return (y / (np.abs(y).max() + 1e-9)).astype(np.float32)


def release_ok(g, m):
    lo, hi, lowmax = PLOS_TARGET[g]
    return (m["voiced"] == 0.0 and m["low500"] <= lowmax and lo <= m["centroid"] <= hi
            and PLOS_RANGE[g][0] * 1000 <= m["audible_ms"] <= PLOS_RANGE[g][1] * 1000 and m["jump_db"] >= 10)


def real_t_candidates(eng):
    """Word-final t releases of the voice: cut from the burst (first big rise of the >1.5 kHz energy after the vowel)."""
    sr = eng.sr
    for V in ["ɛ", "ɔ", "ɵ", "ɑ", "ɪ"]:
        for nz in (0.3, 0.5, 0.667, 0.8):
            for ln in (1.0, 1.4):
                a, b = eng.run(["m", "ˈ", V, "t", "."], ln, noise=nz)
                s, e = b[3][1], b[3][2]
                w0 = max(0, s - int(0.03 * sr))
                w = a[w0: min(len(a), e + int(0.03 * sr))]
                H, fr = _hi_env(w, sr, 1500)
                for i in range(3, len(H)):
                    if H[i] > H.max() - 22 and H[i] - H[i - 3] > 12:
                        o = w0 + i * fr
                        yield dict(V=V, nz=nz, ln=ln, clip=a[max(0, o - int(0.003 * sr)): o + int(0.12 * sr)].copy())
                        break


def _finish_release(y, sr, ms_total=0.11):
    y = y[: int(ms_total * sr)].copy()
    y = L.fade(y, sr, 0.0015, 0.03)
    return np.concatenate([np.zeros(int(PLOS_LEAD * sr), np.float32), y.astype(np.float32)])


def make_voiceless(eng, g):
    sr = eng.sr
    pool = []
    if g == "t":
        for c in real_t_candidates(eng):
            y = L.highpass(c["clip"], sr, 400.0)
            y = _finish_release(y, sr, PLOS_LEN[g])
            m = burst_metrics(y, sr)
            pool.append((release_ok(g, m), "real", f"{c['V']} noise {c['nz']} len {c['ln']}", y, m))
    for seed in range(12):
        for ts in (0.8, 1.0, 1.3):
            y = _finish_release(synth_release(g, sr, 100 * seed + int(ts * 10)), sr, PLOS_LEN[g] + 0.02)
            m = burst_metrics(y, sr)
            pool.append((release_ok(g, m), "synth", f"seed {seed} decay x{ts}", y, m))
    lo, hi, lowmax = PLOS_TARGET[g]
    mid = PLOS_MID[g]
    good = [c for c in pool if c[0]]
    use = [c for c in good if c[1] == "real"] or good or pool
    # closest to the middle of the target length and spectrum
    use.sort(key=lambda c: abs(c[4]["audible_ms"] - 1000 * sum(PLOS_RANGE[g]) / 2) / 40 + abs(c[4]["centroid"] - mid) / mid)
    ok, src, desc, y, m = use[0]
    return y, dict(score=round(float(use[0][4]["audible_ms"]), 1), src=src, ctx=desc, cand=f"{len(good)}/{len(pool)} pass")


def plos_candidates(eng, tokens):
    for ctx in [("ɑ", None), ("ɑ", "ɑ"), ("ɛ", None), ("ɔ", None), ("u", None), ("i", None), ("ɪ", None)]:
        for length in (1.2, 1.8):
            for t in range(2):
                ph = [ctx[0]] + tokens + ([ctx[1]] if ctx[1] else []) + ["."]
                a, b = eng.run(ph, length)
                s, e = _span(b, 1, len(tokens))
                yield dict(ctx=ctx, length=length, audio=a, span=(s, e), t=t)


def make_voiced(eng, g, tokens):
    """b, d: prevoicing + burst + at most about 28 ms of what follows (no schwa tail), chosen by the burst shape of words."""
    sr = eng.sr
    rshape, spread = ref_shape(eng, tokens, burst=True)
    pre, post = 0.012, 0.028
    best = None
    for c in plos_candidates(eng, tokens):
        s, e = c["span"]
        a = c["audio"]
        win = a[max(0, s - int(0.01 * sr)): e + int(0.06 * sr)]
        o = burst_onset(win, sr)
        clip = win[max(0, o - int(pre * sr)): o + int(post * sr)]
        if len(clip) < int(0.03 * sr):
            continue
        bshape = shape(clip, sr)
        d = shape_dist(bshape, rshape) / spread if rshape is not None else 0
        H, _ = _hi_env(clip, sr, 1200)
        jump = float(max((H[i] - H[max(0, i - 3)] for i in range(1, len(H))), default=0.0))
        score = d - 0.08 * min(jump, 25)
        if best is None or score < best[0]:
            best = (score, clip, c)
    score, clip, c = best
    y = L.fade(clip, sr, 0.004, 0.018)
    y = np.concatenate([np.zeros(int(PLOS_LEAD * sr), np.float32), y.astype(np.float32)])
    return y, dict(score=round(score, 3), ctx="".join(x for x in c["ctx"] if x), length=c["length"])


def make_plos(eng, g, tokens):
    if tokens[0] in ("b", "d"):
        return make_voiced(eng, g, tokens)
    return make_voiceless(eng, tokens[0])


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
            part = built[sub][0]
            if SOUNDS[sub][0] == "plos":
                part = part[int(PLOS_LEAD * eng.sr):]        # the lead silence belongs only at the start of a sound
            parts.append(part)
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
    kind = SOUNDS[g][0]
    y = L.highpass(y, sr, 400.0 if kind == "plos" and SOUNDS[g][1][0] in ("p", "t", "k") else 60.0)
    if kind == "plos":
        voiced = SOUNDS[g][1][0] in ("b", "d")             # very short, weak burst: a few dB hotter to be heard
        return L.normalise(y, sr, L.TARGET_RMS_DB - 1.0 + (4.0 if voiced else PLOS_GAIN_DB.get(SOUNDS[g][1][0], 0.0)))   # lead silence is kept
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
        lim = (0.03, 0.30)    # decoded mp3 incl. its ~60 ms padding: 40 ms lead silence + up to 130 ms release (was 0.14, for a cut without lead)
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
        bm = burst_metrics(y, sr)
        r.update(voiced=bm["voiced"], low500=bm["low500"], centroid=bm["centroid"], audible_ms=bm["audible_ms"])
        if tokens[0] in ("p", "t", "k"):
            if bm["voiced"] > 0.0 or bm["low500"] > PLOS_TARGET[tokens[0]][2] * 1.5:
                probs.append("voiced / low-frequency release (uh)")
            if not (PLOS_TARGET[tokens[0]][0] <= bm["centroid"] <= PLOS_TARGET[tokens[0]][1]):
                probs.append("release spectrum out of range")
            if not (PLOS_RANGE[tokens[0]][0] * 1000 - 5 <= bm["audible_ms"] <= PLOS_RANGE[tokens[0]][1] * 1000 + 10):
                probs.append("release length")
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
        if tokens[0] in ("x", "h"):
            rs = None       # Piper's own x and h are voiced; these sounds are made from a standard voiceless envelope / breath
        n = len(y)
        r["shape_dist"] = round(shape_dist(shape(y[int(n * 0.25): int(n * 0.75)], sr), rs) / spread, 2) if rs is not None else None
        if r["shape_dist"] is not None and r["shape_dist"] > 3.0:
            probs.append("differs from the sound in words")
    elif kind == "plos":
        rs, spread = ref_shape(eng, tokens, burst=True)
        if tokens[0] in ("p", "t", "k"):
            rs = None       # the in-word reference is burst + vowel onset; for p/t/k the release is checked by burst_metrics above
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
