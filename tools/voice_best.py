#!/usr/bin/env python3
"""Best-of-N for single words (w/ n/ l/): renders every word variant of voice.WORD_VARIANTS, scores each with the speech
recogniser (small, stricter: a margin = log-probability of the word minus that of the best confusable such as aan/haan,
and an onset check) and keeps the best one (attempt number in the manifest).

  python tools/voice_best.py --ids w/haan w/hand      these clips
  python tools/voice_best.py --from-report            the clips failing in tools/.cache/check/report.json
  python tools/voice_best.py ... --jobs 5 --medium    also confirm the winner with whisper medium (slow)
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
import voice as V  # noqa: E402

ONS = ["", "h", "b", "d", "p", "t", "k", "g", "w", "v", "z", "s", "m", "n", "l", "r", "j", "f"]


def alts(word):
    w = word.lower()
    i = 0
    while i < len(w) and w[i] not in "aeiouyë":
        i += 1
    out = {o + w[i:] for o in ONS if o in ("", "h", "b", "d", "p", "t", "k", "g", "w")}
    if len(w) > 1:
        out.add(w[1:])
        out |= {o + w[1:] for o in "bdpkwz"}
    out.discard(w)
    out.discard("")
    return sorted(out)


class Judge:
    def __init__(self, threads=1, medium=False):
        import numpy as np  # noqa: F401
        import voice_lib as L
        from faster_whisper import WhisperModel
        self.L = L
        self.small = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=threads,
                                  download_root=str(L.CACHE / "whisper"))
        self.medium = WhisperModel("medium", device="cpu", compute_type="int8", cpu_threads=threads,
                                   download_root=str(L.CACHE / "whisper")) if medium else None
        self.tok = self.small.hf_tokenizer
        self.prefix = list(self.tok.encode("<|startoftranscript|><|nl|><|transcribe|><|notimestamps|>", add_special_tokens=False).ids)

    def hear(self, model, y16):
        import numpy as np
        sil = np.zeros(8000, np.float32)
        a = np.concatenate([sil, y16, sil]).astype(np.float32)
        segs, _ = model.transcribe(a, language="nl", beam_size=5, vad_filter=False, condition_on_previous_text=False,
                                   temperature=0, word_timestamps=False)
        return " ".join(self.L.norm_tokens(" ".join(s.text for s in segs)))

    def margin(self, y16, word):
        import numpy as np
        import ctranslate2
        from faster_whisper.audio import pad_or_trim
        a = np.concatenate([np.zeros(8000, np.float32), y16, np.zeros(8000, np.float32)]).astype(np.float32)
        feats = pad_or_trim(self.small.feature_extractor(a), 3000)[None]
        enc = np.array(self.small.model.encode(ctranslate2.StorageView.from_array(np.ascontiguousarray(feats)), to_cpu=True))
        sv = ctranslate2.StorageView.from_array(np.ascontiguousarray(enc))
        names = [word] + alts(word)
        lps = []
        for w in names:
            s = self.tok.encode(" " + w.capitalize() + ".", add_special_tokens=False).ids
            r = self.small.model.align(sv, self.prefix, [s], 1500)[0]
            lps.append(float(np.sum(np.log(np.maximum(np.array(r.text_token_probs[:-1]), 1e-9)))))
        return lps[0], lps[0] - max(lps[1:]), names[1 + max(range(len(lps) - 1), key=lambda i: lps[i + 1])]

    def score(self, expected, y, sr, need_margin=True):
        import numpy as np
        import voice_check as C
        L = self.L
        y16 = L.mp3_to_array(L.to_mp3_bytes(y, sr), 16000)
        heard = self.hear(self.small, y16)
        ok, _ = C.word_ok(expected, heard.split())
        if not ok:
            return dict(score=-10.0, ok=False, heard=heard, lp=0.0, mg=0.0, alt="")
        lp, mg, alt = self.margin(y16, L.norm_tokens(expected)[0] if len(L.norm_tokens(expected)) == 1 else expected)
        sc = (10.0 if ok else 0.0) + max(-8.0, min(8.0, mg)) + 0.3 * max(lp, -10.0)
        db, fr = L.frame_db(y, sr)
        act = np.where(db > db.max() - 40)[0]
        if len(act) and act[0] * fr / sr > 0.12:
            sc -= 2
        if abs(y[:int(0.002 * sr)]).max() > 0.2 * abs(y).max():     # starts abruptly: click risk
            sc -= 3
        return dict(score=round(sc, 2), ok=bool(ok), heard=heard, lp=round(lp, 2), mg=round(mg, 2), alt=alt)


_J = None


def work(job):
    global _J
    import numpy as np
    import voice_lib as L
    import voice_check as C
    if _J is None:
        _J = (Judge(1, job.get("medium", False)), L.Engine(threads=1))
    judge, eng = _J
    n = len(V.WORD_VARIANTS)
    ys = [V.make_word(eng, job["item"], job["override"], att) for att in range(n)]
    y16 = [L.mp3_to_array(L.to_mp3_bytes(y, eng.sr), 16000) for y in ys]
    heard = []
    for k in range(0, n, 6):                       # several clips per recogniser window, like voice_check
        heard += [" ".join(t) for t in C.transcribe_group(judge.small, y16[k:k + 6])]
    tried, best = [], None
    nm = 0
    for att in range(n):
        ok, _ = C.word_ok(job["expected"], heard[att].split())
        r = dict(att=att, ok=bool(ok), heard=heard[att], score=-99.0, lp=0.0, mg=0.0, alt="")
        if not ok or nm < 6:                       # margin (stricter); failing ones too, so that the closest one wins
            nm += bool(ok)
            nt = L.norm_tokens(job["expected"])
            lp, mg, alt = judge.margin(y16[att], nt[0] if len(nt) == 1 else job["expected"])
            y = ys[att]
            sc = (10.0 if ok else -10.0) + max(-8.0, min(8.0, mg)) + 0.3 * max(lp, -10.0)
            db, fr = L.frame_db(y, eng.sr)
            act = np.where(db > db.max() - 40)[0]
            if len(act) and act[0] * fr / eng.sr > 0.12:
                sc -= 2
            if abs(y[:int(0.002 * eng.sr)]).max() > 0.2 * abs(y).max():
                sc -= 3
            r.update(score=round(sc, 2), lp=round(lp, 2), mg=round(mg, 2), alt=alt)
        elif ok:
            r["score"] = 5.0
        tried.append(r)
        if best is None or r["score"] > best["score"]:
            best = dict(r)
    mp3 = L.to_mp3_bytes(ys[best["att"]], eng.sr)
    if job.get("medium") and judge.medium is not None:
        best["medium"] = judge.hear(judge.medium, L.mp3_to_array(mp3, 16000))
    return dict(id=job["id"], best=best, mp3=mp3, tried=[(t["att"], t["score"], t["heard"]) for t in tried])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ids", nargs="+")
    ap.add_argument("--from-report", action="store_true")
    ap.add_argument("--jobs", type=int, default=5)
    ap.add_argument("--redo", action="store_true", help="also ids already in the log")
    ap.add_argument("--medium", action="store_true")
    ap.add_argument("--log", default=str(V.CACHE / "check" / "best.jsonl"))
    a = ap.parse_args()
    import voice_lib as L
    items = V.collect()
    ids = list(a.ids or [])
    if a.from_report:
        rep = json.loads((V.CACHE / "check" / "report.json").read_text(encoding="utf-8"))
        ids += [i for i in rep.get("recognition_fail", {}) if i.split("/")[0] in ("w", "n", "l")]
    done = set()
    if os.path.exists(a.log) and not a.redo:
        done = {json.loads(l)["id"] for l in open(a.log, encoding="utf-8")}
    ids = [i for i in dict.fromkeys(ids) if i in items and i not in done]
    pron = V.load_pronounce()
    man = V.load_manifest()
    jobs = []
    for i in ids:
        it = items[i]
        exp = L.number_word(int(i[2:])) if i.startswith("n/") else it["text"]
        jobs.append(dict(id=i, item=it, override=V.override_for(i, it, pron), expected=exp, medium=a.medium))
    print(f"{len(jobs)} words, {len(V.WORD_VARIANTS)} candidates each", flush=True)
    import multiprocessing as mp
    t0 = time.time()
    with mp.get_context("spawn").Pool(a.jobs, initializer=V._init_worker) as pool, open(a.log, "a", encoding="utf-8") as log:
        for n, r in enumerate(pool.imap_unordered(work, jobs), 1):
            i, b = r["id"], r["best"]
            it = items[i]
            ov = V.override_for(i, it, pron)
            out = V.AUDIO / (i + ".mp3")
            out.write_bytes(r["mp3"])
            man["clips"][i] = {"h": V.item_hash(i, it, ov, b["att"]), "d": 0, "b": len(r["mp3"]), "a": b["att"]}
            man["clips"][i]["d"] = round(len(L.mp3_to_array(r["mp3"], 22050)) / 22050, 3)
            log.write(json.dumps(dict(id=i, best=b, tried=r["tried"]), ensure_ascii=False) + "\n")
            log.flush()
            print(f"{n}/{len(jobs)} {i} att {b['att']} score {b['score']} ok={b['ok']} heard '{b['heard']}' mg {b['mg']} "
                  f"{b.get('medium', '')} ({time.time() - t0:.0f} s)", flush=True)
            if n % 10 == 0:
                V.save_manifest(man)
    V.save_manifest(man)
    return 0


if __name__ == "__main__":
    V.ensure_env(sys.argv[1:])
    sys.exit(main())
