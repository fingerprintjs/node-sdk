---
'@fingerprint/node-sdk': patch
---

**webhooks**: `isValidWebhookSignature` compares signatures in constant time, rejects empty secrets, skips malformed signature entries, and computes the body HMAC at most once per call.
