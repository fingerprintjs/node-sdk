/**
 * Validates each implemented SDK method's outgoing HTTP request against `resources/fingerprint-server-api.yaml`
 * (method, path, auth, required header parameters, `Content-Type`, and JSON body).
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as yaml from 'yaml'
import { describe, expect, it } from 'vitest'
import { FingerprintServerApiClient, Region } from '../../src'
import { mockFetch } from './mockFetch'
import { createJsonResponse } from './utils'

interface OpenApiParameter {
  name: string
  in: string
  required?: boolean
}

interface OpenApiOperation {
  operationId: string
  security?: Record<string, string[]>[]
  parameters?: OpenApiParameter[]
  requestBody?: {
    required?: boolean
    content?: Record<string, unknown>
  }
  responses?: Record<string, { content?: Record<string, unknown> }>
}

interface OpenApiDocument {
  security?: Record<string, string[]>[]
  paths: Record<string, Partial<Record<string, OpenApiOperation>>>
}

const HTTP_METHODS = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'])

const specPath = path.resolve(__dirname, '../../resources/fingerprint-server-api.yaml')
const spec = yaml.parse(fs.readFileSync(specPath, 'utf-8')) as OpenApiDocument

const specOperations = Object.entries(spec.paths).flatMap(([pathTemplate, pathItem]) =>
  Object.entries(pathItem)
    .filter(([key]) => HTTP_METHODS.has(key))
    .map(([method, operation]) => ({
      pathTemplate,
      method,
      operation: operation as OpenApiOperation,
    }))
)

describe('[Mocked response] OpenAPI request contract', () => {
  const apiKey = 'dummy_api_key'
  const client = new FingerprintServerApiClient({ region: Region.Global, apiKey })

  const operationFixtures: Record<
    string,
    {
      pathParams?: Record<string, string>
      invoke: () => Promise<unknown>
    }
  > = {
    getEvent: {
      pathParams: { event_id: '1708102555327.NLOjmg' },
      invoke: () => client.getEvent('1708102555327.NLOjmg'),
    },
    updateEvent: {
      pathParams: { event_id: '1708102555327.NLOjmg' },
      invoke: () => client.updateEvent('1708102555327.NLOjmg', { linked_id: 'linked_id', suspect: true }),
    },
    searchEvents: {
      invoke: () => client.searchEvents({ limit: 10 }),
    },
    deleteVisitorData: {
      pathParams: { visitor_id: 'Ibk1527CUFmcnjLwIs4A9' },
      invoke: () => client.deleteVisitorData('Ibk1527CUFmcnjLwIs4A9'),
    },
    submitEventFraudLabels: {
      invoke: () =>
        client.submitEventFraudLabels({
          event_id: '1735401600000.AbCdEf',
          labels: [{ label: 'payment_fraud', state: true }],
        }),
    },
    submitBulkFraudLabels: {
      invoke: () =>
        client.submitBulkFraudLabels({
          events: [{ event_id: '1735401600000.AbCdEf', labels: [{ label: 'payment_fraud', state: true }] }],
        }),
    },
    startFraudLabelsUpload: {
      invoke: () => client.startFraudLabelsUpload({ file_name: 'fraud-labels.csv' }),
    },
    listLabelSubmissions: {
      invoke: () => client.listLabelSubmissions({ limit: 10 }),
    },
    getLabelSubmission: {
      pathParams: { source_id: '1786370416667.4gsLK5' },
      invoke: () => client.getLabelSubmission('1786370416667.4gsLK5'),
    },
  }

  it('covers every operation in the OpenAPI schema', () => {
    const specOperationIds = specOperations.map(({ operation }) => operation.operationId).sort()
    expect(Object.keys(operationFixtures).sort()).toEqual(specOperationIds)
  })

  describe.each(specOperations)(
    '$operation.operationId ($method $pathTemplate)',
    ({ pathTemplate, method, operation }) => {
      it('sends method, path, auth, headers, and body matching the OpenAPI schema', async () => {
        const fixture = operationFixtures[operation.operationId]

        const successStatusKey = Object.keys(operation.responses ?? {}).find((code) => /^2\d\d$/.test(code)) ?? '200'
        const successStatus = Number(successStatusKey)
        const successResponse = operation.responses?.[successStatusKey]
        const expectsJsonResponse = Boolean(successResponse?.content?.['application/json'])
        mockFetch.mockResolvedValueOnce(
          expectsJsonResponse
            ? createJsonResponse({}, successStatus)
            : new Response(undefined, { headers: { 'content-length': '0' } })
        )

        await fixture.invoke()

        expect(mockFetch).toHaveBeenCalledTimes(1)
        const [requestedUrl, requestInit] = mockFetch.mock.calls[0] as [string, RequestInit | undefined]

        const expectedPath = pathTemplate.replace(/{(.*?)}/g, (_, param: string) => fixture.pathParams?.[param] ?? '')
        expect(new URL(requestedUrl).pathname).toBe(`/v4${expectedPath}`)
        expect(requestInit?.method).toBe(method.toUpperCase())

        const headers = new Headers(requestInit?.headers)

        const effectiveSecurity = operation.security ?? spec.security ?? []
        if (effectiveSecurity.some((entry) => 'bearerAuth' in entry)) {
          expect(headers.get('authorization')).toBe(`Bearer ${apiKey}`)
        }

        const requiredHeaderParams = (operation.parameters ?? []).filter(
          (param) => param.in === 'header' && param.required === true
        )
        for (const param of requiredHeaderParams) {
          expect(headers.get(param.name)).not.toBeNull()
        }

        const requestBodyContentTypes = Object.keys(operation.requestBody?.content ?? {})
        if (requestBodyContentTypes.length > 0) {
          const contentType = headers.get('content-type')
          expect(requestBodyContentTypes).toContain(contentType)
          expect(typeof requestInit?.body).toBe('string')
          if (contentType === 'application/json') {
            expect(() => JSON.parse(requestInit?.body as string) as unknown).not.toThrow()
          }
        } else {
          expect(headers.get('content-type')).toBeNull()
          expect(requestInit?.body).toBeUndefined()
        }
      })
    }
  )
})
