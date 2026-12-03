---
'@fingerprint/node-sdk': patch
---

**sealed**: `UnsealError` no longer retains raw decryption key bytes and now exposes `keyIndex` and `algorithm` (`UnsealError.key` is deprecated and contains an empty buffer). `unsealEventsResponse` also validates minimum AES-256-GCM payload length and enforces a 16-byte authentication tag.

**webhooks**: `isValidWebhookSignature` rejects empty secrets, skips malformed signature entries, and computes the body HMAC at most once per call.
