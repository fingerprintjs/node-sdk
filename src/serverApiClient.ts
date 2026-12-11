import { getRequestPath, GetRequestPathOptions } from './urlUtils'
import {
  Event,
  EventUpdate,
  FingerprintApi,
  GetEventOptions,
  LabelSubmission,
  LabelSubmissionBulkRequest,
  LabelSubmissionBulkResult,
  LabelSubmissionEventRequest,
  LabelSubmissionEventResult,
  LabelSubmissionSearch,
  LabelSubmissionUploadDestination,
  LabelSubmissionUploadRequest,
  ListLabelSubmissionsFilter,
  Options,
  Region,
  SearchEventsFilter,
  SearchEventsResponse,
} from './types'
import {
  BulkLabelsRejectedError,
  EventLabelsRejectedError,
  RequestError,
  SdkError,
  ServerApiError,
  TooManyRequestsError,
} from './errors/apiErrors'
import { isErrorResponse, isRejectedBulkLabelsResult, isRejectedEventLabelsResult } from './errors/handleErrorResponse'
import { toError } from './errors/toError'

type CallApiOptions = GetRequestPathOptions & {
  body?: unknown
  expect: 'json' | 'void'
  parse422Error?: (payload: unknown, response: Response) => RequestError | undefined
}

function mergeHeaders(base: Record<string, string>, overrides?: Record<string, string>): Record<string, string> {
  if (!overrides) {
    return base
  }
  const entries = new Map<string, [string, string]>(
    Object.entries(base).map(([name, value]) => [name.toLowerCase(), [name, value]])
  )
  for (const [name, value] of Object.entries(overrides)) {
    entries.set(name.toLowerCase(), [name, value])
  }
  return Object.fromEntries(entries.values())
}

export class FingerprintServerApiClient implements FingerprintApi {
  public readonly region: Region

  public readonly apiKey: string

  protected readonly fetch: typeof fetch

  private readonly defaultHeaders?: Record<string, string>

  /**
   * FingerprintJS server API client used to fetch data from FingerprintJS
   * @constructor
   * @param {Options} options - Options for FingerprintJS server API client
   */
  constructor(options: Readonly<Options>) {
    // Runtime guard for untyped callers even though TypeScript requires options.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- runtime validation
    if (!options?.apiKey) {
      throw new SdkError('Api key is not set')
    }

    this.region = options.region ?? Region.Global

    this.apiKey = options.apiKey
    this.fetch = options.fetch ?? fetch

    this.defaultHeaders = options.defaultHeaders ? { ...options.defaultHeaders } : undefined
  }

  /**
   * Retrieves a specific identification event with the information from each activated product — Identification and all active [Smart signals](https://docs.fingerprint.com/docs/smart-signals-reference).
   *
   * @param eventId - identifier of the event
   * @param {object|undefined} options - Optional `getEvent` operation options
   * @param {string|undefined} options.ruleset_id - Optional ruleset ID to evaluate against the event
   *
   * @returns {Promise<Event>} - promise with event response. For more information, see the [Server API documentation](https://docs.fingerprint.com/reference/server-api-get-event).
   *
   * @example
   * ```javascript Handling an event
   * client
   *  .getEvent('<eventId>')
   *  .then((event) => console.log(event))
   *  .catch((error) => {
   *    if (error instanceof RequestError) {
   *       console.log(error.statusCode, error.message)
   *       // Access raw response in error
   *       console.log(error.response)
   *     }
   *   })
   * ```
   *
   * @example Handling an event with rule_action
   * ```javascript
   * client
   *  .getEvent('<eventId>', { ruleset_id: '<rulesetId>' })
   *  .then((event) => {
   *    // Only device events have a rule action.
   *    if (event.source !== 'device') return
   *    const ruleAction = event.rule_action
   *    if (ruleAction?.type === 'block') {
   *      console.log('Blocked by rule:', ruleAction.rule_id, ruleAction.status_code)
   *    }
   *  })
   *  .catch((error) => {
   *    if (error instanceof RequestError) {
   *      console.log(error.statusCode, error.message)
   *    }
   *  })
   * ```
   * */
  public async getEvent(eventId: string, options?: GetEventOptions): Promise<Event> {
    if (!eventId) {
      throw new SdkError('eventId is not set')
    }

    return this.callApi({
      path: '/events/{event_id}',
      pathParams: [eventId],
      method: 'get',
      queryParams: options,
      expect: 'json',
    })
  }

  /**
   * Update an event with a given event ID
   * @description Change information in existing events specified by `eventId` or *flag suspicious events*.
   *
   * When an event is created, it is assigned `linkedId` and `tag` submitted through the JS agent parameters. This information might not be available on the client so the Server API allows for updating the attributes after the fact.
   *
   * **Warning** You can only update events created within the last 10 days. Updating an older event returns HTTP 400, even if your plan retains events for longer.
   *
   * **Warning** Events created by the Automation Intelligence API (`POST /edge`) cannot be updated. Updating them returns HTTP 400.
   *
   * @param eventId The unique event [identifier](https://docs.fingerprint.com/reference/js-agent-v4-get-function#event_id).
   * @param body - Data to update the event with.
   *
   * @return {Promise<void>}
   *
   * @example
   * ```javascript
   * const body = {
   *  linked_id: 'linked_id',
   *  suspect: false,
   * }
   *
   * client
   *   .updateEvent('<eventId>', body)
   *   .then(() => {
   *     // Event was successfully updated
   *   })
   *  .catch((error) => {
   *    if (error instanceof RequestError) {
   *       console.log(error.statusCode, error.message)
   *       // Access raw response in error
   *       console.log(error.response)
   *
   *       if(error.statusCode === 409) {
   *          // Event is not mutable yet, wait a couple of seconds and retry the update.
   *       }
   *     }
   *   })
   * ```
   */
  public async updateEvent(eventId: string, body: EventUpdate): Promise<void> {
    // Runtime guard for untyped callers even though TypeScript treats body as required.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition, @typescript-eslint/strict-boolean-expressions -- runtime validation
    if (!body) {
      throw new SdkError('body is not set')
    }

    if (!eventId) {
      throw new SdkError('eventId is not set')
    }

    return this.callApi({
      path: '/events/{event_id}',
      pathParams: [eventId],
      method: 'patch',
      body,
      expect: 'void',
    })
  }

  /**
   * Request deletion of all data associated with the specified visitor ID.
   *
   * Browser (or device) data is deleted asynchronously, typically within a few minutes.
   * Identification events from the past 10 days are typically deleted within 24 hours.
   * Older events are purged per your [data retention period](https://docs.fingerprint.com/docs/regions#data-retention).
   *
   * Available for Enterprise plans upon request; otherwise returns 403.
   * Rate limits differ from other APIs: 30 requests/hour and 500 requests/day (contact
   * [support](https://fingerprint.com/support/) to request higher limits).
   *
   * @param visitorId The [visitor ID](https://docs.fingerprint.com/reference/js-agent-get-function#visitor_id) to delete.
   *
   * @return {Promise<void>} Promise that resolves when the deletion request is successfully queued
   *
   * @example
   * ```javascript
   * client
   *   .deleteVisitorData('<visitorId>')
   *   .then(() => {
   *     // Data deletion request was successfully queued
   *   })
   *  .catch((error) => {
   *    if (error instanceof RequestError) {
   *       console.log(error.statusCode, error.message)
   *       // Access raw response in error
   *       console.log(error.response)
   *     }
   *   })
   * ```
   */
  public async deleteVisitorData(visitorId: string): Promise<void> {
    if (!visitorId) {
      throw new SdkError('visitorId is not set')
    }

    return this.callApi({
      path: '/visitors/{visitor_id}',
      pathParams: [visitorId],
      method: 'delete',
      expect: 'void',
    })
  }

  /**
   * Search for identification events, including Smart Signals, using
   * multiple filtering criteria. If you don't provide `start` or `end`
   * parameters, the default search range is the last 7 days.
   *
   * Please note that events include mobile signals (e.g. `rootApps`) even if
   * the request originated from a non-mobile platform. We recommend you
   * **ignore** mobile signals for such requests.
   *
   * @param {SearchEventsFilter} filter - Events filter
   * @param {number} filter.limit - Limit the number of events returned. Must be greater than 0.
   * @param {string|undefined} filter.pagination_key - Use `pagination_key` to get the next page of results.
   * @param {string|undefined} filter.visitor_id - Unique [visitor identifier](https://docs.fingerprint.com/reference/js-agent-get-function#visitor_id) issued by Fingerprint Identification. Filter for events matching this `visitor_id`.
   * @param {string|undefined} filter.bot - Filter events by the bot detection result, specifically:
   *             - events where any kind of bot was detected.
   *             - events where a good bot was detected.
   *             - events where a bad bot was detected.
   *             - events where no bot was detected.
   *
   *             Allowed values: `all`, `good`, `bad`, `none`.
   * @param {'all'|'none'|undefined} filter.bot_info - Filter events by Bot Info result.
   *             Allowed values: `all`, `none`.
   * @param {string[]|undefined} filter.bot_info_category - Filter events by Bot Info category. Provide multiple values using repeated query parameters.
   * @param {string[]|undefined} filter.bot_info_identity - Filter events by Bot Info identity type. Provide multiple values using repeated query parameters.
   * @param {string[]|undefined} filter.bot_info_confidence - Filter events by Bot Info confidence. Provide multiple values using repeated query parameters.
   * @param {string[]|undefined} filter.bot_info_provider - Filter events by exact Bot Info provider. Provide multiple values using repeated query parameters.
   * @param {string[]|undefined} filter.bot_info_name - Filter events by exact Bot Info name. Provide multiple values using repeated query parameters.
   * @param {string|undefined} filter.ip_address - Filter events by IP address or IP range. If CIDR notation is not used, /32 for IPv4 or /128 for IPv6 is assumed.
   *             Examples: 10.0.0.0/24, 192.168.0.1, 192.168.0.1/32.
   * @param {string|undefined} filter.linked_id - Filter events by your custom identifier.
   *             You can use [linked IDs](https://docs.fingerprint.com/reference/js-agent-get-function#linkedid) to
   *             associate identification requests with your own identifier, for
   *             example, session ID, purchase ID, or transaction ID. You can then
   *             use this `linked_id` parameter to retrieve all events associated
   *             with your custom identifier.
   * @param {string|undefined} filter.url - Filter events by the URL (`url` property) associated with the event.
   * @param {string|undefined} filter.origin - Filter events by the origin field of the event. Origin could be the website domain or mobile app bundle ID (eg: com.foo.bar)
   * @param {number|string|undefined} filter.start - Filter events with a timestamp greater than or equal to this value, as Unix milliseconds or an RFC3339 timestamp (e.g. `2026-01-01T00:00:00Z`). Defaults to 7 days ago.
   * @param {number|string|undefined} filter.end - Filter events with a timestamp less than or equal to this value, as Unix milliseconds or an RFC3339 timestamp. Defaults to now.
   * @param {boolean|undefined} filter.reverse - Sort events in reverse timestamp order.
   * @param {boolean|undefined} filter.suspect - Filter events previously tagged as suspicious via the [Update API](https://docs.fingerprint.com/reference/server-api-update-event).
   * @param {boolean|undefined} filter.vpn - Filter events by VPN Detection result.
   * @param {boolean|undefined} filter.virtual_machine - Filter events by Virtual Machine Detection result.
   * @param {boolean|undefined} filter.tampering - Filter events by Browser Tampering Detection result.
   * @param {boolean|undefined} filter.anti_detect_browser - Filter events by Anti-detect Browser Detection result.
   * @param {boolean|undefined} filter.incognito - Filter events by Browser Incognito Detection result.
   * @param {boolean|undefined} filter.privacy_settings - Filter events by Privacy Settings Detection result.
   * @param {boolean|undefined} filter.jailbroken - Filter events by Jailbroken Device Detection result.
   * @param {boolean|undefined} filter.frida - Filter events by Frida Detection result.
   * @param {boolean|undefined} filter.factory_reset - Filter events by Factory Reset Detection result.
   * @param {boolean|undefined} filter.cloned_app - Filter events by Cloned App Detection result.
   * @param {boolean|undefined} filter.emulator - Filter events by Android Emulator Detection result.
   * @param {boolean|undefined} filter.root_apps - Filter events by Rooted Device Detection result.
   * @param {'high'|'medium'|'low'|undefined} filter.vpn_confidence - Filter events by VPN Detection result confidence level.
   * @param {number|undefined} filter.min_suspect_score - Filter events with Suspect Score result above a provided minimum threshold.
   * @param {boolean|undefined} filter.developer_tools - Filter events by Developer Tools detection result.
   * @param {boolean|undefined} filter.location_spoofing - Filter events by Location Spoofing detection result.
   * @param {boolean|undefined} filter.mitm_attack - Filter events by MITM (Man-in-the-Middle) Attack detection result.
   * @param {boolean|undefined} filter.proxy - Filter events by Proxy detection result.
   * @param {string|undefined} filter.sdk_version - Filter events by a specific SDK version associated with the identification event (`sdk.version` property).
   * @param {string|undefined} filter.sdk_platform - Filter events by the SDK Platform associated with the identification event (`sdk.platform` property).
   * @param {string[]|undefined} filter.environment - Filter for events by providing one or more environment IDs (`environment_id` property).
   * */
  async searchEvents(filter: SearchEventsFilter): Promise<SearchEventsResponse> {
    return this.callApi({
      path: '/events',
      method: 'get',
      queryParams: filter,
      expect: 'json',
    })
  }

  /**
   * Submit Fraud Labels for a single identification event (up to 30 days old).
   *
   * Processed synchronously: resolves with the stored result on HTTP 200, or throws
   * {@link EventLabelsRejectedError} on HTTP 422 when the labels are rejected.
   */
  public async submitEventFraudLabels(body: LabelSubmissionEventRequest): Promise<LabelSubmissionEventResult> {
    // Runtime guard for untyped callers even though TypeScript treats body as required.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition, @typescript-eslint/strict-boolean-expressions -- runtime validation
    if (!body) {
      throw new SdkError('body is not set')
    }

    return this.callApi({
      path: '/labels',
      method: 'post',
      body,
      expect: 'json',
      parse422Error: (payload, response) =>
        isRejectedEventLabelsResult(payload) ? new EventLabelsRejectedError(payload, response) : undefined,
    })
  }

  /**
   * Submit a batch of Fraud Labels (up to 1,000 events, up to 6 months old) for asynchronous processing.
   *
   * Resolves with the queued submission result on HTTP 202, or throws {@link BulkLabelsRejectedError}
   * on HTTP 422 when validation rejects the submission.
   */
  public async submitBulkFraudLabels(body: LabelSubmissionBulkRequest): Promise<LabelSubmissionBulkResult> {
    // Runtime guard for untyped callers even though TypeScript treats body as required.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition, @typescript-eslint/strict-boolean-expressions -- runtime validation
    if (!body) {
      throw new SdkError('body is not set')
    }

    return this.callApi({
      path: '/labels/bulk',
      method: 'post',
      body,
      expect: 'json',
      parse422Error: (payload, response) =>
        isRejectedBulkLabelsResult(payload) ? new BulkLabelsRejectedError(payload, response) : undefined,
    })
  }

  /**
   * Request a one-time S3 presigned URL and required headers to upload a CSV file of Fraud Labels.
   *
   * Track the uploaded file's processing status with {@link getLabelSubmission} using the returned `source_id`.
   */
  public async startFraudLabelsUpload(body: LabelSubmissionUploadRequest): Promise<LabelSubmissionUploadDestination> {
    // Runtime guard for untyped callers even though TypeScript treats body as required.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition, @typescript-eslint/strict-boolean-expressions -- runtime validation
    if (!body) {
      throw new SdkError('body is not set')
    }

    return this.callApi({
      path: '/labels/upload',
      method: 'post',
      body,
      expect: 'json',
    })
  }

  /**
   * List asynchronous Fraud Label submissions (`POST /labels/bulk`, `POST /labels/upload`, or Dashboard).
   */
  public async listLabelSubmissions(filter?: ListLabelSubmissionsFilter): Promise<LabelSubmissionSearch> {
    return this.callApi({
      path: '/label-submissions',
      method: 'get',
      queryParams: filter,
      expect: 'json',
    })
  }

  /**
   * Get the status, counts, and per-event or submission errors of an asynchronous Fraud Label submission.
   */
  public async getLabelSubmission(sourceId: string): Promise<LabelSubmission> {
    if (!sourceId) {
      throw new SdkError('sourceId is not set')
    }

    return this.callApi({
      path: '/label-submissions/{source_id}',
      pathParams: [sourceId],
      method: 'get',
      expect: 'json',
    })
  }

  private async callApi<T>(options: CallApiOptions & { expect: 'json' }): Promise<T>
  private async callApi(options: CallApiOptions & { expect: 'void' }): Promise<void>
  private async callApi<T>(options: CallApiOptions): Promise<T | void> {
    const url = getRequestPath({
      ...options,
      region: this.region,
    })

    const builtInHeaders: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
    }

    const requestInit: RequestInit = {
      method: options.method.toUpperCase(),
    }

    if (options.body !== undefined) {
      builtInHeaders['Content-Type'] = 'application/json'
      requestInit.body = JSON.stringify(options.body)
    }

    requestInit.headers = mergeHeaders(builtInHeaders, this.defaultHeaders)

    let response: Response
    try {
      response = await this.fetch(url, requestInit)
    } catch (e) {
      throw new SdkError('Network or fetch error', undefined, toError(e))
    }

    if (response.ok) {
      if (options.expect === 'void') {
        return
      }

      const hasNoBody = response.status === 204 || response.headers.get('content-length') === '0'
      if (hasNoBody) {
        throw new SdkError('Expected JSON response but response body is empty', response)
      }

      const contentType = response.headers.get('content-type') ?? ''
      if (!contentType.includes('application/json')) {
        throw new SdkError('Expected JSON response but received non-JSON content type', response)
      }

      return this.parseJson(response)
    }

    const errorPayload = await this.parseErrorBody(response)

    if (response.status === 422 && options.parse422Error) {
      const rejectedError = options.parse422Error(errorPayload, response)
      if (rejectedError) {
        throw rejectedError
      }
    }
    if (response.status === 429 && isErrorResponse(errorPayload)) {
      throw new TooManyRequestsError(errorPayload, response)
    }
    if (isErrorResponse(errorPayload)) {
      throw new ServerApiError(errorPayload, response.status, response)
    }

    throw RequestError.unknown(response, errorPayload)
  }

  private async parseJson<T>(response: Response): Promise<T> {
    try {
      // The caller specifies the expected shape of the parsed JSON via the generic `T`.
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
      return (await response.json()) as T
    } catch (e) {
      throw new SdkError('Failed to parse JSON response', response, toError(e))
    }
  }

  /**
   * Parse the body of an error (non-ok) response defensively. Unlike {@link parseJson}, this never
   * throws: proxies and load balancers can return non-JSON error bodies (e.g. an HTML error page),
   * and we still want to surface a {@link RequestError} rather than a top-level {@link SdkError}.
   * A non-JSON body is returned as raw text so it is preserved on `RequestError.responseBody`.
   */
  private async parseErrorBody(response: Response): Promise<unknown> {
    let text: string
    try {
      text = await response.clone().text()
    } catch {
      return undefined
    }

    if (text === '') {
      return undefined
    }

    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
}
