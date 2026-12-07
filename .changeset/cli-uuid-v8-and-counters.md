---
"@uniku/cli": minor
---

Add `uniku uuid -v 8 --payload` to encode a 16-byte hex or base64 payload as a UUID v8, and `--timestamp` and `--counter` for UUID v7. Add `--counter` to `uniku objectid` and `uniku xid`, and `--counter` plus `--epoch` to `uniku tsid`, which starts a fixed-timestamp batch at the requested counter and rejects a counter that does not fit the counter range.
