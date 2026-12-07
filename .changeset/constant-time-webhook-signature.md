---
'@fingerprint/node-sdk': patch
---

**webhooks**: `isValidWebhookSignature` compares signatures in constant time, throws on an empty secret, skips malformed signature entries, and computes the body HMAC at most once per call.
