// Why not z.toJSONSchema: it keeps Zod's JSON Schema generator in the shared Zod chunk that
// main's startup workers load, past their size budget; this reads the schema definitions instead.
type SchemaDef = { readonly type: string } & Readonly<Record<string, unknown>>
type JsonSchema = Record<string, unknown>

function defOf(schema: unknown): SchemaDef | null {
  if (typeof schema !== 'object' || schema === null || !('_zod' in schema)) {
    return null
  }
  const internals: unknown = schema._zod
  if (typeof internals !== 'object' || internals === null || !('def' in internals)) {
    return null
  }
  const def: unknown = internals.def
  return typeof def === 'object' && def !== null && 'type' in def && typeof def.type === 'string'
    ? // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: every Zod v4 schema definition is an object with a string `type`.
      (def as SchemaDef)
    : null
}

/** True when the schema accepts a missing value on input (optional or defaulted). */
function isOptionalInput(schema: unknown): boolean {
  if (typeof schema !== 'object' || schema === null || !('_zod' in schema)) {
    return false
  }
  const internals: unknown = schema._zod
  return typeof internals === 'object' && internals !== null && 'optin' in internals
    ? internals.optin !== undefined
    : false
}

function jsonSafe(value: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(value)) as unknown
  } catch {
    return undefined
  }
}

function describeObject(def: SchemaDef, seen: Set<unknown>): JsonSchema {
  const shape = (def.shape ?? {}) as Record<string, unknown>
  const properties: JsonSchema = {}
  const required: string[] = []
  for (const [key, value] of Object.entries(shape)) {
    properties[key] = describe(value, seen)
    if (!isOptionalInput(value)) {
      required.push(key)
    }
  }
  const catchall = defOf(def.catchall)
  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
    ...(catchall && catchall.type !== 'never'
      ? { additionalProperties: describe(def.catchall, seen) }
      : {})
  }
}

function describeDef(def: SchemaDef, seen: Set<unknown>): JsonSchema {
  switch (def.type) {
    case 'string':
    case 'boolean':
    case 'number':
    case 'null':
      return { type: def.type }
    case 'literal': {
      const values = (def.values ?? []) as unknown[]
      return values.length === 1 ? { const: values[0] } : { enum: values }
    }
    case 'enum':
      return { enum: Object.values((def.entries ?? {}) as Record<string, unknown>) }
    case 'object':
      return describeObject(def, seen)
    case 'record':
      return { type: 'object', additionalProperties: describe(def.valueType, seen) }
    case 'array':
      return { type: 'array', items: describe(def.element, seen) }
    case 'tuple':
      return {
        type: 'array',
        prefixItems: ((def.items ?? []) as unknown[]).map((item) => describe(item, seen)),
        ...(def.rest ? { items: describe(def.rest, seen) } : {})
      }
    case 'union':
      return { anyOf: ((def.options ?? []) as unknown[]).map((option) => describe(option, seen)) }
    case 'intersection':
      return { allOf: [describe(def.left, seen), describe(def.right, seen)] }
    case 'nullable':
      return { anyOf: [describe(def.innerType, seen), { type: 'null' }] }
    case 'default':
    case 'prefault': {
      const fallback = jsonSafe(def.defaultValue)
      return {
        ...describe(def.innerType, seen),
        ...(fallback === undefined ? {} : { default: fallback })
      }
    }
    case 'optional':
    case 'nonoptional':
    case 'readonly':
    case 'catch':
      return describe(def.innerType, seen)
    case 'pipe':
      return describe(def.in, seen)
    case 'lazy':
      return typeof def.getter === 'function' ? describe(def.getter(), seen) : {}
    default:
      // Why `{}`: like z.toJSONSchema's `unrepresentable: 'any'`, an unknown shape reads as any value.
      return {}
  }
}

function describe(schema: unknown, seen: Set<unknown>): JsonSchema {
  const def = defOf(schema)
  if (def === null || seen.has(schema)) {
    return {}
  }
  seen.add(schema)
  try {
    return describeDef(def, seen)
  } finally {
    seen.delete(schema)
  }
}

/** The JSON Schema of an RPC method's params as its callers send them. */
export function describeParamsSchema(schema: unknown): JsonSchema {
  return describe(schema, new Set())
}
