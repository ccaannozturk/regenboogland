# Voice

All speech is generated offline and shipped as small mp3 files; the app never sends sound or text anywhere.

- Voice: Piper `nl_NL-pim-medium` (CC0 dataset). Chosen by measurement: of 11 Dutch voice options (6 voices, plus 5 speakers of a seventh) it had the most single words (87%) and
  sentence words (98%) understood by an independent speech recogniser.
- `tools/voice.py` makes the clips from `content/` and only remakes what changed. Ids: `w/` words, `n/` numbers, `l/` letter names,
  `ph/` letter sounds, `s/` sentences, `b/` book pages, `v/` spoken instructions.
- `tools/voice_check.py` transcribes the clips again and compares them with the text; `--fix` retries bad ones; `--ph` measures the
  letter sounds (objective measurements only; `--blend` adds a speech-recogniser test of blended letter sounds, about 9 minutes and unreliable: it hallucinates repeats on short clips, so do not use it as a pass/fail). Never ship a new voice without running it: a voice can make clips without errors and still be unintelligible.
- Pronunciation corrections: `content/pronounce.json`.

## Single words (w/ n/ l/): method
- Cause of the weak or missing onsets (haan heard as aan, pen as ben): the old recipe cut the word out of a carrier phrase
  ("Zeg maar, <word>.") starting 20 ms before the first phoneme, then trimmed again. The burst of p t k and the breath of h
  were partly cut off, the carrier leaked in, and the clip started abruptly (no silence, about -22 dB at sample 0).
- Now (`WORD_VERSION` 2): the word is the first utterance ("<word>. Ja dat is goed.") and is cut out after the full stop;
  50 ms lead, threshold -50 dB, 4 ms fade-in, 60 ms fade-out. Measured on 26 failing words: carrier variants 0 of 6 clean,
  word-then-dummy about 3 of 10 clean on first try with clearly better margins, so this is the base recipe.
- The voice makes p sound like b ("pen" -> "ben"). Variant with an `h` after the p/t/k (aspiration) fixes most of those.
- `tools/voice.py` `WORD_VARIANTS` lists 27 recipes (length, noise, dummy sentence, aspiration, carrier). The manifest attempt
  number `a` is the recipe index. `tools/voice_best.py` renders all of them for the words that fail recognition, scores each
  (whisper small hears the word; margin = log-probability of the word minus the best confusable such as aan/haan; start-click and
  lead-silence penalty) and keeps the best. Run: `python tools/voice_best.py --from-report` after `voice_check.py`.
- `voice_check.py` `word_ok` accepts equal-sounding spellings listed in `SAME_SOUND` (clown/klon, vlok/vlog, ...) and fixes the
  diaeresis of numbers (tweeëntwintig). Words that still fail are listed in the check report; respell them in `content/pronounce.json`.
- n/1 is spoken "één" (pronounce.json), not the article "een".

## Letter sounds of the plosives (ph/ k c q p t b d)
- Dropped: the bare release (a burst of 35-90 ms, cut from the voice or made from shaped noise). It was only a tick on a
  tablet speaker: inaudible or unclear. A parent listened to samples and chose the real voice with a very short "uh".
- Now (`PLOS_VERSION` 2): `voice_ph.spoken_plos` = the consonant plus a schwa spoken by Piper, cut after 0.20 s, 0.12 s silence
  before and 0.08 s after (0.40 s in total), normalised to -17 dB. p, t (k) get an `h` (aspiration), b and d do not (prevoiced,
  short). k, c and q are the same file (byte for byte); `nk` and `x` still use the bare release of k.
- Piper varies per run, so the clip is the best of several takes: `python tools/voice_plos.py takes p t b d --n 20`, then
  `judge p t b d --top 4`, put the chosen take numbers in `tools/.cache/plos/chosen.json` and run `install`. Pick on measurements:
  p and t aspirated (>= 25 ms from burst to vowel), b and d short or prevoiced (< 20 ms); t burst high (centroid > 3.5 kHz), p and b low
  (< 2 kHz); burst loud against the vowel, audible length 150-250 ms, no clipping, no click. Whisper small is only advisory
  (it favours "duh"; the script subtracts the column mean over a set balanced between the letters). Piper's d has a soft burst
  (centroid 1.2-1.7 kHz at best, still above b); the recogniser does not separate d well either.
- `voice_check.py --ph` checks: duration 0.25-0.55 s, audible part >= 120 ms, silence at both ends, burst before the vowel.
