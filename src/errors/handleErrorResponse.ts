import { ErrorResponse, LabelSubmissionError, LabelSubmissionRejectedErrorResponse } from '../types'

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

export function isLabelSubmissionRejectedErrorResponse(value: unknown): value is LabelSubmissionRejectedErrorResponse {
  if (
    !isRecord(value) ||
    typeof value.source_id !== 'string' ||
    !isRecord(value.label_submission_errors) ||
    !Object.values(value.label_submission_errors).every(
      (entries) => Array.isArray(entries) && entries.every((item) => isLabelSubmissionError(item))
    )
  ) {
    return false
  }

  return isErrorResponse(value)
}
