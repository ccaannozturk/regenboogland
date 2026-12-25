"""Regenboogland voice library: Piper engine with phoneme alignment, DSP, mp3 encoding, number words.

Used by tools/voice.py (generation) and tools/voice_check.py (verification). No content/ access here.
"""
import io
import os
import re
import subprocess
import unicodedata
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
os.environ.setdefault("HF_HOME", str(CACHE / "hf"))
MODELS = CACHE / "models"

# ---------------------------------------------------------------- voice choice (see docs/VOICE.md)
VOICE = {"model": "nl_NL-pim-medium", "dir": "nl_NL-pim", "speaker": None}  # best of 11 measured: 87% of single words, 98% of sentence words understood
ENGINE_VERSION = 1          # bump when the rendering recipe changes (invalidates every clip)
WORD_VERSION = 2            # recipe of single words, numbers, letter names only (w/ n/ l/): 2 = word said alone, cut before a dummy sentence
DUMMY = "Ja dat is goed."   # follows a single word while it is synthesised, so the word keeps a natural falling end and is never the last sound
LENGTH = 1.12               # global slowness: > 1 is slower than the voice default
CARRIER = "Zeg maar,"       # words said alone are cut out of this carrier (natural falling end)
SR_OUT = 22050
TARGET_RMS_DB = -21.0       # speech loudness, dB re full scale (gated RMS)
PEAK_LIMIT = 0.89           # about -1 dBFS


# ---------------------------------------------------------------- numbers and text helpers
ONES = ("nul een twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien "
        "zeventien achttien negentien").split()
TENS = {20: "twintig", 30: "dertig", 40: "veertig", 50: "vijftig", 60: "zestig", 70: "zeventig", 80: "tachtig",
        90: "negentig"}


def number_word(n: int) -> str:
    if n < 20:
        return ONES[n]
    if n in TENS:
        return TENS[n]
    if n == 100:
        return "honderd"
    one = ONES[n % 10]
    return one + ("ën" if one.endswith("e") else "en") + TENS[n // 10 * 10]


def norm_tokens(s: str):
    """Lower-case, strip accents and punctuation, digits to Dutch number words."""
    s = unicodedata.normalize("NFKD", s.lower().replace("\ufffd", "e"))   # a broken diaeresis (ë) is an e
    s = "".join(c for c in s if not unicodedata.combining(c))
    toks = re.sub(r"[^a-z0-9 ]+", " ", s).split()
    return [_plain(number_word(int(t))) if t.isdigit() and int(t) <= 100 else t for t in toks]


def _plain(w):
    return "".join(c for c in unicodedata.normalize("NFKD", w) if not unicodedata.combining(c))


def edit_distance(a, b) -> int:
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        p, d[0] = d[0], i
        for j in range(1, len(b) + 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1]))
    return d[len(b)]


# ---------------------------------------------------------------- engine
class Engine:
    """One Piper voice with per-phoneme sample alignment. One instance per process."""

    def __init__(self, voice=None, threads=1):
        from piper_tts import PiperVoice
        voice = voice or VOICE
        d = MODELS / voice["dir"]
        onnx_path = next(d.glob("*.onnx"))
        import onnx
        import onnxruntime
        from piper_tts.patch_voice_with_alignment import add_alignment_output
        self.v = PiperVoice.load(str(onnx_path), config_path=str(onnx_path) + ".json")
        model = onnx.load(str(onnx_path))
        add_alignment_output(model)
        so = onnxruntime.SessionOptions()
        so.intra_op_num_threads = threads      # parallelism is across processes, one thread each
        so.inter_op_num_threads = 1
        self.v.session = onnxruntime.InferenceSession(model.SerializeToString(), sess_options=so,
                                                      providers=["CPUExecutionProvider"])
        self.speaker = voice.get("speaker")
        self.sr = self.v.config.sample_rate
        self.map = self.v.config.phoneme_id_map

    def phon(self, text):
        """Text (or text with [[ raw ipa ]]) to one flat espeak phoneme list."""
        out = []
        for s in self.v.phonemize(text):
            out += s
        return out

    def run(self, phons, length=LENGTH, noise=None, noise_w=None):
        """Phoneme list -> (audio float32, [(phoneme, start_sample, end_sample)])."""
        from piper_tts import SynthesisConfig
        m = self.map
        ids, spans = list(m["^"]) + list(m["_"]), []
        for p in phons:
            if p not in m:
                continue
            st = len(ids)
            ids += m[p]
            en = len(ids)
            ids += m["_"]
            spans.append((p, st, en + 1))
        ids += m["$"]
        cfg = SynthesisConfig(speaker_id=self.speaker, length_scale=length, noise_scale=noise,
                              noise_w_scale=noise_w, normalize_audio=False)
        audio, ps = self.v.phoneme_ids_to_audio(ids, cfg, include_alignments=True)
        cum = np.concatenate([[0], np.cumsum(ps)])
        bounds = [(p, int(cum[s]), int(cum[e])) for p, s, e in spans]
        return np.asarray(audio, dtype=np.float32), bounds

    # -- text pieces ------------------------------------------------------------------------------
    def sentence(self, text, length=LENGTH, noise=None, noise_w=None):
        return self.run(self.phon(text), length, noise, noise_w)[0]

    def word(self, text, length=LENGTH, noise=None, noise_w=None, dummy=DUMMY, asp=False):
        """A word or short phrase said alone (cut out of 'word. dummy sentence')."""
        return self.word_ph(self.phon(text), length, noise, noise_w, dummy, asp)

    def word_ph(self, wp, length=LENGTH, noise=None, noise_w=None, dummy=DUMMY, asp=False, lead=0.05, tail=0.04):
        """Same as word() for a ready phoneme list. The word is the first utterance (full onset: closure, burst,
        breath of h), then a full stop and a dummy sentence that is cut off. asp: aspirated p t k: an h after the burst (stronger burst, the voice otherwise makes p sound like b)."""
        wp = [p for p in wp if p not in ".!?"]
        if asp:
            k = next((i for i, p in enumerate(wp) if p not in "ˈˌ "), 0)
            if wp and wp[k] in "ptk":
                wp = wp[:k + 1] + ["h"] + wp[k + 1:]
        a, b = self.run(wp + ["."] + ([" "] + self.phon(dummy) if dummy else []), length, noise, noise_w)
        dot = next(i for i, x in enumerate(b) if x[0] == ".")
        k = 0
        while k < dot - 1 and b[k][0] in "ˈˌ ":
            k += 1
        s = max(0, b[k][1] - int(lead * self.sr))
        en = min(len(a), b[dot - 1][2] + int(tail * self.sr))
        return a[s:en]


    def word_carrier(self, wp, length=LENGTH, noise=None, noise_w=None, carrier=CARRIER, lead=0.06, asp=False):
        """Alternative for words that fail when said alone: cut out of a carrier phrase ('Zeg maar, <word>.')."""
        cp = self.phon(carrier)
        wp = [p for p in wp if p not in ".!?"]
        if asp:
            k = next((i for i, p in enumerate(wp) if p not in "ˈˌ "), 0)
            if wp and wp[k] in "ptk":
                wp = wp[:k + 1] + ["h"] + wp[k + 1:]
        a, b = self.run(cp + [" "] + wp + ["."], length, noise, noise_w)
        k = len(cp) + 1
        while k < len(b) - 1 and b[k][0] in "ˈˌ ":
            k += 1
        s = max(0, b[k][1] - int(lead * self.sr))
        en = min(len(a), b[len(b) - 2][2] + int(0.04 * self.sr))
        return a[s:en]


# ---------------------------------------------------------------- DSP
def highpass(y, sr, fc=70.0):
    from scipy.signal import butter, sosfiltfilt
    return sosfiltfilt(butter(2, fc / (sr / 2), "high", output="sos"), y).astype(np.float32)


def frame_db(y, sr, win=0.01):
    fr = max(1, int(win * sr))
    n = len(y) // fr
    if n == 0:
        return np.array([-120.0]), fr
    r = np.sqrt((y[: n * fr].reshape(n, fr) ** 2).mean(1)) + 1e-9
    return 20 * np.log10(r), fr


def trim(y, sr, floor_db=-42.0, lead=0.02, tail=0.05):
    """Cut leading/trailing silence relative to the loudest frame."""
    db, fr = frame_db(y, sr)
    act = np.where(db > db.max() + floor_db * 1.0 + 0.0)[0] if db.max() > -100 else []
    if len(act) == 0:
        return y
    s = max(0, act[0] * fr - int(lead * sr))
    e = min(len(y), (act[-1] + 1) * fr + int(tail * sr))
    return y[s:e]


def fade(y, sr, fin=0.008, fout=0.05):
    y = y.copy()
    a, b = int(fin * sr), int(fout * sr)
    if a > 0 and len(y) > a:
        y[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b > 0 and len(y) > b:
        y[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return y


def gated_rms_db(y, sr):
    db, _ = frame_db(y, sr, 0.02)
    act = db > db.max() - 30
    fr = int(0.02 * sr)
    n = len(y) // fr
    if n == 0 or not act.any():
        return -60.0
    e = (y[: n * fr].reshape(n, fr) ** 2).mean(1)[act[:n]]
    return float(10 * np.log10(e.mean() + 1e-12))


def normalise(y, sr, target_db=TARGET_RMS_DB, peak=PEAK_LIMIT, max_gain_db=24.0):
    """Gain to the target loudness; the soft limiter keeps peaks under the limit. A peaky clip loses level in the limiter, so
    the gain is repeated (up to 4 times) until the loudness is within 1 dB of the target."""
    knee = 0.6
    y = np.asarray(y, np.float32)
    g = min(target_db - gated_rms_db(y, sr), max_gain_db)
    out = y
    for _ in range(4):
        z = y * (10 ** (g / 20))
        big = np.abs(z) > knee      # soft limiter, keeps the shape of plosives instead of flat clipping
        out = np.where(big, np.sign(z) * (knee + (peak - knee) * np.tanh((np.abs(z) - knee) / (peak - knee))), z)
        miss = target_db - gated_rms_db(out, sr)
        if miss < 1.0 or g >= max_gain_db:
            break
        g = min(g + miss, max_gain_db)
    return out.astype(np.float32)


def finish(y, sr, kind="word"):
    """Trim, fade and normalise one clip. kind: word | sentence | ph."""
    y = highpass(y, sr)
    if kind == "word2":      # keep the weak onset: low threshold, a little lead, short fade-in
        db, fr = frame_db(y, sr)
        act = np.where(db > db.max() - 50.0)[0]
        if len(act):
            y = y[max(0, act[0] * fr - int(0.04 * sr)): min(len(y), (act[-1] + 1) * fr + int(0.05 * sr))]
        return normalise(fade(y, sr, 0.004, 0.06), sr)
    if kind != "ph":
        y = trim(y, sr)
        y = fade(y, sr, 0.008, 0.06)
    return normalise(y, sr)


def wsola(x, factor, sr, frame=0.032, seek=0.012):
    """Waveform-similarity overlap-add time stretch (factor > 1 is longer). Voiced and noisy sounds."""
    n = int(frame * sr) // 2 * 2
    hs = n // 2
    ha = hs / factor
    s = int(seek * sr)
    win = np.hanning(n).astype(np.float32)
    nout = int(len(x) * factor)
    out = np.zeros(nout + 2 * n, np.float32)
    norm = np.zeros_like(out)
    last = max(0, len(x) - n)                         # last start position that still lies inside the source
    x = np.concatenate([x, np.zeros(n + 2 * s, np.float32)])
    pos = 0.0
    prev = 0
    k = 0
    while k * hs < nout:
        m = pos % (2 * last) if last > 0 else 0.0     # walk forth and back inside the source (never into padding)
        tgt = int(round(m if m <= last else 2 * last - m))
        if k == 0:
            best = min(tgt, last)
        else:
            ref = x[prev + hs: prev + hs + n]
            lo, hi = max(0, tgt - s), min(last, tgt + s)
            if hi <= lo:
                best = lo
            else:
                cands = np.arange(lo, hi + 1, 2)
                seg = np.stack([x[c: c + n] for c in cands])
                best = int(cands[np.argmax(seg @ ref / (np.linalg.norm(seg, axis=1) * np.linalg.norm(ref) + 1e-9))])
        out[k * hs: k * hs + n] += x[best: best + n] * win
        norm[k * hs: k * hs + n] += win
        prev = best
        pos += ha
        k += 1
    out = out / np.maximum(norm, 1e-3)
    return out[:nout]


# ---------------------------------------------------------------- mp3
_FFMPEG = None


def ffmpeg_exe():
    global _FFMPEG
    if _FFMPEG is None:
        import imageio_ffmpeg
        _FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
    return _FFMPEG


def to_mp3_bytes(y, sr, kbps=48):
    pcm = (np.clip(y, -1, 1) * 32767).astype("<i2").tobytes()
    p = subprocess.run([ffmpeg_exe(), "-v", "error", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-",
                        "-ac", "1", "-ar", str(SR_OUT), "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-f", "mp3", "-"],
                       input=pcm, capture_output=True, check=True)
    return p.stdout


def mp3_to_array(path_or_bytes, sr=16000):
    src = ["-i", str(path_or_bytes)] if not isinstance(path_or_bytes, bytes) else ["-i", "-"]
    inp = path_or_bytes if isinstance(path_or_bytes, bytes) else None
    p = subprocess.run([ffmpeg_exe(), "-v", "error"] + src + ["-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                       input=inp, capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).copy()
