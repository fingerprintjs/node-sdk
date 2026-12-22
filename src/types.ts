import { components, paths } from './generatedApiTypes'

export const Region = {
  EU: 'EU',
  AP: 'AP',
  Global: 'Global',
} as const

export type Region = (typeof Region)[keyof typeof Region]

/**
 * Options for FingerprintJS server API client
 */
export interface Options {
  /**
   * Secret API key
   */
  apiKey: string
  /**
   * Region of the FingerprintJS service server
   */
  region?: Region

  /**
   * Optional fetch implementation
   * */
  fetch?: typeof fetch

  /**
   * Optional default headers
   */
  defaultHeaders?: Record<string, string>
}

export type ErrorResponse = components['schemas']['ErrorResponse']

/**
 * Strongly typed union of the possible error codes returned by the Fingerprint Server API.
 */
export type ErrorCode = components['schemas']['ErrorCode']

/**
 * More info: https://docs.fingerprint.com/reference/server-api-search-events
 */
export type SearchEventsFilter = paths['/events']['get']['parameters']['query']
export type SearchEventsResponse = components['schemas']['EventSearch']

/**
 * More info: https://docs.fingerprint.com/reference/server-api-get-event
 */
export type Event = components['schemas']['Event']

/** Event from the JS agent or a mobile SDK (`source` is `device`), with Identification and Smart Signals. */
export type EventDevice = components['schemas']['EventDevice']

/** Event from the Automation Intelligence API (`source` is `edge`), with IP, proxy, VPN and bot detection. */
export type EventEdge = components['schemas']['EventEdge']

/**
 * Body of a webhook sent by Fingerprint.
 * Same as {@link Event}, except `source` is optional on device events: bodies stored before `source` was added
 * don't have it, and resent webhooks deliver the stored body as-is. Check `source === 'edge'`; anything else is a
 * device event.
 *
 * More info: https://docs.fingerprint.com/reference/posteventwebhook
 */
export type Webhook = (Omit<EventDevice, 'source'> & { source?: 'device' }) | EventEdge

export type GetEventOptions = paths['/events/{event_id}']['get']['parameters']['query']

export type EventUpdate = components['schemas']['EventUpdate']

export type EventRuleAction = components['schemas']['EventRuleAction']

export type LabelSubmissionLabel = components['schemas']['LabelSubmissionLabel']
export type LabelSubmissionError = components['schemas']['LabelSubmissionError']
export type LabelSubmissionErrorsByEvent = components['schemas']['LabelSubmissionErrorsByEvent']
export type LabelSubmissionRejectedErrorResponse = components['schemas']['LabelSubmissionRejectedError']
export type LabelSubmissionEventRequest = components['schemas']['LabelSubmissionEventRequest']
export type LabelSubmissionEventOutcome = components['schemas']['LabelSubmissionEventOutcome']
export type LabelSubmissionEventResult = components['schemas']['LabelSubmissionEventResult']
export type LabelSubmissionBulkEvent = components['schemas']['LabelSubmissionBulkEvent']
export type LabelSubmissionBulkRequest = components['schemas']['LabelSubmissionBulkRequest']
export type LabelSubmissionBulkOutcome = components['schemas']['LabelSubmissionBulkOutcome']
export type LabelSubmissionBulkResult = components['schemas']['LabelSubmissionBulkResult']
export type LabelSubmissionUploadRequest = components['schemas']['LabelSubmissionUploadRequest']
export type LabelSubmissionUploadDestination = components['schemas']['LabelSubmissionUploadDestination']
export type LabelSubmissionStatus = components['schemas']['LabelSubmissionStatus']
export type LabelSubmission = components['schemas']['LabelSubmission']
export type LabelSubmissionSearch = components['schemas']['LabelSubmissionSearch']
export type ListLabelSubmissionsFilter = paths['/label-submissions']['get']['parameters']['query']

export interface FingerprintApi {
  getEvent(eventId: string, options?: GetEventOptions): Promise<Event>
  updateEvent(eventId: string, body: EventUpdate): Promise<void>
  searchEvents(filter: SearchEventsFilter): Promise<SearchEventsResponse>
  deleteVisitorData(visitorId: string): Promise<void>
  submitEventFraudLabels(body: LabelSubmissionEventRequest): Promise<LabelSubmissionEventResult>
  submitBulkFraudLabels(body: LabelSubmissionBulkRequest): Promise<LabelSubmissionBulkResult>
  startFraudLabelsUpload(body: LabelSubmissionUploadRequest): Promise<LabelSubmissionUploadDestination>
  listLabelSubmissions(filter?: ListLabelSubmissionsFilter): Promise<LabelSubmissionSearch>
  getLabelSubmission(sourceId: string): Promise<LabelSubmission>
}
