import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { refuseRunningConversationResume, type ProcessStartReader } from './running-session-resume'
import type { ResumeSpawnArgs } from './saved-resume-admission'

const SESSION = 'a780e195-8972-4a58-be34-9de5ef84ca37'
const STARTED_MS = 1_797_606_838_079
const PROC_START = String((BigInt(STARTED_MS) + 11_644_473_600_000n) * 10_000n)
const RUNNING_PID = 35984
const providerSession = { key: 'session_id', id: SESSION } as const
const startOf: ProcessStartReader = (pid) => (pid === RUNNING_PID ? STARTED_MS : null)
let configDir: string

beforeEach(() => {
  configDir = mkdtempSync(join(tmpdir(), 'claude-config-'))
  mkdirSync(join(configDir, 'sessions'))
})

afterEach(() => {
  rmSync(configDir, { recursive: true, force: true })
})

function conversationRunsIn(pid: number): void {
  writeFileSync(
    join(configDir, 'sessions', `${pid}.json`),
    JSON.stringify({ pid, sessionId: SESSION, procStart: PROC_START })
  )
}

/** A restore built from a pane's saved record, as the window's workspace sweep launches one. */
function savedRestore(): { args: ResumeSpawnArgs; options: ResumeSpawnArgs } {
  const launch = (): ResumeSpawnArgs => ({
    launchAgent: 'claude',
    resumeOrigin: 'saved',
    resumeProviderSession: providerSession,
    command: `claude --resume ${SESSION}`,
    launchToken: 'token',
    env: { CLAUDE_CONFIG_DIR: configDir, ORCA_AGENT_LAUNCH_TOKEN: 'token' }
  })
  return { args: launch(), options: launch() }
}

describe('a resume of a conversation its own process still writes', () => {
  it('starts only the plain shell when Orca restores it from a saved record', () => {
    conversationRunsIn(RUNNING_PID)
    const { args, options } = savedRestore()
    expect(refuseRunningConversationResume(args, null, options, { startOf })).toEqual({
      verdict: 'chat-writing',
      refused: { agent: 'claude', providerSession }
    })
    for (const launch of [args, options]) {
      expect(launch.command).toBeUndefined()
      expect(launch.launchAgent).toBeUndefined()
      expect(launch.resumeProviderSession).toBeUndefined()
      expect(launch.env).not.toHaveProperty('ORCA_AGENT_LAUNCH_TOKEN')
    }
  })

  it('starts only the plain shell when typed', () => {
    conversationRunsIn(RUNNING_PID)
    const typed = (): ResumeSpawnArgs => ({
      command: `claude --resume ${SESSION}`,
      env: { CLAUDE_CONFIG_DIR: configDir }
    })
    const args = typed()
    expect(refuseRunningConversationResume(args, null, typed(), { startOf })).toMatchObject({
      verdict: 'chat-writing'
    })
    expect(args.command).toBeUndefined()
  })

  it('resumes once that process ended', () => {
    conversationRunsIn(RUNNING_PID + 1)
    const { args, options } = savedRestore()
    expect(refuseRunningConversationResume(args, null, options, { startOf })).toBeNull()
    expect(args.command).toBe(`claude --resume ${SESSION}`)
  })
})
