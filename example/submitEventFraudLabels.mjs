// @ts-check
import { FingerprintServerApiClient, LabelSubmissionRejectedError, Region, RequestError } from '@fingerprint/node-sdk'
import { config } from 'dotenv'

config()

const apiKey = process.env.API_KEY
const eventId = process.env.EVENT_ID
const envRegion = process.env.REGION

if (!eventId) {
  console.error('Event ID not defined')
  process.exit(1)
}

if (!apiKey) {
  console.error('API key not defined')
  process.exit(1)
}

/** @type {Region} */
let region = Region.Global
if (envRegion === 'eu') {
  region = Region.EU
} else if (envRegion === 'ap') {
  region = Region.AP
}

const client = new FingerprintServerApiClient({ region, apiKey })

try {
  const result = await client.submitEventFraudLabels({
    event_id: eventId,
    labels: [
      {
        label: 'non_fraud',
        state: true,
      },
    ],
  })

  console.log(JSON.stringify(result, null, 2))
} catch (error) {
  if (error instanceof LabelSubmissionRejectedError) {
    console.log('Labels rejected:', error.sourceId, error.labelSubmissionErrors)
  } else if (error instanceof RequestError) {
    console.log(`error ${error.statusCode}: `, error.message)
    console.log(error.response.statusText)
  } else {
    console.log('unknown error: ', error)
  }
  process.exit(1)
}
