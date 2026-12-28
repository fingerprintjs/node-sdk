import { describe, expect, it } from 'vitest'
import { toError } from '../../src/errors/toError'

describe('toError', () => {
  it('returns Error instances unchanged', () => {
    const error = new Error('test error')
    const result = toError(error)

    expect(result).toBe(error)
    expect(result).toBeInstanceOf(Error)
  })

  it('uses the message from error-like objects', () => {
    const result = toError({ message: 'test error' })

    expect(result).toBeInstanceOf(Error)
    expect(result).toMatchObject({
      message: 'test error',
    })
  })

  it('serializes plain objects without message properties', () => {
    const result = toError({ code: 'test_error' })

    expect(result).toBeInstanceOf(Error)
    expect(result).toMatchObject({
      message: '{"code":"test_error"}',
    })
  })

  it('falls back to an Error when a value cannot be converted to a string', () => {
    expect(toError(Object.create(null))).toBeInstanceOf(Error)
  })

  it('falls back to an Error when a property cannot be serialized as JSON', () => {
    expect(toError({ code: BigInt(1) })).toBeInstanceOf(Error)
  })
})
