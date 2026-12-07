import crypto from 'crypto'

const SIGNATURE_VERSION = 'v1'
const SIGNATURE_HEX_LENGTH = 64

function computeHmacSignature(data: Buffer, secret: string): Buffer {
  return Buffer.from(crypto.createHmac('sha256', secret).update(data).digest('hex'))
}

function parseV1Signature(signature: string): Buffer | undefined {
  const parts = signature.split('=')
  if (parts.length !== 2) {
    return undefined
  }
  const [version, hash] = parts
  if (version !== SIGNATURE_VERSION || hash.length !== SIGNATURE_HEX_LENGTH) {
    return undefined
  }
  const received = Buffer.from(hash)
  // timingSafeEqual throws on buffers of different lengths. Compare byte lengths, not string
  // lengths, because a multibyte character makes the buffer longer than the string.
  return received.length === SIGNATURE_HEX_LENGTH ? received : undefined
}

export interface IsValidWebhookSignatureParams {
  /**
   * The value of the "fpjs-event-signature" header.
   * */
  header: string
  /**
   * The raw data of the incoming request
   * */
  data: Buffer
  /**
   * The secret key used to sign the request.
   * */
  secret: string
}

/**
 * Verifies the HMAC signature extracted from the "fpjs-event-signature" header of the incoming request. This is a part of the webhook signing process, which is available only for enterprise customers.
 * If you wish to enable it, please contact our support: https://fingerprint.com/support
 *
 * @param {IsValidWebhookSignatureParams} params
 * @param {string} params.header - The value of the "fpjs-event-signature" header.
 * @param {Buffer} params.data - The raw data of the incoming request.
 * @param {string} params.secret - The secret key used to sign the request.
 *
 * @return {boolean} true if the signature is valid, false otherwise.
 * @throws {Error} When `secret` is empty.
 *
 * @example
 * ```javascript
 * // Webhook endpoint handler
 * export async function POST(request: Request) {
 *   try {
 *     const secret = process.env.WEBHOOK_SIGNATURE_SECRET;
 *     const header = request.headers.get("fpjs-event-signature");
 *     const data = Buffer.from(await request.arrayBuffer());
 *
 *     if (!secret) {
 *       return Response.json(
 *         { message: "Secret is not set." },
 *         { status: 500 },
 *       );
 *     }
 *
 *     if (!header) {
 *       return Response.json(
 *         { message: "fpjs-event-signature header not found." },
 *         { status: 400 },
 *       );
 *     }
 *
 *     if (!isValidWebhookSignature({ header, data, secret })) {
 *       return Response.json(
 *         { message: "Webhook signature is invalid." },
 *         { status: 403 },
 *       );
 *     }
 *
 *     return Response.json({ message: "Webhook received." });
 *   } catch (error) {
 *     return Response.json({ error }, { status: 500 });
 *   }
 * }
 * ```
 */
export function isValidWebhookSignature(params: IsValidWebhookSignatureParams): boolean {
  const { header, data, secret } = params

  if (typeof secret !== 'string' || secret.length === 0) {
    throw new Error('Webhook secret must not be empty')
  }
  if (typeof header !== 'string' || header.length === 0) {
    return false
  }

  let expected: Buffer | undefined
  for (const signature of header.split(',')) {
    const received = parseV1Signature(signature)
    if (received === undefined) {
      continue
    }

    expected ??= computeHmacSignature(data, secret)
    if (crypto.timingSafeEqual(received, expected)) {
      return true
    }
  }
  return false
}
