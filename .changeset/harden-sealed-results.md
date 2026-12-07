---
'@fingerprint/node-sdk': patch
---

**sealed**: `UnsealError` no longer retains raw decryption key bytes and now exposes `keyIndex` and `algorithm` (`UnsealError.key` is deprecated and contains an empty buffer). `unsealEventsResponse` also validates minimum AES-256-GCM payload length and enforces a 16-byte authentication tag.
