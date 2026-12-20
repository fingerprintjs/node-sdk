---
"@fingerprint/node-sdk": patch
---

Throw an `SdkError` when `updateEvent` cannot serialize the request body, for example when tags contain a circular reference or a BigInt.
