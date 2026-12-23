import { describe, expect, it } from 'vitest'
import type { AgentStatusEntry } from '../../../../../src/shared/agent-status/contracts/agent-status-types'
import { canShowMobileNativeChat, resolveMobileNativeChat } from './mobile-native-chat-eligibility'

// Fork (hub EW1355): an agy terminal opens as a chat, reading the transcript its hook reports.
const TRANSCRIPT =
  'C:\\Users\\me\\.gemini\\antigravity-cli\\brain\\8996e88c-c9bb-4b00-bb3f-0339a69ed484\\.system_generated\\logs\\transcript_full.jsonl'

const agyTab = {
  type: 'terminal',
  agentStatus: {
    agentType: 'antigravity',
    providerSession: {
      key: 'conversation_id',
      id: '8996e88c-c9bb-4b00-bb3f-0339a69ed484',
      transcriptPath: TRANSCRIPT
    }
  } as unknown as AgentStatusEntry
}

describe('an Antigravity terminal on the phone', () => {
  it('opens as a chat on its conversation where the transcript is readable', () => {
    expect(resolveMobileNativeChat(agyTab, true)).toEqual({
      agent: 'antigravity',
      sessionId: '8996e88c-c9bb-4b00-bb3f-0339a69ed484',
      transcriptPath: TRANSCRIPT,
      agentConfirmed: true,
      sessionLive: true
    })
  })

  it('stays a terminal where the transcript sits on another host', () => {
    expect(canShowMobileNativeChat(agyTab, false)).toBe(false)
  })
})
