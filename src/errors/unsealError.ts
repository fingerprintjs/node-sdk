import { Buffer } from 'buffer'
import { DecryptionKey } from '../sealedResults'

/**
 * Decryption failure for one key. Collected on {@link UnsealAggregateError};
 * not thrown from {@link unsealEventsResponse}.
 */
export class UnsealError extends Error {
  /**
   * @deprecated No longer contains raw key bytes. Use {@link keyIndex} and {@link algorithm} instead.
   */
  declare readonly key: DecryptionKey

  /**
   * Decryption algorithm configured for the failed key.
   */
  readonly algorithm: DecryptionKey['algorithm']

  /**
   * @param key - Decryption key entry that failed (only its algorithm is retained; raw key bytes are not stored).
   * @param error - Underlying decryption or decompression error.
   * @param keyIndex - 0-based index of the failed key in the `decryptionKeys` array.
   */
  constructor(
    key: DecryptionKey,
    readonly error?: Error,
    readonly keyIndex?: number
  ) {
    let msg = `Unable to decrypt sealed data`

    if (error) {
      msg = msg.concat(`: ${error.message}`)
    }

    super(msg, { cause: error })
    this.name = 'UnsealError'
    this.algorithm = key.algorithm
    Object.defineProperty(this, 'key', {
      value: { key: Buffer.alloc(0), algorithm: key.algorithm },
      enumerable: false,
    })
  }
}

/**
 * Every decryption key failed. Inspect {@link errors} for per-key
 * {@link UnsealError} details.
 */
export class UnsealAggregateError extends Error {
  constructor(readonly errors: UnsealError[]) {
    super('Unable to decrypt sealed data')
    this.name = 'UnsealAggregateError'
  }

  addError(error: UnsealError) {
    this.errors.push(error)
  }

  toString() {
    return this.errors.map((e) => e.toString()).join('\n')
  }
}
