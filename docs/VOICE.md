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
- `tools/voice.py` `WORD_VARIANTS` lists 12 recipes (length, noise, dummy sentence, aspiration, carrier). The manifest attempt
  number `a` is the recipe index. `tools/voice_best.py` renders all of them for the words that fail recognition, scores each
  (whisper small hears the word; margin = log-probability of the word minus the best confusable such as aan/haan; start-click and
  lead-silence penalty) and keeps the best. Run: `python tools/voice_best.py --from-report` after `voice_check.py`.
- `voice_check.py` `word_ok` accepts equal-sounding spellings listed in `SAME_SOUND` (clown/klon, vlok/vlog, ...) and fixes the
  diaeresis of numbers (tweeëntwintig). Words that still fail are listed in the check report; respell them in `content/pronounce.json`.
- n/1 is spoken "één" (pronounce.json), not the article "een".
