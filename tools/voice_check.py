#!/usr/bin/env python3
"""Checks every generated clip: speech recognition (faster-whisper), duration, peak, silence, total size; letter sounds.

  python tools/voice_check.py                    check all clips (resumable: transcripts are cached per clip hash)
  python tools/voice_check.py --fix              also regenerate failing clips with other settings (up to --tries rounds)
  python tools/voice_check.py --only w/k s/      only ids starting with these prefixes
  python tools/voice_check.py --ph               letter sounds: objective measurements (add --blend for the slow blending test)
  python tools/voice_check.py --workers 3        parallel speech-recognition processes (default 3)
  python tools/voice_check.py --model medium     recognition model (default small; medium is slower but stricter)

Reports: tools/.cache/check/report.md and report.json (failures, measurements). Exit code 1 when clips remain failing.
Word clips pass when the recognised word is the word, a homophone or a spelling variant. Sentences pass with a few
word errors (edit distance up to 20 percent of the words, at least 1).
"""
import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import voice as V  # noqa: E402  (also bootstraps nothing: only functions are used)

CHECK = V.CACHE / "check"
ASR_CACHE = CHECK / "asr-cache.jsonl"
GAP = 0.8                 # seconds of silence between clips inside one recognition window
WINDOW = 24.0             # seconds of audio per recognition call (Whisper window is 30 s)


# ------------------------------------------------------------------------------------------ text matching
def phon_key(w):
    """Crude Dutch sound key so homophones and spelling variants compare equal (not for deciding long vs short vowel)."""
    import re
    w = w.lower()
    for a, b in (("ij", "ei"), ("au", "ou"), ("ch", "g"), ("ck", "k"), ("ph", "f"), ("qu", "kw"), ("x", "ks"), ("dt", "t"),
                 ("ië", "ie"), ("eeuw", "eeuw"), ("sj", "sj")):
        w = w.replace(a, b)
    w = re.sub(r"c(?=[aou])", "k", w)
    w = re.sub(r"([bdfgklmnprstvz])\1+", r"\1", w)          # double consonants
    w = re.sub(r"[dtkp]$", lambda m: {"d": "t", "b": "p"}.get(m.group(0), m.group(0)), w)
    w = re.sub(r"b$", "p", w)
    w = re.sub(r"v$", "f", w)
    w = re.sub(r"z$", "s", w)
    w = re.sub(r"g$", "g", w)
    return w


# Spellings that sound the same (checked by ear: not recognition errors). Keys and values are normalised words.
SAME_SOUND = {"clown": "klon", "vlok": "vlog", "ze": "zee", "cupcake": "kupkaken", "microfoon": "mikrofon",
              "microscoop": "microscope mikroskoop", "xylofoon": "silofoon xylophone", "saxofoon": "zaksofoon saxophone",
              "broccoli": "brokkoli", "megafoon": "megaphone", "paperclip": "paperklip", "bioscoop": "bioscope",
              "frisbee": "frisbe", "roze": "rose", "pony": "poni", "prinses": "princes", "walvis": "walfis",
              "thermometer": "termometer", "thee": "tee", "ezel": "esel", "perzik": "persik", "pompoen": "pompoon",
              "shirt": "schiert"}


def word_ok(expected, got_tokens):
    import voice_lib as L
    got_tokens = [t.replace("\ufffd", "e") for t in got_tokens]     # broken diaeresis from the recogniser
    exp = L.norm_tokens(expected)
    if len(exp) == 1 and exp[0] in SAME_SOUND and any(v in ["".join(got_tokens)] + list(got_tokens) for v in SAME_SOUND[exp[0]].split()):
        return True, ""
    if not exp:
        return True, ""
    got = [t for t in got_tokens]
    if exp == got:
        return True, ""
    ek = [phon_key(t) for t in exp]
    gk = [phon_key(t) for t in got]
    if ek == gk or "".join(ek) == "".join(gk):
        return True, ""
    # recognised words merged or split ("zon bril" vs "zonbril") or one extra filler word around the right one
    if len(exp) == 1 and ek[0] in gk:
        return True, ""
    return False, " ".join(got)


def sentence_ok(expected, got_tokens):
    import voice_lib as L
    exp = L.norm_tokens(expected)
    d = L.edit_distance([phon_key(t) for t in exp], [phon_key(t) for t in got_tokens])
    return d <= max(1, round(0.2 * len(exp))), d


# ------------------------------------------------------------------------------------------ recognition
def load_asr(model, threads):
    from faster_whisper import WhisperModel
    return WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=threads, download_root=str(V.CACHE / "whisper"))


def transcribe_group(m, clips, sr=16000):
    """clips: list of float32 arrays at 16 kHz. Returns list of token lists (one per clip), by word time stamps."""
    import numpy as np
    import voice_lib as L
    sil = np.zeros(int(GAP * sr), np.float32)
    lead = np.zeros(int(0.3 * sr), np.float32)
    parts, bounds, t = [lead], [], 0.3
    for c in clips:
        bounds.append((t, t + len(c) / sr))
        parts += [c, sil]
        t += len(c) / sr + GAP
    audio = np.concatenate(parts + [lead]).astype(np.float32)
    segs, _ = m.transcribe(audio, language="nl", beam_size=5, vad_filter=False, condition_on_previous_text=False,
                           temperature=0, word_timestamps=True)
    words = []
    for s in segs:
        for w in (s.words or []):
            words.append((w.start, w.end, w.word))
    out = [[] for _ in clips]
    for (a, b, w) in words:
        mid = (a + b) / 2
        k = min(range(len(bounds)), key=lambda i: 0 if bounds[i][0] - 0.25 <= mid <= bounds[i][1] + 0.35
                else min(abs(mid - bounds[i][0]), abs(mid - bounds[i][1])) + 1)
        out[k] += L.norm_tokens(w)
    return out


def groups_of(clips, maxsec):
    """Greedy groups of (id, dur) whose total (with gaps) stays under maxsec; words are also limited to 5 per group."""
    out, cur, tot = [], [], 0.0
    for cid, dur in clips:
        limit = 5 if cid.startswith(("w/", "n/", "l/")) else 99
        if cur and (tot + dur + GAP > maxsec or len(cur) >= limit):
            out.append(cur)
            cur, tot = [], 0.0
        cur.append((cid, dur))
        tot += dur + GAP
    if cur:
        out.append(cur)
    return out


def asr_worker(part, nparts, ids, hashes, model, threads, outfile):
    """Recognise this part of the ids; append {id, h, tokens} lines to outfile."""
    import voice_lib as L
    m = load_asr(model, threads)
    mine = [i for k, i in enumerate(ids) if k % nparts == part]
    # group by kind so a window holds similar clips
    mine.sort(key=lambda i: (i.split("/")[0] in ("w", "n", "l"), i))
    clips = []
    for i in mine:
        try:
            y = L.mp3_to_array(V.AUDIO / (i + ".mp3"), 16000)
            clips.append((i, y, len(y) / 16000))
        except Exception as e:
            print("cannot decode", i, e, flush=True)
    byid = {c[0]: c for c in clips}
    done = 0
    t0 = time.time()
    with open(outfile, "a", encoding="utf-8") as f:
        for g in groups_of([(c[0], c[2]) for c in clips], WINDOW):
            toks = transcribe_group(m, [byid[i][1] for i, _ in g])
            for (i, _), tk in zip(g, toks):
                f.write(json.dumps(dict(id=i, h=hashes[i], tokens=tk), ensure_ascii=False) + "\n")
            f.flush()
            done += len(g)
            if done % 50 < len(g):
                print(f"part {part}: {done}/{len(clips)}  {time.time() - t0:.0f} s", flush=True)


def load_cache():
    cache = {}
    if ASR_CACHE.exists():
        for line in ASR_CACHE.read_text(encoding="utf-8").splitlines():
            try:
                r = json.loads(line)
                cache[(r["id"], r["h"])] = r["tokens"]
            except Exception:
                pass
    return cache


def run_asr(ids, man, model, workers):
    """Make sure a transcript exists for every id at its current hash; returns {id: tokens}."""
    CHECK.mkdir(parents=True, exist_ok=True)
    cache = load_cache()
    todo = [i for i in ids if (i, man["clips"][i]["h"]) not in cache]
    print(f"recognition: {len(ids) - len(todo)} cached, {len(todo)} to do", flush=True)
    if todo:
        hashes = {i: man["clips"][i]["h"] for i in todo}
        threads = max(1, ((os.cpu_count() or 4) - 2) // workers)
        outs = [CHECK / f"part-{p}.jsonl" for p in range(workers)]
        for o in outs:
            o.unlink(missing_ok=True)
        procs = []
        for p in range(workers):
            args = [sys.executable, "-I", str(Path(__file__).resolve()), "--asr-part", f"{p}/{workers}", "--model", model,
                    "--threads", str(threads), "--ids-file", str(CHECK / "todo.json"), "--out", str(outs[p])]
            (CHECK / "todo.json").write_text(json.dumps(dict(ids=todo, hashes=hashes)), encoding="utf-8")
            procs.append(subprocess.Popen(args))
        for pr in procs:
            pr.wait()
        with open(ASR_CACHE, "a", encoding="utf-8") as f:
            for o in outs:
                if o.exists():
                    f.write(o.read_text(encoding="utf-8"))
        cache = load_cache()
    return {i: cache.get((i, man["clips"][i]["h"])) for i in ids}


# ------------------------------------------------------------------------------------------ signal checks
def signal_checks(ids, man, items):
    import numpy as np
    import voice_lib as L
    problems = {}
    total = 0
    for i in ids:
        p = V.AUDIO / (i + ".mp3")
        if not p.exists():
            problems[i] = ["missing file"]
            continue
        total += p.stat().st_size
        kind = i.split("/")[0]
        y = L.mp3_to_array(p, 22050)
        sr = 22050
        pr = []
        dur = len(y) / sr
        peak = float(np.abs(y).max()) if len(y) else 0
        if peak >= 0.995:
            pr.append(f"clipping (peak {peak:.3f})")
        if peak < 0.12:
            pr.append(f"very quiet (peak {peak:.3f})")
        if kind == "ph":
            continue
        if dur < 0.2:
            pr.append(f"too short ({dur:.2f} s)")
        maxd = {"w": 4.0, "n": 3.0, "l": 2.5}.get(kind, 20.0)
        if dur > maxd:
            pr.append(f"too long ({dur:.1f} s)")
        db, fr = L.frame_db(y, sr, 0.01)
        act = np.where(db > db.max() - 40)[0]
        if len(act):
            lead, tail = act[0] * 0.01, (len(db) - 1 - act[-1]) * 0.01
            if lead > 0.25:
                pr.append(f"leading silence {lead:.2f} s")
            if tail > 0.35:
                pr.append(f"trailing silence {tail:.2f} s")
            if (db < db.max() - 40).mean() > 0.6 and dur > 0.8:
                pr.append("mostly silence")
        g = L.gated_rms_db(y, sr)
        if not (L.TARGET_RMS_DB - 4 <= g <= L.TARGET_RMS_DB + 3):
            pr.append(f"loudness {g:.1f} dB")
        if kind in ("s", "b", "v"):
            exp = items.get(i, {}).get("text", "")
            n = max(1, len(exp.split()))
            if dur / n > 1.2 or dur / n < 0.18:
                pr.append(f"rate {dur / n:.2f} s per word")
        if pr:
            problems[i] = pr
    return problems, total


# ------------------------------------------------------------------------------------------ letter sounds
def check_ph(model, blend=False):
    import numpy as np
    import soundfile  # noqa: F401
    import voice_lib as L
    import voice_ph as P
    eng = L.Engine()
    clips = {}
    for g in P.GRAPHEMES:
        f = V.AUDIO / "ph" / (g + ".mp3")
        if f.exists():
            clips[g] = L.mp3_to_array(f, eng.sr)
    rows = {g: P.analyse(eng, g, y) for g, y in clips.items()}
    conf, close = P.vowel_separation(eng, {g: y for g, y in clips.items() if P.SOUNDS[g][0] == "vowel"})
    if not blend:       # the blending test (speech recogniser on blended letter sounds) takes about 9 minutes: opt in with --blend
        out = dict(rows=rows, confusions=conf, closest_vowel_pairs=close, blend_ok=None, blend_n=0, blend=[])
        (CHECK / "ph_report.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, default=float), encoding="utf-8")
        print_ph(out)
        return out
    # blending test: concatenate the letter sounds of real words and let the recogniser decide
    words = []
    for f in ("words.json", "words-extra.json"):
        for e in V.jload(V.CONTENT / f) or []:
            gs = e.get("g")
            if gs and 3 <= len(gs) <= 4 and all(x in clips for x in gs) and len(e["w"]) <= 6 and e["w"].isalpha():
                words.append((e["w"], gs))
    rng = np.random.default_rng(7)
    rng.shuffle(words)
    seen, test = set(), []
    for w, gs in words:
        if w not in seen:
            seen.add(w)
            test.append((w, gs))
        if len(test) == 30:
            break
    m = load_asr(model, max(1, (os.cpu_count() or 4) - 2))
    sr16 = 16000
    blended = []
    for w, gs in test:
        parts = []
        for x in gs:
            y = L.mp3_to_array(V.AUDIO / "ph" / (x + ".mp3"), sr16)
            kind = P.SOUNDS[x][0]
            if kind != "plos":
                y = y[: int(0.34 * sr16)]
                y = L.fade(y, sr16, 0.01, 0.06)
            parts.append(y)
        out = parts[0]
        for p_ in parts[1:]:                       # 25 ms overlap, like a child sliding the sounds together
            n = int(0.025 * sr16)
            ov = out[-n:] * np.linspace(1, 0, n) + p_[:n] * np.linspace(0, 1, n) if len(out) >= n and len(p_) >= n else 0
            out = np.concatenate([out[:-n], ov, p_[n:]]) if isinstance(ov, np.ndarray) else np.concatenate([out, p_])
        blended.append(out.astype(np.float32))
    ok, detail = 0, []
    for k in range(0, len(test), 5):
        toks = transcribe_group(m, blended[k: k + 5])
        for (w, gs), tk in zip(test[k: k + 5], toks):
            good, got = word_ok(w, tk)
            ok += good
            detail.append((w, "+".join(gs), " ".join(tk), good))
    out = dict(rows=rows, confusions=conf, closest_vowel_pairs=close, blend_ok=ok, blend_n=len(test), blend=detail)
    (CHECK / "ph_report.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, default=float), encoding="utf-8")
    print_ph(out)
    return out


def print_ph(out):
    print(f"{'g':4} {'kind':6} {'dur':>5} {'peak':>5} {'click':>5} {'tail':>5} {'fdist':>5} {'shape':>5}  problems")
    for g, r in out["rows"].items():
        print(f"{g:4} {r['kind']:6} {r['dur']:5.2f} {r['peak']:5.2f} {r['click']:5.1f} {str(r.get('tail_shift', '')):>5} "
              f"{str(r.get('fdist', '')):>5} {str(r.get('shape_dist', '')):>5}  {', '.join(r['problems'])}")
    print("vowels recognised as another vowel:", out["confusions"] or "none", "| closest pairs:", out["closest_vowel_pairs"])
    print(f"blending: {out['blend_ok']}/{out['blend_n']} recognised" if out["blend_n"] else "blending test not run (--blend)")
    for w, gs, got, good in out["blend"]:
        if not good:
            print(f"   {w} ({gs}) heard as '{got}'")


# ------------------------------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", nargs="+", metavar="PREFIX")
    ap.add_argument("--fix", action="store_true")
    ap.add_argument("--tries", type=int, default=4)
    ap.add_argument("--ph", action="store_true")
    ap.add_argument("--blend", action="store_true", help="with --ph: also run the (slow, unreliable) blending test")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--model", default="small")
    ap.add_argument("--threads", type=int, default=2)
    ap.add_argument("--asr-part")
    ap.add_argument("--ids-file")
    ap.add_argument("--out")
    a = ap.parse_args()
    if a.asr_part:
        p, n = map(int, a.asr_part.split("/"))
        d = json.loads(Path(a.ids_file).read_text(encoding="utf-8"))
        asr_worker(p, n, d["ids"], d["hashes"], a.model, a.threads, a.out)
        return 0
    CHECK.mkdir(parents=True, exist_ok=True)
    if a.ph:
        check_ph(a.model, a.blend)
        return 0
    items = V.collect()
    man = V.load_manifest()
    ids = sorted(i for i in man["clips"] if i in items and (V.AUDIO / (i + ".mp3")).exists()
                 and (not a.only or any(i.startswith(p) for p in a.only)))
    missing = sorted(i for i in items if i not in man["clips"] or not (V.AUDIO / (i + ".mp3")).exists())
    if a.only:
        missing = [i for i in missing if any(i.startswith(p) for p in a.only)]
    sig, total = signal_checks(ids, man, items)
    report = dict(checked=len(ids), missing=missing, signal=sig)
    fails = {}
    for rnd in range(1, (a.tries if a.fix else 1) + 1):
        check_ids = [i for i in ids if i.split("/")[0] != "ph"]
        if rnd > 1:
            check_ids = sorted(fails)
        trans = run_asr(check_ids, man, a.model, a.workers)
        new = {} if rnd == 1 else dict(fails)
        for i in check_ids:
            tk = trans.get(i)
            if tk is None:
                continue
            kind = i.split("/")[0]
            if kind in ("w", "n", "l"):
                ok, got = word_ok(items[i]["text"] if kind != "n" else __import__("voice_lib").number_word(int(i[2:])), tk)
            else:
                ok, got = sentence_ok(items[i]["text"], tk)
                got = " ".join(tk)
            if ok:
                new.pop(i, None)
            else:
                new[i] = dict(expected=items[i]["text"], heard=got if isinstance(got, str) else " ".join(tk))
        fails = new
        print(f"round {rnd}: {len(fails)} clips fail recognition", flush=True)
        if not a.fix or not fails or rnd == a.tries:
            break
        # regenerate the failures with the next setting variant
        pron = V.load_pronounce()
        jobs = []
        for i in sorted(fails):
            it = items[i]
            att = man["clips"][i].get("a", 0) + 1
            ov = V.override_for(i, it, pron)
            jobs.append(dict(id=i, item=it, override=ov, attempt=att, hash=V.item_hash(i, it, ov, att), slow=False))
        V.generate(jobs, man, V.pick_jobs_count(None), label="regenerate ")
    report["recognition_fail"] = fails
    # total size
    size_mb = sum(f.stat().st_size for f in V.AUDIO.rglob("*.mp3")) / 2 ** 20
    report["size_mb"] = round(size_mb, 1)
    counts = {}
    for i in ids:
        counts[i.split("/")[0]] = counts.get(i.split("/")[0], 0) + 1
    report["counts"] = counts
    (CHECK / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    lines = [f"# Voice check", f"- clips checked {len(ids)} {counts}; missing {len(missing)}; size {size_mb:.1f} MB (target < 45)",
             f"- recognition failures {len(fails)}; signal problems {len(sig)}"]
    for i, r in sorted(fails.items()):
        lines.append(f"  - FAIL {i}: expected '{r['expected']}' heard '{r['heard']}'")
    for i, pr in sorted(sig.items()):
        lines.append(f"  - SIGNAL {i}: {', '.join(pr)}")
    for i in missing[:50]:
        lines.append(f"  - MISSING {i}")
    (CHECK / "report.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines[:60]))
    if len(lines) > 60:
        print(f"... full list in {CHECK / 'report.md'}")
    return 1 if fails or sig or missing else 0


if __name__ == "__main__":
    if not V.in_venv():
        if not V.VENV_PY.exists():
            V.setup()
        sys.exit(subprocess.call([str(V.VENV_PY), "-I", str(Path(__file__).resolve())] + sys.argv[1:]))
    sys.exit(main())
