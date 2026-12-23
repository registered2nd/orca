import type {
  NativeChatBlock,
  NativeChatMessage
} from '../../../shared/native-chat/native-chat-types'
import { extractString } from '../../../shared/text/trimmed-string'
import { parseJsonObject } from '../../ai-vault/parsing/session-json-object'
import { asRecord } from '../../ai-vault/parsing/session-record-fields'
import { timestampMs } from '../../ai-vault/parsing/session-record-time'
import { decodeAntigravityTranscriptRecord } from './transcript-line-decoders-antigravity'

// Fork (hub EW1355): an agy terminal's transcript as chat rows, so its tab can show as a chat.

// agy opens each tool result with its run times, which the chat row's own time already gives.
const STEP_TIMES = /^(?:(?:Created|Completed) At: [^\n]*\n)+/

/** One agy transcript step as a chat row: the person's request, the model's reply with the tools
 *  it calls, or a tool's result. System notices and API retries stay in the terminal. */
export function decodeAntigravityTerminalChatLine(
  line: string,
  fallbackId: string
): NativeChatMessage | null {
  const record = parseJsonObject(line)
  // Some agy builds write the step index as a string.
  const step =
    typeof record?.step_index === 'number' ? String(record.step_index) : record?.step_index
  if (!record || typeof step !== 'string' || !/^\d+$/.test(step)) {
    return null
  }
  // Steps share a second's timestamp, so the line's position keeps them in order.
  const id = `${fallbackId}:step:${step}`
  const source = extractString(record.source)
  const type = extractString(record.type)
  const parsedTime = timestampMs(record.created_at)
  const timestamp = Number.isFinite(parsedTime) ? parsedTime : null
  const content = typeof record.content === 'string' ? record.content : ''
  if (source === 'MODEL' && type === 'PLANNER_RESPONSE') {
    const blocks: NativeChatBlock[] = [
      ...(content.trim() ? [{ type: 'text' as const, text: content }] : []),
      ...antigravityToolCallBlocks(record.tool_calls)
    ]
    const model = extractString(record.model)
    return blocks.length > 0
      ? {
          id,
          role: 'assistant',
          blocks,
          timestamp,
          source: 'transcript',
          ...(model ? { model } : {})
        }
      : null
  }
  if (source === 'MODEL' && type === 'GENERIC') {
    const failed = extractString(record.status) === 'ERROR'
    const output = content.replace(STEP_TIMES, '') || extractString(record.error) || ''
    return {
      id,
      role: 'tool',
      blocks: [{ type: 'tool-result', output, ...(failed ? { isError: true } : {}) }],
      timestamp,
      source: 'transcript'
    }
  }
  const words = decodeAntigravityTranscriptRecord(record)
  return words?.message.role === 'user' ? { ...words.message, id } : null
}

function antigravityToolCallBlocks(value: unknown): NativeChatBlock[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.flatMap((item): NativeChatBlock[] => {
    const call = asRecord(item)
    if (!call) {
      return []
    }
    const args = asRecord(call.args)
    const input = args
      ? Object.fromEntries(Object.entries(args).map(([key, arg]) => [key, unquotedArg(arg)]))
      : call.args
    return [{ type: 'tool-call', name: extractString(call.name) ?? 'tool', input }]
  })
}

// agy's short transcript keeps each string argument JSON-quoted; its full transcript does not.
function unquotedArg(value: unknown): unknown {
  if (
    typeof value !== 'string' ||
    value.length < 2 ||
    !value.startsWith('"') ||
    !value.endsWith('"')
  ) {
    return value
  }
  try {
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'string' ? parsed : value
  } catch {
    return value
  }
}
