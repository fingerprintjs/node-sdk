import {
  BulkLabelsRejectedError,
  EventLabelsRejectedError,
  FingerprintServerApiClient,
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
  const client = new FingerprintServerApiClient({ region: Region.EU, apiKey })

  describe('submitEventFraudLabels', () => {
    it('submits event fraud labels and returns 200 result', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Labels200, 200))

      const response = await client.submitEventFraudLabels(LabelsRequest)

      expect(response).toEqual(Labels200)
      expect(mockFetch).toHaveBeenCalledWith(`https://eu.api.fpjs.io/v4/labels?${ii}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(LabelsRequest),
      })
    })

    it('throws EventLabelsRejectedError on 422 rejected response', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Labels422, 422))

      const caught = await client.submitEventFraudLabels(LabelsRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(EventLabelsRejectedError)
      expect(caught).toBeInstanceOf(RequestError)
      expect(caught).not.toBeInstanceOf(ServerApiError)

      const err = caught as EventLabelsRejectedError
      expect(err.statusCode).toBe(422)
      expect(err.errorCode).toBe('rejected')
      expect(err.responseBody).toEqual(Labels422)
      expect(err.errors).toEqual(Labels422.errors)
      expect(err.message).toBe(Labels422.errors[0].message)
    })

    it('defaults errors to [] and uses fallback message when 422 omits errors', async () => {
      const rejectedWithoutErrors = {
        source_id: Labels422.source_id,
        source_type: Labels422.source_type,
        event_id: Labels422.event_id,
        status: 'rejected',
      }
      mockFetch.mockResolvedValueOnce(createJsonResponse(rejectedWithoutErrors, 422))

      const caught = await client.submitEventFraudLabels(LabelsRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(EventLabelsRejectedError)
      const err = caught as EventLabelsRejectedError
      expect(err.errors).toEqual([])
      expect(err.message).toBe('Event fraud labels submission rejected')
    })

    it('falls back to ServerApiError when 422 carries a standard ErrorResponse', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Error400BodyInvalid, 422))

      const caught = await client.submitEventFraudLabels(LabelsRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).not.toBeInstanceOf(EventLabelsRejectedError)
      expect(caught).toMatchObject({
        statusCode: 422,
        errorCode: Error400BodyInvalid.error.code,
        message: Error400BodyInvalid.error.message,
      })
    })

    it.each([
      ['unexpected object', { unexpected: true }],
      ['non-rejected status', { ...Labels422, status: 'applied' }],
      ['malformed errors array', { ...Labels422, errors: [{ code: 123 }] }],
    ])('falls back to RequestError.unknown when 422 body has %s', async (_label, payload) => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(payload, 422))

      const caught = await client.submitEventFraudLabels(LabelsRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(RequestError)
      expect(caught).not.toBeInstanceOf(EventLabelsRejectedError)
      expect(caught).not.toBeInstanceOf(BulkLabelsRejectedError)
      expect(caught).toMatchObject({ statusCode: 422, message: 'Unknown error' })
    })

    it.each([
      [400, Error400BodyInvalid],
      [403, Error403],
      [413, Error413],
      [503, Error503],
    ])('throws ServerApiError on %i error', async (status, payload) => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(payload, status))

      const caught = await client.submitEventFraudLabels(LabelsRequest).catch((e: unknown) => e)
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

    it('throws SdkError without calling fetch when body is missing', async () => {
      // @ts-expect-error runtime guard test for untyped callers
      await expect(client.submitEventFraudLabels(undefined)).rejects.toThrow(new SdkError('body is not set'))
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('submitBulkFraudLabels', () => {
    it('submits bulk fraud labels and returns 202 result', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Bulk202, 202))

      const response = await client.submitBulkFraudLabels(BulkRequest)

      expect(response).toEqual(Bulk202)
      expect(mockFetch).toHaveBeenCalledWith(`https://eu.api.fpjs.io/v4/labels/bulk?${ii}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(BulkRequest),
      })
    })

    it('throws BulkLabelsRejectedError on 422 rejected response', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Bulk422, 422))

      const caught = await client.submitBulkFraudLabels(BulkRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(BulkLabelsRejectedError)
      expect(caught).toBeInstanceOf(RequestError)
      expect(caught).not.toBeInstanceOf(ServerApiError)

      const err = caught as BulkLabelsRejectedError
      expect(err.statusCode).toBe(422)
      expect(err.errorCode).toBe('rejected')
      expect(err.responseBody).toEqual(Bulk422)
      expect(err.errors).toEqual(Bulk422.errors)
    })

    it('defaults errors to {} when 422 bulk response omits errors', async () => {
      const rejectedWithoutErrors = {
        source_id: Bulk422.source_id,
        source_type: Bulk422.source_type,
        status: 'rejected',
      }
      mockFetch.mockResolvedValueOnce(createJsonResponse(rejectedWithoutErrors, 422))

      const caught = await client.submitBulkFraudLabels(BulkRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(BulkLabelsRejectedError)
      expect((caught as BulkLabelsRejectedError).errors).toEqual({})
    })

    it('falls back to ServerApiError when 422 bulk response carries a standard ErrorResponse', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Error400BodyInvalid, 422))

      const caught = await client.submitBulkFraudLabels(BulkRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).not.toBeInstanceOf(BulkLabelsRejectedError)
      expect(caught).toMatchObject({
        statusCode: 422,
        errorCode: Error400BodyInvalid.error.code,
      })
    })

    it.each([
      ['unexpected object', { unexpected: true }],
      ['non-rejected status', { ...Bulk422, status: 'queued' }],
      ['array instead of record', { ...Bulk422, errors: [] }],
      ['non-array entry in errors map', { ...Bulk422, errors: { e1: 'not-an-array' } }],
      ['malformed error item in errors map', { ...Bulk422, errors: { e1: [{ code: 123 }] } }],
    ])('falls back to RequestError.unknown when 422 bulk body has %s', async (_label, payload) => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(payload, 422))

      const caught = await client.submitBulkFraudLabels(BulkRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(RequestError)
      expect(caught).not.toBeInstanceOf(BulkLabelsRejectedError)
      expect(caught).not.toBeInstanceOf(EventLabelsRejectedError)
      expect(caught).toMatchObject({ statusCode: 422, message: 'Unknown error' })
    })

    it.each([
      [400, Error400BodyInvalid],
      [413, Error413],
    ])('throws ServerApiError on %i error', async (status, payload) => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(payload, status))

      const caught = await client.submitBulkFraudLabels(BulkRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).toMatchObject({
        statusCode: status,
        errorCode: payload.error.code,
      })
    })

    it('throws SdkError without calling fetch when body is missing', async () => {
      // @ts-expect-error runtime guard test for untyped callers
      await expect(client.submitBulkFraudLabels(undefined)).rejects.toThrow(new SdkError('body is not set'))
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('startFraudLabelsUpload', () => {
    it('starts a CSV upload and returns destination details', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Upload200, 200))

      const response = await client.startFraudLabelsUpload(UploadRequest)

      expect(response).toEqual(Upload200)
      expect(mockFetch).toHaveBeenCalledWith(`https://eu.api.fpjs.io/v4/labels/upload?${ii}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(UploadRequest),
      })
    })

    it.each([
      [400, Error400BodyInvalid],
      [403, Error403],
      [413, Error413],
    ])('throws ServerApiError on %i error', async (status, payload) => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(payload, status))

      const caught = await client.startFraudLabelsUpload(UploadRequest).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).toMatchObject({
        statusCode: status,
        errorCode: payload.error.code,
      })
    })

    it('throws SdkError without calling fetch when body is missing', async () => {
      // @ts-expect-error runtime guard test for untyped callers
      await expect(client.startFraudLabelsUpload(undefined)).rejects.toThrow(new SdkError('body is not set'))
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('listLabelSubmissions', () => {
    it('lists label submissions with no filter', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(LabelSubmissions200, 200))

      const response = await client.listLabelSubmissions()

      expect(response).toEqual(LabelSubmissions200)
      expect(mockFetch).toHaveBeenCalledWith(`https://eu.api.fpjs.io/v4/label-submissions?${ii}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      })
    })

    it('serializes repeated status query parameters, limit, and pagination_key', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(LabelSubmissions200, 200))

      await client.listLabelSubmissions({
        status: ['queued', 'running'],
        limit: 5,
        pagination_key: 'next_page_token',
      })

      expect(mockFetch).toHaveBeenCalledWith(
        `https://eu.api.fpjs.io/v4/label-submissions?status=queued&status=running&limit=5&pagination_key=next_page_token&${ii}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        }
      )
    })

    it('throws ServerApiError on 400 invalid status error', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Error400StatusInvalid, 400))

      const caught = await client.listLabelSubmissions({ limit: 5 }).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).toMatchObject({
        statusCode: 400,
        errorCode: Error400StatusInvalid.error.code,
        message: Error400StatusInvalid.error.message,
      })
    })
  })

  describe('getLabelSubmission', () => {
    const sourceId = '1786370416667.4gsLK5'

    it('gets a label submission by sourceId', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(LabelSubmission200, 200))

      const response = await client.getLabelSubmission(sourceId)

      expect(response).toEqual(LabelSubmission200)
      expect(mockFetch).toHaveBeenCalledWith(`https://eu.api.fpjs.io/v4/label-submissions/${sourceId}?${ii}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      })
    })

    it('throws ServerApiError with label_submission_not_found on 404', async () => {
      mockFetch.mockResolvedValueOnce(createJsonResponse(Error404NotFound, 404))

      const caught = await client.getLabelSubmission(sourceId).catch((e: unknown) => e)
      expect(caught).toBeInstanceOf(ServerApiError)
      expect(caught).toMatchObject({
        statusCode: 404,
        errorCode: 'label_submission_not_found',
        message: Error404NotFound.error.message,
      })
    })
  })
})
