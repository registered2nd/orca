import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { describeParamsSchema } from './app-function-params-schema'

describe('describeParamsSchema', () => {
  it('describes params as callers send them', () => {
    const params = z.object({
      id: z.string(),
      count: z.number().optional(),
      mode: z.enum(['fast', 'slow']).default('fast'),
      tag: z.literal('x').nullable(),
      paths: z.array(z.string()),
      target: z.union([z.string(), z.object({ pane: z.number() })]),
      env: z.record(z.string(), z.string()),
      raw: z.string().transform((value) => value.length)
    })

    expect(describeParamsSchema(params)).toEqual({
      type: 'object',
      properties: {
        id: { type: 'string' },
        count: { type: 'number' },
        mode: { enum: ['fast', 'slow'], default: 'fast' },
        tag: { anyOf: [{ const: 'x' }, { type: 'null' }] },
        paths: { type: 'array', items: { type: 'string' } },
        target: {
          anyOf: [
            { type: 'string' },
            { type: 'object', properties: { pane: { type: 'number' } }, required: ['pane'] }
          ]
        },
        env: { type: 'object', additionalProperties: { type: 'string' } },
        raw: { type: 'string' }
      },
      required: ['id', 'tag', 'paths', 'target', 'env', 'raw']
    })
  })

  it('reads schemas behind the lazy RPC contract proxy and stops at a recursive reference', () => {
    type Node = { name: string; children?: Node[] }
    const NodeSchema: z.ZodType<Node> = z.object({
      name: z.string(),
      children: z.array(z.lazy(() => NodeSchema)).optional()
    })
    const params = lazyZodSchema(() => z.object({ root: NodeSchema }))

    expect(describeParamsSchema(params)).toEqual({
      type: 'object',
      properties: {
        root: {
          type: 'object',
          properties: { name: { type: 'string' }, children: { type: 'array', items: {} } },
          required: ['name']
        }
      },
      required: ['root']
    })
  })
})
