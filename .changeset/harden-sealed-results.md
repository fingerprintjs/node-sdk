---
'@fingerprint/node-sdk': patch
---

**sealed**: `UnsealError` now identifies the failed key with `keyIndex` and `algorithm` instead of including key data on `UnsealError.key` (deprecated). `unsealEventsResponse` also validates sealed payload length before decryption.
