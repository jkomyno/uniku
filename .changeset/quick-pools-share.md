---
"uniku": minor
---

Add time-range bounds, UUID helpers for any version, and bound generators.

- `min(msecs)` and `max(msecs)` on UUID v7, ULID, TypeID, KSUID, ObjectID, XID, and TSID return the lowest and highest ID for a timestamp, so a primary key can serve a time-range query.
- `uniku/uuid` validates, reads the version of, and converts UUIDs of any version.
- `nanoid.create({ alphabet, length })` returns a generator whose `isValid()` checks the exact length and alphabet.
- `tsid.create({ epoch, node, nodeBits })` binds one layout to generation, `timestamp()`, `min()`, and `max()`.
