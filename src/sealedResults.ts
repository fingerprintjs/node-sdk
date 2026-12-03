import { createDecipheriv } from 'crypto'
import { inflateRaw } from 'zlib'
import { promisify } from 'util'
import { Event } from './types'
import { UnsealAggregateError, UnsealError } from './errors/unsealError'
import { toError } from './errors/toError'
import { Buffer } from 'buffer'

const asyncInflateRaw = promisify(inflateRaw)

export enum DecryptionAlgorithm {
  Aes256Gcm = 'aes-256-gcm',
}

export interface DecryptionKey {
  key: Buffer
  algorithm: DecryptionAlgorithm | `${DecryptionAlgorithm}`
}

const SEALED_HEADER = Buffer.from([0x9e, 0x85, 0xdc, 0xed])
const AES_256_GCM_NONCE_LENGTH = 12
const AES_256_GCM_AUTH_TAG_LENGTH = 16
const AES_256_GCM_MIN_SEALED_LENGTH = SEALED_HEADER.length + AES_256_GCM_NONCE_LENGTH + AES_256_GCM_AUTH_TAG_LENGTH

function isEventResponse(data: unknown): data is Event {
  return typeof data === 'object' && data !== null && 'event_id' in data && 'timestamp' in data
}

/**
 * @private
 * */
export function parseEventsResponse(unsealed: string): Event {
  const json: unknown = JSON.parse(unsealed)

  if (!isEventResponse(json)) {
    throw new Error('Sealed data is not valid events response')
  }

  return json
}

/**
 * Decrypts the sealed response with the provided keys.
 * The SDK will try to decrypt the result with each key until it succeeds.
 * To learn more about sealed results visit: https://docs.fingerprint.com/docs/sealed-client-results
 * @throws {UnsealAggregateError} When every decryption key fails.
 * @throws {Error} Invalid sealed header, unsupported algorithm, or decrypted JSON is not an event.
 */
export async function unsealEventsResponse(sealedData: Buffer, decryptionKeys: DecryptionKey[]): Promise<Event> {
  const unsealed = await unseal(sealedData, decryptionKeys)

  return parseEventsResponse(unsealed)
}

/**
 * @private
 * */
export async function unseal(sealedData: Buffer, decryptionKeys: DecryptionKey[]) {
  if (sealedData.subarray(0, SEALED_HEADER.length).toString('hex') !== SEALED_HEADER.toString('hex')) {
    throw new Error('Invalid sealed data header')
  }

  const errors = new UnsealAggregateError([])

  for (let i = 0; i < decryptionKeys.length; i++) {
    const decryptionKey = decryptionKeys[i]
    switch (decryptionKey.algorithm) {
      // Both cases are the same runtime value, but `algorithm` accepts the enum member and the
      // string literal as distinct types, so switch-exhaustiveness-check requires matching both.
      case DecryptionAlgorithm.Aes256Gcm:
      case 'aes-256-gcm':
        try {
          return await unsealAes256Gcm(sealedData, decryptionKey.key)
        } catch (e) {
          errors.addError(new UnsealError(decryptionKey, toError(e), i))
          continue
        }

      default:
        throw new Error(`Unsupported decryption algorithm: ${String(decryptionKey.algorithm)}`)
    }
  }

  throw errors
}

async function unsealAes256Gcm(sealedData: Buffer, decryptionKey: Buffer) {
  if (sealedData.length < AES_256_GCM_MIN_SEALED_LENGTH) {
    throw new Error('Sealed data is too short')
  }

  const nonce = sealedData.subarray(SEALED_HEADER.length, SEALED_HEADER.length + AES_256_GCM_NONCE_LENGTH)
  const authTag = sealedData.subarray(-AES_256_GCM_AUTH_TAG_LENGTH)
  const ciphertext = sealedData.subarray(SEALED_HEADER.length + AES_256_GCM_NONCE_LENGTH, -AES_256_GCM_AUTH_TAG_LENGTH)

  const decipher = createDecipheriv('aes-256-gcm', decryptionKey, nonce, {
    authTagLength: AES_256_GCM_AUTH_TAG_LENGTH,
  }).setAuthTag(authTag)
  const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()])

  const payload = await asyncInflateRaw(compressed)

  return payload.toString()
}
