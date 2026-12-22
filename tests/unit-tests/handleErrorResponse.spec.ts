import { describe, expect, it } from 'vitest'
import { isLabelSubmissionRejectedErrorResponse } from '../../src/errors/handleErrorResponse'

describe('isLabelSubmissionRejectedErrorResponse', () => {
  const validPayload = {
    error: { code: 'label_submission_rejected', message: 'Submission rejected' },
    source_id: '1786370416667.4gsLK5',
    label_submission_errors: {
      '1786370416667.aBcDeF': [{ code: 'event_too_old', message: 'Event is too old' }],
    },
  }

  it('returns true for a valid rejected payload', () => {
    expect(isLabelSubmissionRejectedErrorResponse(validPayload)).toBe(true)
  })

  it('returns true when label_submission_errors is an empty map', () => {
    expect(isLabelSubmissionRejectedErrorResponse({ ...validPayload, label_submission_errors: {} })).toBe(true)
  })

  it.each([
    ['null', null],
    ['primitive', 'rejected'],
    ['array', []],
    ['missing source_id', { error: validPayload.error, label_submission_errors: validPayload.label_submission_errors }],
    ['non-string source_id', { ...validPayload, source_id: 123 }],
    ['null label_submission_errors', { ...validPayload, label_submission_errors: null }],
    ['array label_submission_errors', { ...validPayload, label_submission_errors: [] }],
    ['non-array entry in label_submission_errors', { ...validPayload, label_submission_errors: { e1: 'bad' } }],
    [
      'malformed item in label_submission_errors',
      { ...validPayload, label_submission_errors: { e1: [{ code: 123, message: 'bad' }] } },
    ],
    [
      'missing error object with valid source_id and label_submission_errors',
      { source_id: validPayload.source_id, label_submission_errors: validPayload.label_submission_errors },
    ],
    ['null error object', { ...validPayload, error: null }],
    ['malformed error object (missing message)', { ...validPayload, error: { code: 'label_submission_rejected' } }],
    ['malformed error object (non-string code)', { ...validPayload, error: { code: 422, message: 'bad' } }],
  ])('returns false for %s', (_label, payload) => {
    expect(isLabelSubmissionRejectedErrorResponse(payload)).toBe(false)
  })
})
