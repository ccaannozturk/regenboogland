#!/usr/bin/env python3
"""Regenboogland voice generator: every spoken clip of the app, made offline with Piper and checked by voice_check.py.

  python tools/voice.py                  make missing or changed clips (needs content/ files; missing ones are skipped)
  python tools/voice.py --check          only list what is missing or stale (exit 1 if any), makes nothing
  python tools/voice.py --only ph/ w/k   only ids starting with a prefix (several allowed)
  python tools/voice.py --force          remake the selected ids even if unchanged
  python tools/voice.py --jobs 4         worker processes (default: cores - 2, limited by 4 GB memory)
  python tools/voice.py --slow           also make w/<word>_slow (length 1.6)
  python tools/voice.py --setup          create tools/.cache/venv, install requirements, download the voice model
  python tools/voice.py --list           print every id with its text and exit

Clips go to web/public/assets/audio/<id>.mp3 (mono mp3, about 48 kbps). Index and hashes: audio/manifest.json.
Spoken words that sound wrong are fixed in content/pronounce.json (see docs/VOICE.md).
Run it with any Python 3.10+: it starts itself again inside the venv.
"""
import argparse
import glob
import hashlib
import json
import os
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
CACHE = HERE / ".cache"
VENV = CACHE / "venv"
VENV_PY = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
CONTENT = REPO / "content"
AUDIO = REPO / "web" / "public" / "assets" / "audio"
MANIFEST = AUDIO / "manifest.json"
MODEL_BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/"

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
os.environ.setdefault("PYTHONIOENCODING", "utf-8")


# ------------------------------------------------------------------------------------------ bootstrap
def in_venv():
    return Path(sys.prefix).resolve() == VENV.resolve()


def setup():
    if not VENV_PY.exists():
        subprocess.check_call([sys.executable, "-m", "venv", str(VENV)])
    subprocess.check_call([str(VENV_PY), "-m", "pip", "install", "-q", "--upgrade", "pip"])
    subprocess.check_call([str(VENV_PY), "-m", "pip", "install", "-q", "-r", str(HERE / "requirements.txt")])
    sys.path.insert(0, str(HERE))
    import voice_lib as L
    download_model(L.VOICE)


def download_model(voice):
    import urllib.request
    d = CACHE / "models" / voice["dir"]
    d.mkdir(parents=True, exist_ok=True)
    lang = voice["dir"].split("-")[0]
    name = voice["dir"].split("-")[1]
    base = f"{MODEL_BASE}{lang.split('_')[0]}/{lang}/{name}/medium/{voice['model']}"
    for suffix in (".onnx", ".onnx.json"):
        f = d / (voice["model"] + suffix)
        if not f.exists():
            print("downloading", f.name, flush=True)
            urllib.request.urlretrieve(base + suffix, f)
    card = d / "MODEL_CARD"
    if not card.exists():
        urllib.request.urlretrieve(f"{MODEL_BASE}{lang.split('_')[0]}/{lang}/{name}/medium/MODEL_CARD", card)


def ensure_env(argv):
    if in_venv():
        return
    if not VENV_PY.exists():
        print("first run: creating the environment (a few minutes) ...", flush=True)
        setup()
    sys.exit(subprocess.call([str(VENV_PY), "-I", str(Path(__file__).resolve())] + argv))


# ------------------------------------------------------------------------------------------ content
def jload(p):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception as e:  # keep going on bad or half-written files
        print(f"warning: cannot read {p}: {e}", file=sys.stderr)
        return None


LETTER_IPA = {  # Dutch letter names as raw phonemes of the voice
    "a": "ˈ a ː", "b": "b ˈ e ː", "c": "s ˈ e ː", "d": "d ˈ e ː", "e": "ˈ e ː", "f": "ˈ ɛ f", "g": "x ˈ e ː",
    "h": "h ˈ a ː", "i": "ˈ i", "j": "j ˈ e ː", "k": "k ˈ a ː", "l": "ˈ ɛ l", "m": "ˈ ɛ m", "n": "ˈ ɛ n",
    "o": "ˈ o ː", "p": "p ˈ e ː", "q": "k ˈ y", "r": "ˈ ɛ r", "s": "ˈ ɛ s", "t": "t ˈ e ː", "u": "ˈ y",
    "v": "v ˈ e ː", "w": "ʋ ˈ e ː", "x": "ˈ ɪ k s", "y": "ˈ ɛ ɪ x r ˈ ɛ k", "z": "z ˈ ɛ t",
}


def collect():
    """Every clip the app needs: {id: {kind, text, ...}}. Missing content files are skipped."""
    from voice_ph import GRAPHEMES
    from voice_lib import number_word
    items = {}

    def add(i, kind, text, **kw):
        if text and i not in items:
            items[i] = dict(kind=kind, text=text.strip(), **kw)

    for f in ("words.json", "words-extra.json", "words-books.json"):
        d = jload(CONTENT / f)
        for e in d or []:
            if isinstance(e, dict) and isinstance(e.get("w"), str):
                add("w/" + e["w"], "w", e["w"])
    for e in jload(CONTENT / "sentences.json") or []:
        if isinstance(e, dict) and e.get("id") and e.get("t"):
            add("s/" + e["id"], "s", e["t"])
    for f in sorted(glob.glob(str(CONTENT / "books" / "*.json"))):
        b = jload(f)
        if not isinstance(b, dict) or not b.get("id"):
            continue
        for n, pg in enumerate(b.get("pages", [])):
            add(f"b/{b['id']}/{n}", "s", pg.get("t", ""))
        add(f"b/{b['id']}/title", "s", b.get("title", ""))
        for n, q in enumerate(b.get("questions", [])):
            add(f"b/{b['id']}/q{n}", "s", q.get("q", ""))
    lines = []
    for f in [CONTENT / "voice-lines.json"] + sorted(Path(p) for p in glob.glob(str(CONTENT / "voice-lines" / "*.json"))):
        if Path(f).exists():
            lines += jload(f) or []
    for e in lines:
        if isinstance(e, dict) and e.get("id") and e.get("text"):
            add("v/" + e["id"], "s", e["text"])
    for n in range(0, 101):
        add(f"n/{n}", "w", number_word(n))
    for ch, ipa in LETTER_IPA.items():
        add(f"l/{ch}", "l", ch, ipa=ipa)
    graphemes = list(GRAPHEMES)
    cur = jload(CONTENT / "curriculum.json") or {}
    for g in cur.get("groups", []):
        for x in g.get("graphemes", []):
            if x not in graphemes:
                print(f"warning: curriculum grapheme '{x}' has no ph/ recipe", file=sys.stderr)
    for g in graphemes:
        add("ph/" + g, "ph", g)
    return items


def load_pronounce():
    p = jload(CONTENT / "pronounce.json")
    return {k: v for k, v in (p or {}).items() if not k.startswith("_")} if isinstance(p, dict) else {}


def override_for(item_id, item, pron):
    """Respelling text or raw phoneme string for an item, or None."""
    for key in (item_id, item["text"].lower() if item["kind"] == "w" else None):
        if key and key in pron:
            return str(pron[key])
    return None


# ------------------------------------------------------------------------------------------ settings per attempt
VARIANTS = [  # attempt -> (length factor, noise_scale, noise_w, carrier)
    (1.0, None, None, None),
    (1.0, 0.35, 0.25, None),
    (1.05, 0.8, 0.5, None),
    (0.97, 0.5, 0.33, "Kijk,"),
    (1.0, 0.6, 0.4, "Hoor maar,"),
    (1.15, 0.4, 0.3, "Het woord is,"),
    (1.0, 0.25, 0.15, "Zeg maar,"),
    (1.1, 0.9, 0.6, "Luister,"),
]


WORD_VARIANTS = [  # attempt -> (length factor, noise_scale, noise_w, dummy sentence, aspirated p t k) for w/ n/ l/
    (1.0, None, None, "Ja dat is goed.", False),
    (1.0, None, None, "Ja dat is goed.", True),
    (1.2, None, None, "Ja dat is goed.", False),
    (1.1, 0.3, 0.2, "Kijk eens naar de mooie hond.", False),
    (1.1, 0.3, 0.2, "Ja dat is goed.", True),
    (1.0, 0.6, 0.4, "Kijk eens naar de mooie hond.", True),
    (1.3, 0.4, 0.3, "Ja dat is goed.", False),
    (0.9, None, None, "Ja dat is goed.", True),
    (1.0, None, None, "Zeg maar,", False),     # from here: cut out of a carrier phrase instead of said alone
    (1.0, None, None, "Zeg maar.", True),
    (1.2, None, None, "Zeg maar,", True),
    (1.0, 0.3, 0.2, "Zeg maar.", False),
    (1.0, None, None, "Zeg maar,", False),     # 12 = legacy recipe (version 1): carrier, 20 ms lead, old trim; still the best for many words
    # 13 and up: more word-alone recipes for the difficult words (append only: the index is stored in the manifest)
    (1.15, 0.2, 0.1, "Ja dat is goed.", False),
    (1.15, 0.2, 0.1, "Ja dat is goed.", True),
    (1.4, None, None, "Ja dat is goed.", False),
    (1.4, 0.3, 0.2, "Kijk eens naar de mooie hond.", True),
    (1.0, 0.8, 0.8, "Ja dat is goed.", False),
    (1.0, 0.8, 0.8, "Ja dat is goed.", True),
    (1.25, 0.7, 0.9, "Kijk eens naar de mooie hond.", False),
    (1.25, 0.7, 0.9, "Kijk eens naar de mooie hond.", True),
    (0.85, 0.5, 0.3, "Ja dat is goed.", False),
    (1.1, 0.5, 0.6, "Dit woord ken ik al heel lang.", False),
    (1.1, 0.5, 0.6, "Dit woord ken ik al heel lang.", True),
    (1.3, 0.1, 0.1, "Dit woord ken ik al heel lang.", False),
    (1.3, 0.1, 0.1, "Dit woord ken ik al heel lang.", True),
    (1.2, 0.9, 0.5, "Ja dat is goed.", False),
]
CARRIER_FROM = 8
LEGACY = 12


def item_hash(item_id, item, override, attempt, slow=False):
    import voice_lib as L
    from voice_ph import PH_VERSION, PLOS_VERSION, SOUNDS
    key = json.dumps([L.ENGINE_VERSION, PH_VERSION if item["kind"] == "ph" else 0, L.VOICE["model"], L.VOICE.get("speaker"),
                      L.LENGTH, L.CARRIER, item_id, item["text"], item.get("ipa"), override, attempt, slow]
                     + ([L.WORD_VERSION] if item["kind"] in ("w", "l") else [])
                     + ([PLOS_VERSION] if item["kind"] == "ph" and SOUNDS[item["text"]][0] == "plos" else []),    # words only: sentences/books/v/ph keep their hashes
                     ensure_ascii=False)
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]


# ------------------------------------------------------------------------------------------ rendering (worker side)
_ENG = None


def _engine():
    global _ENG
    if _ENG is None:
        sys.path.insert(0, str(HERE))
        import voice_lib as L
        _ENG = L.Engine()
    return _ENG


def make_word(eng, item, override, attempt, slow=False):
    """Audio of one single word / number / letter name for a given attempt (variant) number."""
    import voice_lib as L
    text = override if override and not override.startswith(("[[", "ipa:")) else item["text"]
    raw = None
    if override and override.startswith("ipa:"):
        raw = override[4:].split()
    elif override and override.startswith("[["):
        raw = override.strip("[] ").split()
    wlf, wn, wnw, dummy, asp = WORD_VARIANTS[attempt % len(WORD_VARIANTS)]
    wlen = L.LENGTH * wlf * (1.45 if slow else 1.0)
    ph = raw or (item["ipa"].split() if item["kind"] == "l" else eng.phon(text))
    if attempt % len(WORD_VARIANTS) == LEGACY:
        return L.finish(eng.word_carrier(ph, wlen, wn, wnw, dummy, 0.02, False), eng.sr, "word")
    if CARRIER_FROM <= attempt % len(WORD_VARIANTS) <= LEGACY:
        return L.finish(eng.word_carrier(ph, wlen, wn, wnw, dummy, 0.06, asp), eng.sr, "word2")
    return L.finish(eng.word_ph(ph, wlen, wn, wnw, dummy, asp), eng.sr, "word2")


def render(job):
    """Render one clip to an mp3 file. Returns a dict with id, bytes, duration or an error."""
    import numpy as np
    import voice_lib as L
    import voice_ph as P
    eng = _engine()
    item_id, item, override, attempt = job["id"], job["item"], job.get("override"), job.get("attempt", 0)
    slow = job.get("slow", False)
    lf, noise, noise_w, carrier = VARIANTS[attempt % len(VARIANTS)]
    length = L.LENGTH * lf * (1.45 if slow else 1.0)
    carrier = carrier or L.CARRIER
    kind = item["kind"]
    text = override if override and not override.startswith(("[[", "ipa:")) else item["text"]
    raw = None
    if override and override.startswith("ipa:"):
        raw = override[4:].split()
    elif override and override.startswith("[["):
        raw = override.strip("[] ").split()
    try:
        if kind == "ph":
            built = {}
            y, info = P.make_ph(eng, item["text"], built)
            y = P.finish_ph(y, eng.sr, item["text"])
        elif kind in ("l", "w"):
            y = make_word(eng, item, override, attempt, slow)
        else:
            y = eng.run(raw + ["."], length, noise, noise_w)[0] if raw else eng.sentence(text, length, noise, noise_w)
            y = L.finish(y, eng.sr, "sentence")
        mp3 = L.to_mp3_bytes(y, eng.sr)
        out = AUDIO / (item_id + ".mp3")
        out.parent.mkdir(parents=True, exist_ok=True)
        tmp = out.with_name(out.name + f".{os.getpid()}.tmp")
        tmp.write_bytes(mp3)
        os.replace(tmp, out)
        return dict(id=item_id, bytes=len(mp3), dur=round(len(y) / eng.sr, 3), hash=job["hash"], attempt=attempt)
    except Exception as e:  # report, keep the batch going
        return dict(id=item_id, error=f"{type(e).__name__}: {e}")


# ------------------------------------------------------------------------------------------ main
def pick_jobs_count(requested):
    import psutil
    n = requested or max(1, (os.cpu_count() or 4) - 2)   # leave 2 cores free
    free_gb = psutil.virtual_memory().available / 2 ** 30
    cap = int(min(3.6, free_gb * 0.7) / 0.55)             # a worker takes about 0.5 GB; stay under 4 GB in total
    return max(1, min(n, cap))


def load_manifest():
    m = jload(MANIFEST) if MANIFEST.exists() else None
    return m if isinstance(m, dict) and "clips" in m else {"voice": "", "clips": {}}


def save_manifest(m):
    import voice_lib as L
    m["voice"] = f"{L.VOICE['model']}" + (f" speaker {L.VOICE['speaker']}" if L.VOICE.get("speaker") is not None else "")
    m["clips"] = dict(sorted(m["clips"].items()))
    AUDIO.mkdir(parents=True, exist_ok=True)
    tmp = MANIFEST.with_suffix(".tmp")
    tmp.write_text(json.dumps(m, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    os.replace(tmp, MANIFEST)


def plan(only=None, slow=False, force=False):
    """Compare content against the manifest. Returns (todo jobs, all items, current manifest)."""
    items = collect()
    if slow:
        for i, it in list(items.items()):
            if it["kind"] == "w" and i.startswith("w/"):
                items[i + "_slow"] = dict(it, slow=True)
    pron = load_pronounce()
    man = load_manifest()
    todo = []
    for i, it in items.items():
        if only and not any(i.startswith(p) for p in only):
            continue
        ov = override_for(i, it, pron)
        old = man["clips"].get(i, {})
        attempt = old.get("a", 0)
        h = item_hash(i, it, ov, attempt, it.get("slow", False))
        if force or old.get("h") != h or not (AUDIO / (i + ".mp3")).exists():
            todo.append(dict(id=i, item=it, override=ov, attempt=attempt, hash=h, slow=it.get("slow", False)))
    return todo, items, man


def generate(jobs, man, workers, label=""):
    import multiprocessing as mp
    done, errors = 0, []
    t0 = time.time()
    total = len(jobs)
    if not total:
        return errors
    ctx = mp.get_context("spawn")
    with ctx.Pool(workers, initializer=_init_worker) as pool:
        for r in pool.imap_unordered(render, jobs, chunksize=2):
            done += 1
            if "error" in r:
                errors.append(r)
                print("ERROR", r["id"], r["error"], flush=True)
            else:
                man["clips"][r["id"]] = {"h": r["hash"], "d": r["dur"], "b": r["bytes"], "a": r["attempt"]}
            if done % 25 == 0 or done == total:
                rate = done / (time.time() - t0)
                print(f"{label}{done}/{total}  {rate:.1f} clips/s  eta {int((total - done) / max(rate, 1e-6))} s", flush=True)
            if done % 100 == 0:
                save_manifest(man)
    save_manifest(man)
    return errors


def _init_worker():
    sys.path.insert(0, str(HERE))


def remove_stale(items, man):
    """Manifest entries whose id no longer exists in content: reported only, never deleted."""
    return sorted(i for i in man["clips"] if i not in items and not i.endswith("_slow"))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", nargs="+", metavar="PREFIX")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--jobs", type=int)
    ap.add_argument("--slow", action="store_true")
    ap.add_argument("--prune", action="store_true", help="delete clips (and manifest entries) no longer in content; list in tools/.cache/pruned.txt")
    ap.add_argument("--setup", action="store_true")
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()
    if args.setup:
        setup()
        return 0
    sys.path.insert(0, str(HERE))
    todo, items, man = plan(args.only, args.slow, args.force)
    if args.list:
        for i, it in items.items():
            print(i, "|", it["text"])
        return 0
    kinds = {}
    for j in todo:
        kinds[j["id"].split("/")[0]] = kinds.get(j["id"].split("/")[0], 0) + 1
    stale = remove_stale(items, man)
    print(f"{len(items)} ids in content, {len(todo)} to make {kinds or ''}; {len(stale)} clips no longer used")
    if args.prune and stale:
        for i in stale:
            f = AUDIO / (i + ".mp3")
            if f.exists():
                f.unlink()
            man["clips"].pop(i, None)
        (CACHE / "pruned.txt").write_text("\n".join(stale) + "\n", encoding="utf-8")
        save_manifest(man)
        print(f"pruned {len(stale)} unused clips: {', '.join(stale[:10])}{' ...' if len(stale) > 10 else ''}")
    if args.check:
        for j in todo[:40]:
            print("  todo", j["id"])
        if len(todo) > 40:
            print(f"  ... and {len(todo) - 40} more")
        return 1 if todo else 0
    if not todo:
        print("nothing to do")
        return 0
    import voice_lib as L
    if not (CACHE / "models" / L.VOICE["dir"]).exists():
        download_model(L.VOICE)
    workers = pick_jobs_count(args.jobs)
    # long jobs first (letter sounds, sentences) so the pool finishes evenly
    order = {"ph": 0, "b": 1, "s": 1, "v": 2, "w": 3, "n": 3, "l": 3}
    todo.sort(key=lambda j: (order.get(j["id"].split("/")[0], 4), j["id"]))
    print(f"{workers} worker processes", flush=True)
    errors = generate(todo, man, workers)
    total = sum(f.stat().st_size for f in AUDIO.rglob("*.mp3"))
    print(f"done: {len(todo) - len(errors)} made, {len(errors)} errors; audio folder {total / 2 ** 20:.1f} MB")
    return 1 if errors else 0


if __name__ == "__main__":
    ensure_env(sys.argv[1:])
    sys.exit(main())
