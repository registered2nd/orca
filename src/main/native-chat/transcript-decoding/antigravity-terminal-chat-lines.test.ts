import { describe, expect, it } from 'vitest'
import { decodeAntigravityTerminalChatLine } from './antigravity-terminal-chat-lines'
import { nativeChatLineDecoderForAgent } from './transcript-line-decoder-for-agent'

const line = (record: Record<string, unknown>) => JSON.stringify(record)

describe('decodeAntigravityTerminalChatLine', () => {
  it('is the chat decoder for an agy terminal', () => {
    expect(nativeChatLineDecoderForAgent('antigravity')).toBe(decodeAntigravityTerminalChatLine)
  })

  it('shows the request inside agy envelope as the person’s message', () => {
    const message = decodeAntigravityTerminalChatLine(
      line({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        status: 'DONE',
        created_at: '2026-12-20T15:16:43Z',
        content:
          '<USER_REQUEST>\ncheck the build\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nThe current local time is: 2026-12-20T07:16:43-08:00.\n</ADDITIONAL_METADATA>'
      }),
      'f:0000000000000000'
    )
    expect(message).toEqual({
      id: 'f:0000000000000000:step:0',
      role: 'user',
      blocks: [{ type: 'text', text: 'check the build' }],
      timestamp: Date.parse('2026-12-20T15:16:43Z'),
      source: 'transcript'
    })
  })

  it('shows a reply with the tools it calls, unquoting the short transcript’s arguments', () => {
    const message = decodeAntigravityTerminalChatLine(
      line({
        step_index: '1',
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: '2026-12-20T15:16:44Z',
        model: 'gemini-4-neon-high',
        content: 'Reading the skill first.',
        thinking: 'internal',
        tool_calls: [
          { name: 'read_file', args: { Path: '"C:\\\\Users\\\\me\\\\SKILL.md"' } },
          { name: 'run_command', args: { CommandLine: 'git status', Blocking: true } }
        ]
      }),
      'f:0000000000000100'
    )
    expect(message).toEqual({
      id: 'f:0000000000000100:step:1',
      role: 'assistant',
      blocks: [
        { type: 'text', text: 'Reading the skill first.' },
        { type: 'tool-call', name: 'read_file', input: { Path: 'C:\\Users\\me\\SKILL.md' } },
        {
          type: 'tool-call',
          name: 'run_command',
          input: { CommandLine: 'git status', Blocking: true }
        }
      ],
      timestamp: Date.parse('2026-12-20T15:16:44Z'),
      source: 'transcript',
      model: 'gemini-4-neon-high'
    })
  })

  it('shows a reply that only calls tools, and drops one with neither words nor tools', () => {
    const toolsOnly = decodeAntigravityTerminalChatLine(
      line({
        step_index: 2,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        tool_calls: [{ name: 'read_file', args: { Path: 'a.md' } }]
      }),
      'f:2'
    )
    expect(toolsOnly?.blocks).toEqual([
      { type: 'tool-call', name: 'read_file', input: { Path: 'a.md' } }
    ])
    expect(
      decodeAntigravityTerminalChatLine(
        line({ step_index: 3, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '  ' }),
        'f:3'
      )
    ).toBeNull()
  })

  it('shows a tool’s result without agy’s run-time header, marking a failed step', () => {
    const done = decodeAntigravityTerminalChatLine(
      line({
        step_index: 4,
        source: 'MODEL',
        type: 'GENERIC',
        status: 'DONE',
        content:
          'Created At: 2026-12-20T07:16:49-08:00\nCompleted At: 2026-12-20T07:16:50-08:00\nShowing lines 1-56 of 56'
      }),
      'f:4'
    )
    expect(done).toMatchObject({
      role: 'tool',
      blocks: [{ type: 'tool-result', output: 'Showing lines 1-56 of 56' }]
    })
    expect(done?.blocks[0]).not.toHaveProperty('isError')
    const failed = decodeAntigravityTerminalChatLine(
      line({
        step_index: 5,
        source: 'MODEL',
        type: 'GENERIC',
        status: 'ERROR',
        error: 'Ref not found',
        content: 'Created At: 2026-12-20T07:22:07-08:00\n'
      }),
      'f:5'
    )
    expect(failed?.blocks).toEqual([
      { type: 'tool-result', output: 'Ref not found', isError: true }
    ])
  })

  it('leaves system notices, API retries and unreadable lines in the terminal', () => {
    for (const record of [
      { step_index: 6, source: 'SYSTEM', type: 'SYSTEM_MESSAGE', content: '<SYSTEM_MESSAGE>x' },
      { step_index: 7, source: 'SYSTEM', type: 'ERROR_MESSAGE', error: 'API error (attempt 1)' },
      { source: 'MODEL', type: 'PLANNER_RESPONSE', content: 'no step' }
    ]) {
      expect(decodeAntigravityTerminalChatLine(line(record), 'f:6')).toBeNull()
    }
    expect(decodeAntigravityTerminalChatLine('{not json', 'f:7')).toBeNull()
  })
})
