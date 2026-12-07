---
"@uniku/cli": minor
---

Remove the `uniku ulid --monotonic` flag. ULIDs are always monotonic within a millisecond, so the flag never changed the output and only rejected `--timestamp`.
