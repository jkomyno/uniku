---
"uniku": patch
---

Generate and parse most IDs faster, and fix edge cases in random input and clocks. ID formats and deterministic outputs are unchanged.

- Draw from one 4 KB random pool, build strings in fewer steps, and remove BigInt loops from KSUID and CUID v2. UUID v4 on Bun and Nanoids longer than 21 characters are slower than before.
- Stop a stored Nanoid from keeping a pool of up to 64 KB in memory.
- Read caller `random` bytes before writing, so UUID v4, UUID v7, KSUID, ObjectID, and XID accept a `random` array that shares memory with the output buffer.
- Throw `TIMESTAMP_OUT_OF_RANGE` from UUID v7 and ULID when the system clock is outside the 48-bit range.
- Read `globalThis.crypto` on first use, so importing a generator works before a polyfill is installed.
