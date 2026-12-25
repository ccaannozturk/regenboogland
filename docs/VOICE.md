# Voice

All speech is generated offline and shipped as small mp3 files; the app never sends sound or text anywhere.

- Voice: Piper `nl_NL-pim-medium` (CC0 dataset). Chosen by measurement: of 11 Dutch voice options (6 voices, plus 5 speakers of a seventh) it had the most single words (87%) and
  sentence words (98%) understood by an independent speech recogniser.
- `tools/voice.py` makes the clips from `content/` and only remakes what changed. Ids: `w/` words, `n/` numbers, `l/` letter names,
  `ph/` letter sounds, `s/` sentences, `b/` book pages, `v/` spoken instructions.
- `tools/voice_check.py` transcribes the clips again and compares them with the text; `--fix` retries bad ones; `--ph` measures the
  letter sounds (objective measurements only; `--blend` adds a speech-recogniser test of blended letter sounds, about 9 minutes and unreliable: it hallucinates repeats on short clips, so do not use it as a pass/fail). Never ship a new voice without running it: a voice can make clips without errors and still be unintelligible.
- Pronunciation corrections: `content/pronounce.json`.
