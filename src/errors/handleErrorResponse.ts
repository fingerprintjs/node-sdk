import { ErrorResponse, LabelSubmissionBulkResult, LabelSubmissionError, LabelSubmissionEventResult } from '../types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLabelSubmissionError(value: unknown): value is LabelSubmissionError {
  return isRecord(value) && typeof value.code === 'string' && typeof value.message === 'string'
}

export function isErrorResponse(value: unknown): value is ErrorResponse {
  return (
    isRecord(value) &&
    isRecord(value.error) &&
    typeof value.error.code === 'string' &&
    typeof value.error.message === 'string'
  )
}

export function isRejectedEventLabelsResult(value: unknown): value is LabelSubmissionEventResult {
  if (
    !isRecord(value) ||
    typeof value.source_id !== 'string' ||
    typeof value.source_type !== 'string' ||
    typeof value.event_id !== 'string' ||
    value.status !== 'rejected'
  ) {
    return false
  }

  return (
    value.errors === undefined ||
    (Array.isArray(value.errors) && value.errors.every((item) => isLabelSubmissionError(item)))
  )
}

export function isRejectedBulkLabelsResult(value: unknown): value is LabelSubmissionBulkResult {
  if (
    !isRecord(value) ||
    typeof value.source_id !== 'string' ||
    typeof value.source_type !== 'string' ||
    value.status !== 'rejected'
  ) {
    return false
  }

  if (value.errors === undefined) {
    return true
  }

  if (!isRecord(value.errors)) {
    return false
  }

  return Object.values(value.errors).every(
    (entries) => Array.isArray(entries) && entries.every((item) => isLabelSubmissionError(item))
  )
}
