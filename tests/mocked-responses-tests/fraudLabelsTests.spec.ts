import {
  FingerprintServerApiClient,
  LabelSubmissionRejectedError,
  Region,
  RequestError,
  SdkError,
  ServerApiError,
  TooManyRequestsError,
} from '../../src'
import { getIntegrationInfo } from '../../src/urlUtils'
import { describe, expect, it } from 'vitest'
import { mockFetch } from './mockFetch'
import { createJsonResponse } from './utils'
import LabelsRequest from './mocked-responses-data/labels/labels.json'
import Labels200 from './mocked-responses-data/labels/labels_200.json'
import Labels422 from './mocked-responses-data/labels/labels_422_rejected.json'
import BulkRequest from './mocked-responses-data/labels/bulk.json'
import Bulk202 from './mocked-responses-data/labels/bulk_202.json'
import Bulk422 from './mocked-responses-data/labels/bulk_422_rejected.json'
import UploadRequest from './mocked-responses-data/labels/upload.json'
import Upload200 from './mocked-responses-data/labels/upload_200.json'
import LabelSubmissions200 from './mocked-responses-data/labels/label_submissions_200.json'
import LabelSubmission200 from './mocked-responses-data/labels/label_submission_200.json'
import Error400BodyInvalid from './mocked-responses-data/errors/400_request_body_invalid.json'
import Error400StatusInvalid from './mocked-responses-data/errors/400_label_submission_status_invalid.json'
import Error403 from './mocked-responses-data/errors/403_feature_not_enabled.json'
import Error404NotFound from './mocked-responses-data/errors/404_label_submission_not_found.json'
import Error413 from './mocked-responses-data/errors/413_payload_too_large.json'
import Error429 from './mocked-responses-data/errors/429_too_many_requests.json'
import Error503 from './mocked-responses-data/errors/503_service_unavailable.json'

describe('[Mocked response] Fraud Labels', () => {
  const apiKey = 'dummy_api_key'
  const ii = `ii=${encodeURIComponent(getIntegrationInfo())}`
  const sourceId = '1786370416667.4gsLK5'
  const client = new FingerprintServerApiClient({ region: Region.EU, apiKey })

  const authHeaders = { Authorization: `Bearer ${apiKey}` }
  const jsonHeaders = { ...authHeaders, 'Content-Type': 'application/json' }

  it.each([
    {
      name: 'submitEventFraudLabels',
      invoke: () => client.submitEventFraudLabels(LabelsRequest),
      status: 200,
      fixture: Labels200,
      url: `https://eu.api.fpjs.io/v4/labels?${ii}`,
      init: { method: 'POST', headers: jsonHeaders, body: JSON.stringify(LabelsRequest) },
    },
    {
      name: 'submitBulkFraudLabels',
      invoke: () => client.submitBulkFraudLabels(BulkRequest),
      status: 202,
      fixture: Bulk202,
      url: `https://eu.api.fpjs.io/v4/labels/bulk?${ii}`,
      init: { method: 'POST', headers: jsonHeaders, body: JSON.stringify(BulkRequest) },
    },
    {
      name: 'startFraudLabelsUpload',
      invoke: () => client.startFraudLabelsUpload(UploadRequest),
      status: 200,
      fixture: Upload200,
      url: `https://eu.api.fpjs.io/v4/labels/upload?${ii}`,
      init: { method: 'POST', headers: jsonHeaders, body: JSON.stringify(UploadRequest) },
    },
    {
      name: 'listLabelSubmissions',
      invoke: () => client.listLabelSubmissions(),
      status: 200,
      fixture: LabelSubmissions200,
      url: `https://eu.api.fpjs.io/v4/label-submissions?${ii}`,
      init: { method: 'GET', headers: authHeaders },
    },
    {
      name: 'getLabelSubmission',
      invoke: () => client.getLabelSubmission(sourceId),
      status: 200,
      fixture: LabelSubmission200,
      url: `https://eu.api.fpjs.io/v4/label-submissions/${sourceId}?${ii}`,
      init: { method: 'GET', headers: authHeaders },
    },
  ])('$name returns $status response with expected request', async ({ invoke, status, fixture, url, init }) => {
    mockFetch.mockResolvedValueOnce(createJsonResponse(fixture, status))

    const response = await invoke()

    expect(response).toEqual(fixture)
    expect(mockFetch).toHaveBeenCalledWith(url, init)
  })

  it('listLabelSubmissions serializes repeated status query parameters, limit, and pagination_key', async () => {
    mockFetch.mockResolvedValueOnce(createJsonResponse(LabelSubmissions200, 200))

    await client.listLabelSubmissions({
      status: ['queued', 'running'],
      limit: 5,
      pagination_key: 'next_page_token',
    })

    expect(mockFetch).toHaveBeenCalledWith(
      `https://eu.api.fpjs.io/v4/label-submissions?status=queued&status=running&limit=5&pagination_key=next_page_token&${ii}`,
      { method: 'GET', headers: authHeaders }
    )
  })

  it.each([
    // @ts-expect-error runtime guard test for untyped callers
    ['submitEventFraudLabels', () => client.submitEventFraudLabels(undefined)],
    // @ts-expect-error runtime guard test for untyped callers
    ['submitBulkFraudLabels', () => client.submitBulkFraudLabels(undefined)],
    // @ts-expect-error runtime guard test for untyped callers
    ['startFraudLabelsUpload', () => client.startFraudLabelsUpload(undefined)],
  ])('%s throws SdkError without calling fetch when body is missing', async (_name, invoke) => {
    await expect(invoke()).rejects.toThrow(new SdkError('body is not set'))
    expect(mockFetch).not.toHaveBeenCalled()
  })

  describe('422 LabelSubmissionRejectedError', () => {
    it.each([
      ['submitEventFraudLabels', () => client.submitEventFraudLabels(LabelsRequest), Labels422],
      ['submitBulkFraudLabels', () => client.submitBulkFraudLabels(BulkRequest), Bulk422],
    ])('%s throws LabelSubmissionRejectedError on 422 rejected response', async (_name, invoke, fixture) => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(fixture, 422))

      const caught = await invoke().catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(LabelSubmissionRejectedError)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).toBeInstanceOf(RequestError)
      expect(caught).toBeInstanceOf(SdkError)

      const err = caught as LabelSubmissionRejectedError
      expect(err.statusCode).toBe(422)
      expect(err.errorCode).toBe('label_submission_rejected')
      expect(err.message).toBe(fixture.error.message)
      expect(err.sourceId).toBe(fixture.source_id)
      expect(err.labelSubmissionErrors).toEqual(fixture.label_submission_errors)
      expect(err.responseBody).toEqual(fixture)
    })

    it.each([
      ['standard ErrorResponse without label fields', Error400BodyInvalid],
      ['missing source_id', { error: Labels422.error, label_submission_errors: Labels422.label_submission_errors }],
      ['array instead of label_submission_errors map', { ...Labels422, label_submission_errors: [] }],
      [
        'non-array entry in label_submission_errors map',
        { ...Labels422, label_submission_errors: { e1: 'not-an-array' } },
      ],
      [
        'malformed error item in label_submission_errors map',
        { ...Labels422, label_submission_errors: { e1: [{ code: 123 }] } },
      ],
    ])('falls back to ServerApiError when 422 has %s', async (_label, payload) => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(payload, 422))

      const caught = await client.submitEventFraudLabels(LabelsRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).not.toBeInstanceOf(LabelSubmissionRejectedError)
      expect(caught).toMatchObject({
        statusCode: 422,
        errorCode: payload.error.code,
        message: payload.error.message,
      })
    })

    it('falls back to RequestError.unknown when 422 body is not an ErrorResponse', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse({ unexpected: true }, 422))

      const caught = await client.submitEventFraudLabels(LabelsRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(RequestError)
      expect(caught).not.toBeInstanceOf(ServerApiError)
      expect(caught).not.toBeInstanceOf(LabelSubmissionRejectedError)
      expect(caught).toMatchObject({ statusCode: 422, message: 'Unknown error' })
    })
  })

  describe('error responses', () => {
    it.each([
      [400, Error400BodyInvalid, () => client.submitEventFraudLabels(LabelsRequest)],
      [400, Error400StatusInvalid, () => client.listLabelSubmissions({ limit: 5 })],
      [403, Error403, () => client.startFraudLabelsUpload(UploadRequest)],
      [404, Error404NotFound, () => client.getLabelSubmission(sourceId)],
      [413, Error413, () => client.submitBulkFraudLabels(BulkRequest)],
      [503, Error503, () => client.submitEventFraudLabels(LabelsRequest)],
    ])('throws ServerApiError on %i error', async (status, payload, invoke) => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(payload, status))

      const caught = await invoke().catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).toMatchObject({
        statusCode: status,
        errorCode: payload.error.code,
        message: payload.error.message,
      })
    })

    it('throws TooManyRequestsError on 429 error', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Error429, 429))

      const caught = await client.submitEventFraudLabels(LabelsRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(TooManyRequestsError)
      expect(caught).toMatchObject({
        statusCode: 429,
        errorCode: Error429.error.code,
      })
    })
  })
})
