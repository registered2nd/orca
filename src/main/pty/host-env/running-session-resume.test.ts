import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  claudeResumedSessionId,
  runningClaudeSessionPid,
  runningConversationOfResume,
  type ProcessStartReader
} from './running-session-resume'

const SESSION = 'a780e195-8972-4a58-be34-9de5ef84ca37'
const OTHER = '2fe58773-c8fd-4be4-9aee-096bb23479c8'
/** 2026-12-18T15:13:58.079Z as Claude Code writes it on Windows: FILETIME ticks. */
const PROC_START = '134420804380790000'
const STARTED_MS = 1_797_606_838_079

let configDir: string

function listProcess(
  pid: number,
  sessionId: string,
  procStart = PROC_START,
  kind = 'interactive'
): void {
  writeFileSync(
    join(configDir, 'sessions', `${pid}.json`),
    JSON.stringify({ pid, sessionId, procStart, kind })
  )
}

const running =
  (processes: Record<number, number | 'alive'>): ProcessStartReader =>
  (pid) =>
    processes[pid] ?? null

beforeEach(() => {
  configDir = mkdtempSync(join(tmpdir(), 'claude-config-'))
  mkdirSync(join(configDir, 'sessions'))
})

afterEach(() => {
  rmSync(configDir, { recursive: true, force: true })
})

describe('the Claude session a launch resumes', () => {
  it.each([
    [`claude --resume ${SESSION}`],
    [`claude -r ${SESSION} --model deepseek-v4-pro`],
    [`claude --resume=${SESSION}`],
    [`C:\\Users\\me\\.local\\bin\\claude.exe --settings 'C:\\r.json' --resume '${SESSION}'`],
    [`Set-Location C:\\Projects; claude --dangerously-skip-permissions --resume "${SESSION}"`]
  ])('from a typed command: %s', (command) => {
    expect(claudeResumedSessionId({ command })).toBe(SESSION)
  })

  it("from a restore's provider session", () => {
    expect(
      claudeResumedSessionId({
        launchAgent: 'claude',
        command: 'claude --resume x',
        resumeProviderSession: { key: 'session_id', id: SESSION }
      })
    ).toBe(SESSION)
  })

  it.each([
    ['a fresh launch', 'claude "Read the brief"'],
    ['a fork, which starts its own session', `claude --resume ${SESSION} --fork-session`],
    ['another program', `codex resume ${SESSION}`],
    ['no command', undefined]
  ])('but none from %s', (_, command) => {
    expect(claudeResumedSessionId({ command })).toBeNull()
  })
})

describe("Claude Code's list of its running processes", () => {
  it('names the process that holds the session', () => {
    listProcess(4242, OTHER)
    listProcess(35984, SESSION)
    expect(
      runningClaudeSessionPid(SESSION, [configDir], { startOf: running({ 35984: STARTED_MS }) })
    ).toBe(35984)
  })

  it('ignores an entry whose process ended', () => {
    listProcess(35984, SESSION)
    expect(runningClaudeSessionPid(SESSION, [configDir], { startOf: running({}) })).toBeNull()
  })

  it('ignores an entry whose pid now names a later process', () => {
    listProcess(35984, SESSION)
    const reused = running({ 35984: STARTED_MS + 60_000 })
    expect(runningClaudeSessionPid(SESSION, [configDir], { startOf: reused })).toBeNull()
  })

  it('counts a live process whose start it cannot compare', () => {
    listProcess(35984, SESSION, 'Thu Dec 18 07:13:58 2026')
    expect(
      runningClaudeSessionPid(SESSION, [configDir], { startOf: running({ 35984: 'alive' }) })
    ).toBe(35984)
  })

  it('leaves a moved session to Claude while only its background process runs', () => {
    const check = { startOf: running({ 35984: STARTED_MS }), backgroundYields: true }
    listProcess(35984, SESSION, PROC_START, 'bg')
    expect(runningClaudeSessionPid(SESSION, [configDir], check)).toBeNull()
    listProcess(35984, SESSION)
    expect(runningClaudeSessionPid(SESSION, [configDir], check)).toBe(35984)
  })

  it('skips unreadable entries and a missing list', () => {
    writeFileSync(join(configDir, 'sessions', '17.json'), '{not json')
    writeFileSync(join(configDir, 'sessions', 'notes.txt'), SESSION)
    expect(
      runningClaudeSessionPid(SESSION, [join(configDir, 'absent'), configDir], {
        startOf: running({ 17: 1 })
      })
    ).toBeNull()
  })
})

describe('a resume of a conversation its own process still writes', () => {
  it('is named with the process that writes it', () => {
    listProcess(35984, SESSION)
    const launch = {
      launchAgent: 'claude',
      command: `claude --resume ${SESSION}`,
      resumeProviderSession: { key: 'session_id' as const, id: SESSION, cwd: 'C:/Projects' },
      env: { CLAUDE_CONFIG_DIR: configDir }
    }
    expect(
      runningConversationOfResume(launch, null, { startOf: running({ 35984: STARTED_MS }) })
    ).toEqual({
      providerSession: launch.resumeProviderSession,
      pid: 35984
    })
  })

  it('is none once that process ended', () => {
    listProcess(35984, SESSION)
    const launch = { command: `claude --resume ${SESSION}`, env: { CLAUDE_CONFIG_DIR: configDir } }
    expect(runningConversationOfResume(launch, null, { startOf: running({}) })).toBeNull()
  })

  it("is not judged for a WSL guest's or a remote host's launch", () => {
    listProcess(35984, SESSION)
    const launch = { command: `claude --resume ${SESSION}`, env: { CLAUDE_CONFIG_DIR: configDir } }
    const alive = { startOf: running({ 35984: STARTED_MS }) }
    expect(runningConversationOfResume(launch, 'Ubuntu', alive)).toBeNull()
    expect(
      runningConversationOfResume({ ...launch, connectionId: 'ssh-1' }, null, alive)
    ).toBeNull()
  })
})
