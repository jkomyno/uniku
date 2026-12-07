---
"@uniku/cli": minor
---

Add `uniku sqid` to encode a sequence of non-negative integers as a Sqid, with `--alphabet`, `--min-length`, and a repeatable `--language` that blocks profanity from `@2toad/profanity`. The profanity package is loaded only when `--language` is given, `--count` above `1` is rejected because the encoding is deterministic, and a non-Latin language warns that its list can contribute no spellable words. `uniku validate` and `uniku inspect` now accept `--type sqid` with `--alphabet` and `--min-length`, and inspect reports the decoded numbers.
