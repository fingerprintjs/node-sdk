<p align="center">
  <a href="https://fingerprint.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://fingerprintjs.github.io/home/resources/logo_light.svg" />
      <source media="(prefers-color-scheme: light)" srcset="https://fingerprintjs.github.io/home/resources/logo_dark.svg" />
      <img src="https://fingerprintjs.github.io/home/resources/logo_dark.svg" alt="Fingerprint logo" width="312px" />
    </picture>
  </a>
</p>
<p align="center">
  <a href="https://github.com/fingerprintjs/node-sdk/actions/workflows/build.yml"><img src="https://github.com/fingerprintjs/node-sdk/actions/workflows/build.yml/badge.svg" alt="Build status"></a>
  <a href="https://fingerprintjs.github.io/node-sdk/coverage"><img src="https://fingerprintjs.github.io/node-sdk/coverage/badges.svg" alt="coverage"></a>
  <a href="https://www.npmjs.com/package/@fingerprint/node-sdk"><img src="https://img.shields.io/npm/v/@fingerprint/node-sdk.svg" alt="Current NPM version"></a>
  <a href="https://www.npmjs.com/package/@fingerprint/node-sdk"><img src="https://img.shields.io/npm/dm/@fingerprint/node-sdk.svg" alt="Monthly downloads from NPM"></a>
  <a href="https://discord.gg/39EpE2neBg"><img src="https://img.shields.io/discord/852099967190433792?style=logo&label=Discord&logo=Discord&logoColor=white" alt="Discord server"></a>
</p>

# Fingerprint Server Node.js SDK

[Fingerprint](https://fingerprint.com) is a device intelligence platform offering industry-leading accuracy.

The Fingerprint Server Node SDK is an easy way to interact with the Fingerprint [Server API](https://docs.fingerprint.com/reference/server-api) from your Node application:

* You can search, update, or delete identification events.
* After you [identify a visitor](https://docs.fingerprint.com/docs/quick-start-guide) on your website or mobile app with a client SDK, you can pass the `event_id` to your server and use the Node SDK to retrieve and validate the full identification result.

## Requirements

TypeScript support:

- TypeScript 4.5.5 or higher

Supported runtimes:

- Node.js 18 LTS or higher (we support all [Node LTS releases before end-of-life](https://nodejs.org/en/about/previous-releases)).
- Deno and Bun might work but are not actively tested.
- "Edge" runtimes might work with some modifications but are not actively tested. <details>
  <summary>See "edge" runtimes compatibility</summary>

  This SDK can be made compatible with JavaScript "edge" runtimes that do not support all Node APIs, for example, [Vercel Edge Runtime](https://edge-runtime.vercel.app/), or [Cloudflare Workers](https://developers.cloudflare.com/workers/).

  To make it work, replace the SDK's built-in `fetch` function (which relies on Node APIs) with the runtime's native `fetch` function. Pass the function into the constructor with proper binding:

  ```js
  const client = new FingerprintServerApiClient({
    region: Region.EU,
    apiKey: apiKey,
    fetch: fetch.bind(globalThis),
  })
  ```

</details>

## How to install

Install the package using your favorite package manager:

- NPM:

  ```sh
  npm i @fingerprint/node-sdk
  ```

- Yarn:
  ```sh
  yarn add @fingerprint/node-sdk
  ```
- pnpm:
  ```sh
  pnpm i @fingerprint/node-sdk
  ```

## Getting started

Initialize the client instance and use it to make API requests. You need to specify your Fingerprint [Secret API key](https://docs.fingerprint.com/docs/node-server-quickstart#1-get-your-secret-api-key) and the region of your Fingerprint workspace.

```ts
import {
  FingerprintServerApiClient,
  Region,
} from '@fingerprint/node-sdk'

const client = new FingerprintServerApiClient({
  apiKey: '<SECRET_API_KEY>',
  region: Region.Global,
})

// Get visit history of a specific visitor
client.searchEvents({ visitor_id: '<visitorId>' }).then((visitorHistory) => {
  console.log(visitorHistory)
})

// Get a specific identification event
client.getEvent('<eventId>').then((event) => {
  console.log(event)
})

// Get an event with a ruleset evaluation
client.getEvent('<eventId>', { ruleset_id: '<rulesetId>' }).then((event) => {
  // Only device events have Identification and a rule action, edge events (Automation Intelligence API) don't.
  if (event.source === 'device') {
    console.log(event.rule_action?.type) // 'allow' or 'block'
  }
})

// Search for identification events
client
  .searchEvents({
    limit: 10,
//    pagination_key: previousSearchResult.pagination_key,
    suspect: true,
  })
  .then((events) => {
    console.log(events)
  })
```

See the [Examples](./example) folder for more detailed examples.

### Error handling

Most failures are a `ServerApiError`, thrown when the Server API responds with a structured error. It exposes a strongly typed `errorCode` (`ErrorCode`) alongside `statusCode`, `responseBody`, and the raw `response`:

```typescript
import { ServerApiError, FingerprintServerApiClient, Region } from '@fingerprint/node-sdk'

const client = new FingerprintServerApiClient({
  apiKey: '<SECRET_API_KEY>',
  region: Region.Global,
})

try {
  const event = await client.getEvent(eventId)
  console.log(JSON.stringify(event, null, 2))
} catch (error) {
  if (error instanceof ServerApiError) {
    // `errorCode` is strongly typed as `ErrorCode`
    if (error.errorCode === 'event_not_found') {
      console.log('This event does not exist')
    }
    console.log(`error ${error.statusCode} (${error.errorCode}): `, error.message)
    console.log(error.responseBody) // parsed response body
  }
}
```

Other `SdkError`s:

- `TooManyRequestsError` — a `ServerApiError` thrown when the request is throttled (HTTP 429).
- `LabelSubmissionRejectedError` — a `ServerApiError<422>` thrown when `submitEventFraudLabels` or `submitBulkFraudLabels` rejects a submission; exposes `sourceId`, `labelSubmissionErrors`, and `responseBody`.
- `RequestError` — the base class of `ServerApiError`, thrown when the response doesn't match the Server API error shape (e.g. a proxy error). Its `errorCode` is a free-form `string` placeholder from `statusText`. Since `ServerApiError` extends it, `error instanceof RequestError` catches both.
- `SdkError` — the base of Server API client errors. Thrown directly for invalid arguments, network failures, and malformed responses. Unseal failures are `UnsealAggregateError` or `Error`, not `SdkError`.

### Webhooks

#### Webhook types

When handling [Webhooks](https://docs.fingerprint.com/reference/posteventwebhook) coming from Fingerprint, you can cast the payload as the built-in `Webhook` type:

```ts
import { Webhook } from '@fingerprint/node-sdk'

const webhook = eventWebhookBody as unknown as Webhook

// Edge events (Automation Intelligence API) have no Identification.
// Bodies stored before `source` was added have no `source`; they are device events.
if (webhook.source !== 'edge') {
  console.log(webhook.identification?.visitor_id)
}
```

#### Webhook signature validation

Customers on the Enterprise plan can enable [Webhook signatures](https://docs.fingerprint.com/docs/webhooks#protecting-your-webhooks) to cryptographically verify the authenticity of incoming webhooks.
This SDK provides a utility method for verifying the HMAC signature of the incoming webhook request.

To learn more, see [example/validateWebhookSignature.mjs](example/validateWebhookSignature.mjs) or read the [API Reference](https://fingerprintjs.github.io/node-sdk/functions/isValidWebhookSignature.html).

### Fraud Labels

Use `submitEventFraudLabels` to apply or remove Fraud Labels on a single event. The event must be no more than 30 days old.

```ts
import { FingerprintServerApiClient, LabelSubmissionRejectedError, Region } from '@fingerprint/node-sdk'

const client = new FingerprintServerApiClient({
  apiKey: '<SECRET_API_KEY>',
  region: Region.Global,
})

try {
  const result = await client.submitEventFraudLabels({
    event_id: '<eventId>',
    labels: [
      { label: 'payment_fraud', state: true },
      { label: 'non_fraud', state: false },
    ],
  })
  // `applied` if the labels were stored, `unchanged` if the event already had them
  console.log(`Submission ${result.source_id}: ${result.status}`)
} catch (error) {
  if (error instanceof LabelSubmissionRejectedError) {
    // 422: nothing was stored, the reasons are keyed by event ID
    for (const [eventId, reasons] of Object.entries(error.labelSubmissionErrors)) {
      for (const { code, message } of reasons) {
        console.log(`Rejected ${eventId}: ${code} - ${message}`)
      }
    }
  } else {
    console.log('unknown error: ', error)
  }
}
```

To label many events at once, or events that are more than 30 days old, use `submitBulkFraudLabels` or upload a CSV file with `startFraudLabelsUpload`. Both are processed asynchronously. Track their progress with `getLabelSubmission` or list past submissions with `listLabelSubmissions`. To learn more, see [example/submitEventFraudLabels.mjs](./example/submitEventFraudLabels.mjs) or read the [API Reference](https://fingerprintjs.github.io/node-sdk/classes/FingerprintServerApiClient.html#submitbulkfraudlabels).

> **Warning**
> The Fraud Labels API is exclusively supported for customers on the Enterprise Plan. If you do not have this feature enabled on your subscription, a 403 with the `feature_not_enabled` error code is returned.

### Sealed results

This SDK provides utility methods for decrypting [sealed results](https://docs.fingerprint.com/docs/sealed-client-results).
Use the below code to unseal results:

```typescript
import { unsealEventsResponse, DecryptionAlgorithm } from '@fingerprint/node-sdk'

const sealedData = process.env.BASE64_SEALED_RESULT
const decryptionKey = process.env.BASE64_KEY

const unsealedData = await unsealEventsResponse(Buffer.from(sealedData, 'base64'), [
  {
    key: Buffer.from(decryptionKey, 'base64'),
    algorithm: DecryptionAlgorithm.Aes256Gcm,
  },
])

console.log(JSON.stringify(unsealedData, null, 2))
```

To learn more, refer to the example located in [example/unsealResult.mjs](./example/unsealResult.mjs).

### Deleting visitor data

Customers on the Enterprise plan can [Delete all data associated with a specific visitor](https://docs.fingerprint.com/reference/server-api-delete-visitor-id) to comply with privacy regulations. See [example/deleteVisitor.mjs](./example/deleteVisitor.mjs) or the [API Reference](https://fingerprintjs.github.io/node-sdk/classes/FingerprintServerApiClient.html#deleteVisitorData).

## API Reference

See the full [API reference](https://fingerprintjs.github.io/node-sdk/).

## Semantic versioning

* Changes to **types** in this repository are considered non-breaking and are usually released as PATCH or MINOR semver changes (otherwise every schema addition would be a major version upgrade).
* It is highly recommended that you lock your package version to a specific PATCH release and upgrade with the expectation that types may be upgraded between any release.
* The runtime (non-type-related) public API of the Node SDK still follows semver strictly.

## Version support

| SDK major version | Server API version | Status | End of support |
|---|---|---|---|
| v7.x (current) | [v4](https://docs.fingerprint.com/reference/server-api) | Supported | - |
| v1.x-v6.x | [v3](https://docs.fingerprint.com/reference/v3/server-api) | Deprecated (security fixes only). See the [migration guide](https://docs.fingerprint.com/reference/node-server-sdk#migration-guide-for-node-sdk-v7). | To be decided |

## Support and feedback

To report problems, ask questions, or provide feedback, please use [Issues](https://github.com/fingerprintjs/node-sdk/issues). If you need private support, you can email us at [oss-support@fingerprint.com](mailto:oss-support@fingerprint.com).

## License

This project is licensed under the [MIT license](./LICENSE).
