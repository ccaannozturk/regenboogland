#!/usr/bin/env python
"""Compare Piper Dutch voices by measurement (speech recognition, pitch, rate, noise, clipping).

Usage (inside tools/.cache/venv):
  python tools/voice_compare.py scan-mls            # F0 of every mls speaker, 1 sentence each
  python tools/voice_compare.py run <voice> [speaker] [--length 1.15]
  python tools/voice_compare.py report
Results go to tools/.cache/compare/results.json and wavs next to it.
"""
import json, os, re, sys, time, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
os.environ.setdefault("HF_HOME", str(CACHE / "hf"))
import numpy as np
import soundfile as sf

MODELS = CACHE / "models"
OUT = CACHE / "compare"
OUT.mkdir(parents=True, exist_ok=True)
RES = OUT / "results.json"

WORDS = """kat maan roos vis bos bus bed pen zon boom vuur huis muis kaas boot neus been hond
schaap sneeuw school stoel appel banaan fiets koe boek tien zes zeven acht negen pop auto
ijs regen ring vork lamp tand berg klok vogel paard ei wolk gras drie vier mond lang vinger
water brood tuin sok kam pet zeep jas""".split()
assert len(WORDS) == 60, len(WORDS)

SENTENCES = [
    "De kat zit op de mat.",
    "Mila heeft een rode bal.",
    "Kijk, de zon schijnt aan de blauwe lucht.",
    "Wij gaan vandaag naar de speeltuin.",
    "De vogel zingt een mooi liedje in de boom.",
    "Ik zie een grote vis in het water.",
    "Heb je zin om een boek te lezen?",
    "Het paard eet gras in de wei.",
    "Pak jij de appel en de banaan?",
    "Wat een leuke hond is dat!",
    "Luister goed en tik op het juiste plaatje.",
    "Dat heb je heel goed gedaan.",
    "Op school leren wij lezen en schrijven.",
    "De maan en de sterren staan aan de hemel.",
    "Zoek de letter die je hoort.",
    "Mijn moeder bakt een lekkere taart.",
    "Hoeveel vingers zie je hier?",
    "In de winter valt er soms sneeuw.",
    "Samen maken we een regenboog.",
    "Probeer het nog een keer, het lukt je vast.",
]


def norm(s):
    s = unicodedata.normalize("NFKD", s.lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9 ]+", " ", s).split()


def edit(a, b):
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        p, d[0] = d[0], i
        for j in range(1, len(b) + 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1]))
    return d[len(b)]


def load_voice(name):
    from piper import PiperVoice
    d = MODELS / name
    onnx = next(d.glob("*.onnx"))
    return PiperVoice.load(str(onnx), config_path=str(onnx) + ".json")


def synth(voice, text, speaker=None, length=1.15, noise=None, noise_w=None):
    from piper import SynthesisConfig
    cfg = SynthesisConfig(speaker_id=speaker, length_scale=length, noise_scale=noise,
                          noise_w_scale=noise_w, normalize_audio=False)
    parts = [c.audio_float_array for c in voice.synthesize(text, cfg)]
    return np.concatenate(parts).astype(np.float32), voice.config.sample_rate


def f0_stats(y, sr):
    import parselmouth
    snd = parselmouth.Sound(y.astype(np.float64), sr)
    p = snd.to_pitch(time_step=0.01, pitch_floor=75, pitch_ceiling=450)
    f = p.selected_array["frequency"]
    f = f[f > 0]
    if len(f) < 5:
        return 0.0, 0.0
    return float(np.median(f)), float(np.std(f))


def quality(y, sr):
    peak = float(np.max(np.abs(y)) + 1e-9)
    fr = int(0.02 * sr)
    n = len(y) // fr
    rms = np.sqrt((y[: n * fr].reshape(n, fr) ** 2).mean(1)) + 1e-9
    db = 20 * np.log10(rms)
    noise_db = float(np.percentile(db, 10))
    speech_db = float(np.percentile(db, 90))
    return dict(peak=peak, clip=float((np.abs(y) > 0.99 * peak).mean()) if peak >= 0.99 else 0.0,
                snr=speech_db - noise_db, dur=len(y) / sr)


def whisper():
    from faster_whisper import WhisperModel
    return WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=6,
                        download_root=str(CACHE / "whisper"))


def asr(model, y, sr, prompt=None):
    import scipy.signal as ss
    if sr != 16000:
        y = ss.resample_poly(y, 16000, sr)
    y = np.concatenate([np.zeros(4000), y, np.zeros(4000)]).astype(np.float32)
    segs, _ = model.transcribe(y, language="nl", beam_size=5, vad_filter=False,
                               condition_on_previous_text=False, initial_prompt=prompt, temperature=0)
    return " ".join(s.text for s in segs).strip()


def run(voice_name, speaker=None, length=1.15, words=WORDS, sents=SENTENCES):
    tag = voice_name + (f"@{speaker}" if speaker is not None else "") + f"@{length}"
    v = load_voice(voice_name)
    m = whisper()
    od = OUT / tag.replace("@", "_")
    od.mkdir(exist_ok=True)
    wres, sres, f0s, quals, rates = [], [], [], [], []
    t0 = time.time()
    for w in words:
        y, sr = synth(v, w + ".", speaker, length)
        sf.write(od / f"w_{w}.wav", y, sr)
        txt = asr(m, y, sr)
        hit = norm(w) == norm(txt) or (w in norm(txt))
        wres.append((w, txt, hit))
        q = quality(y, sr); quals.append(q)
        f0s.append(f0_stats(y, sr)[0])
    for i, s in enumerate(sents):
        y, sr = synth(v, s, speaker, length)
        sf.write(od / f"s_{i:02d}.wav", y, sr)
        txt = asr(m, y, sr)
        a, b = norm(s), norm(txt)
        wer = edit(a, b) / max(1, len(a))
        sres.append((s, txt, wer))
        q = quality(y, sr); quals.append(q)
        f0s.append(f0_stats(y, sr)[0])
        rates.append(len(re.sub(r"[^a-z]", "", s.lower())) / q["dur"])
    f0 = [x for x in f0s if x > 0]
    r = dict(tag=tag, word_acc=float(np.mean([h for *_, h in wres])),
             sent_wer=float(np.mean([w for *_, w in sres])),
             sent_exact=float(np.mean([w == 0 for *_, w in sres])),
             f0_median=float(np.median(f0)), snr_median=float(np.median([q["snr"] for q in quals])),
             clip_max=float(max(q["clip"] for q in quals)),
             peak_max=float(max(q["peak"] for q in quals)),
             chars_per_s=float(np.mean(rates)), word_dur=float(np.mean([q["dur"] for q in quals[:len(words)]])),
             wrong_words=[(w, t) for w, t, h in wres if not h], secs=time.time() - t0)
    db = json.loads(RES.read_text()) if RES.exists() else {}
    db[tag] = r
    RES.write_text(json.dumps(db, indent=1, ensure_ascii=False))
    print(json.dumps({k: v for k, v in r.items() if k != "wrong_words"}, ensure_ascii=False))
    print("wrong:", r["wrong_words"][:30])
    return r


def scan_mls():
    v = load_voice("nl_NL-mls")
    out = {}
    for sp in range(52):
        y, sr = synth(v, "Mila heeft een rode bal en de zon schijnt aan de blauwe lucht.", sp, 1.0)
        f0, sd = f0_stats(y, sr)
        q = quality(y, sr)
        out[sp] = dict(f0=f0, sd=sd, snr=q["snr"], dur=q["dur"])
        print(sp, round(f0), round(sd), round(q["snr"], 1), round(q["dur"], 2), flush=True)
    (OUT / "mls_scan.json").write_text(json.dumps(out, indent=1))


def report():
    db = json.loads(RES.read_text())
    print(f"{'voice':32} word  wer  exact f0   snr  clip  cps")
    for t, r in sorted(db.items()):
        print(f"{t:32} {r['word_acc']:.2f} {r['sent_wer']:.2f} {r['sent_exact']:.2f} {r['f0_median']:4.0f} {r['snr_median']:5.1f} {r['clip_max']:.3f} {r['chars_per_s']:.1f}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "scan-mls":
        scan_mls()
    elif a[0] == "run":
        length = 1.15
        if "--length" in a:
            i = a.index("--length"); length = float(a[i + 1]); del a[i:i + 2]
        run(a[1], int(a[2]) if len(a) > 2 else None, length)
    else:
        report()
