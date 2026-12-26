#!/usr/bin/env python3
"""Letter sounds of the plosives (ph/k c q p t b d): render several takes, measure them, pick the clearest, install.

The sound is the real voice saying the consonant plus a very short "uh" (voice_ph.spoken_plos; the bare release was
only a tick on a tablet). Piper varies per run, so several takes are rendered and judged:
  burst   time of the burst (jump of the energy above 1.2 kHz)
  asp     ms from burst to the start of the vowel (breath): p, t aspirated (>= 25 ms), b, d short (< 20 ms)
  cen     spectral centroid (>200 Hz) from the burst to the vowel, 30 ms at most: t high (> 3.5 kHz), p and b low (< 2 kHz); Piper's d is a soft burst (1.2-1.8 kHz at best), still above b (0.4-0.9 kHz)
  rel     burst level against the loudest part of the clip (dB), aud: audible length (ms, > -35 dB), peak
Whisper small is an extra, advisory opinion (log-prob of "puh/tuh/kuh/buh/duh", minus the column mean over a
balanced set, because the raw values favour "duh").

  python tools/voice_plos.py takes p t b d --n 20 [--start 0]  render + measure, write tools/.cache/plos/<g>/take<i>.mp3
  python tools/voice_plos.py judge p t b d --top 4    whisper on the best takes (needs the takes folder)
  python tools/voice_plos.py install p t b d          copy chosen takes (tools/.cache/plos/chosen.json) to the
                                                      clips and the manifest (k, c, q use the approved K clip)
k, c and q always use the approved clip tools/.cache/k-test/A-voice-short.mp3 byte for byte.
"""
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
OUT = HERE / ".cache" / "plos"
KCLIP = HERE / ".cache" / "k-test" / "A-voice-short.mp3"
LIMITS = {"p": dict(asp=(25, 90), cen=(0, 2000)), "t": dict(asp=(25, 90), cen=(3500, 99999)),
          "k": dict(asp=(25, 90), cen=(1500, 3500)), "b": dict(asp=(-80, 20), cen=(0, 2000)),
          "d": dict(asp=(-80, 20), cen=(1200, 99999))}


def measure(y, sr):
    """Measurements of a finished clip (float array)."""
    import parselmouth
    from scipy.signal import butter, sosfiltfilt
    y = np.asarray(y, np.float64)
    fr = int(0.002 * sr)
    n = len(y) // fr
    env = np.sqrt((y[: n * fr].reshape(n, fr) ** 2).mean(1)) + 1e-9
    aud = np.where(env > env.max() * 10 ** (-35 / 20))[0]
    a0, a1 = aud[0] * fr, (aud[-1] + 1) * fr
    h = sosfiltfilt(butter(2, 1200 / (sr / 2), "high", output="sos"), y)
    he = 20 * np.log10(np.sqrt((h[: n * fr].reshape(n, fr) ** 2).mean(1)) + 1e-6)
    i0 = max(0, aud[0] - 3)
    bi = i0 + int(np.argmax([he[i] - he[max(0, i - 2)] for i in range(i0, min(n, i0 + 40))]))   # steepest rise
    burst = bi * fr
    pad = int(0.05 * sr)
    pi = parselmouth.Sound(np.pad(y, (pad, pad)), sr).to_pitch_ac(time_step=0.005, pitch_floor=75, pitch_ceiling=450,
                                                                  voicing_threshold=0.5)
    f0, t = pi.selected_array["frequency"], pi.xs() - pad / sr
    vo = [tt for tt, f in zip(t, f0) if f > 0 and tt >= burst / sr - 0.02]
    von = vo[0] if vo else None
    asp = round((von - burst / sr) * 1000) if von is not None else None
    end = burst + int(min(0.03, max(0.008, (von - burst / sr) - 0.003 if von else 0.02)) * sr)    # burst up to the vowel
    seg = sosfiltfilt(butter(2, 200 / (sr / 2), "high", output="sos"), y)[max(0, burst - int(0.002 * sr)): end]
    p = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), 4096)) ** 2
    cen = float((p * np.fft.rfftfreq(4096, 1 / sr)).sum() / p.sum())
    rel = round(float(he[bi: bi + 8].max() - he.max()), 1)
    return dict(burst=round(burst / sr, 3), asp=asp, cen=round(cen), rel=rel, aud=round((a1 - a0) / sr * 1000),
                peak=round(float(np.abs(y).max()), 2), dur=round(len(y) / sr, 2))


def score(g, m):
    """Lower is better; None when the take fails a hard limit."""
    L = LIMITS[g]
    if m["asp"] is None or m["peak"] >= 0.99 or not (130 <= m["aud"] <= 300):
        return None
    s = 0.0
    lo, hi = L["asp"]
    s += max(0, lo - m["asp"], m["asp"] - hi) / 10
    lo, hi = L["cen"]
    s += max(0, lo - m["cen"], m["cen"] - hi) / 500
    s += max(0, -12 - m["rel"]) / 3
    return round(s, 2)


def all_rows(g):
    rows = []
    for f in sorted((OUT / g).glob("measures*.json")):
        rows += json.loads(f.read_text())
    for r in rows:
        r["score"] = score(g, r)       # the limits may have changed since the take was measured
    return rows


def takes(letters, n, start=0):
    import voice_lib as L
    import voice_ph as P
    eng = L.Engine()
    res = {}
    for g in letters:
        (OUT / g).mkdir(parents=True, exist_ok=True)
        rows = []
        for i in range(start, start + n):
            y = P.finish_ph(P.spoken_plos(eng, g), eng.sr, g)
            (OUT / g / f"take{i}.mp3").write_bytes(L.to_mp3_bytes(y, eng.sr))
            m = measure(y, eng.sr)
            m["i"], m["score"] = i, score(g, m)
            rows.append(m)
            print(g, m, flush=True)
        res[g] = rows
        (OUT / g / f"measures{start}.json").write_text(json.dumps(rows))
    return res


def mp3_measure(path):
    import voice_lib as L
    y = L.mp3_to_array(Path(path).read_bytes(), 22050)
    return measure(y, 22050)


def judge(letters, top):
    import ctranslate2
    import voice_best as B
    import voice_lib as L
    from faster_whisper.audio import pad_or_trim
    J = B.Judge(2)
    words = {c: c + "uh" for c in "ptkbd"}

    def lps(blob):
        y = L.mp3_to_array(blob, 16000)
        z = np.zeros(8000, np.float32)
        f = pad_or_trim(J.small.feature_extractor(np.concatenate([z, y, z]).astype(np.float32)), 3000)[None]
        e = J.small.model.encode(ctranslate2.StorageView.from_array(np.ascontiguousarray(f)), to_cpu=True)
        e = ctranslate2.StorageView.from_array(np.ascontiguousarray(np.array(e)))
        return np.array([float(np.sum(np.log(np.maximum(np.array(J.small.model.align(
            e, J.prefix, [J.tok.encode(" " + words[c], add_special_tokens=False).ids], 1500)[0].text_token_probs[:-1]), 1e-9))))
            for c in "ptkbd"])

    cands = {}
    for g in letters:
        rows = [r for r in all_rows(g) if r["score"] is not None]
        rows.sort(key=lambda r: r["score"])
        for r in rows[:top]:
            cands[(g, r["i"])] = (OUT / g / f"take{r['i']}.mp3").read_bytes()
    base = {("k", 0): KCLIP.read_bytes()}
    for g in "ptbd":
        if g not in letters:        # balance the column mean with the old/previous clips of the other letters
            for j in range(4):
                f = OUT / g / f"take{j}.mp3"
                if f.exists():
                    base[(g, j)] = f.read_bytes()
    allc = {**cands, **base}
    L_ = {k: lps(v) for k, v in allc.items()}
    mean = np.mean(list(L_.values()), axis=0)
    out = {}
    for (g, i), v in L_.items():
        c = v - mean
        if (g, i) not in cands:
            if g == "k":
                print("approved k: margin", round(float(c[2] - np.delete(c, 2).max()), 2))
            continue
        j = "ptkbd".index(g)
        o = np.delete(c, j)
        out[f"{g}{i}"] = round(float(c[j] - o.max()), 2)
        print(g, i, "margin", out[f"{g}{i}"], "best other", "ptkbd"[[x for x in range(5) if x != j][int(np.argmax(o))]], flush=True)
    (OUT / "whisper.json").write_text(json.dumps(out))


def install(letters):
    """Write the chosen takes (chosen.json: {"p": 3, ...}) and k/c/q (approved clip) to the clips and the manifest."""
    import shutil
    import voice
    import voice_lib as L
    chosen = json.loads((OUT / "chosen.json").read_text())
    items = voice.collect()
    pron = voice.load_pronounce()
    man = voice.load_manifest()
    for g in letters:
        i = "ph/" + g
        dst = voice.AUDIO / (i + ".mp3")
        if g in "kcq":
            shutil.copyfile(KCLIP, dst)
        else:
            shutil.copyfile(OUT / g / f"take{chosen[g]}.mp3", dst)
        blob = dst.read_bytes()
        d = 0.4        # spoken_plos: 0.12 s silence + 0.20 s consonant and "uh" + 0.08 s silence (exact, before the mp3)
        h = voice.item_hash(i, items[i], voice.override_for(i, items[i], pron), 0)
        man["clips"][i] = {"h": h, "d": d, "b": len(blob), "a": 0}
        print(i, h, d, len(blob))
    for i, e in man["clips"].items():       # fix wrong byte sizes of the other ph clips
        f = voice.AUDIO / (i + ".mp3")
        if i.startswith("ph/") and f.exists() and e["b"] != f.stat().st_size:
            print("fix size", i, e["b"], "->", f.stat().st_size)
            e["b"] = f.stat().st_size
            e["d"] = round(len(L.mp3_to_array(f.read_bytes(), 22050)) / 22050 - 0.06, 2)    # decoded length minus mp3 padding (+-0.03)
    voice.save_manifest(man)


if __name__ == "__main__":
    a = sys.argv[1:]
    cmd = a[0] if a else ""
    ls = [x for x in a[1:] if x in list("ptkbdcq")]
    n = int(a[a.index("--n") + 1]) if "--n" in a else 20
    start = int(a[a.index("--start") + 1]) if "--start" in a else 0
    top = int(a[a.index("--top") + 1]) if "--top" in a else 4
    if cmd == "takes":
        takes(ls, n, start)
    elif cmd == "judge":
        judge(ls, top)
    elif cmd == "install":
        install(ls)
    else:
        print(__doc__)
