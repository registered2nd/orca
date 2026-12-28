// A resume must never start a second process on a conversation whose own process still runs: both
// would write into one transcript. Claude Code lists each of its running processes in
// <config dir>/sessions/<pid>.json, naming the session it holds and when the process started.

import { readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentProviderSessionMetadata } from '../../../shared/agent-session/lifecycle/agent-session-resume'
import { readWindowsProcessCreationTimeAnyOwner } from '../../windows/windows-process-table'
import {
  suppressSavedResumeLaunch,
  type ResumeSpawnArgs,
  type ResumeSpawnRefusal
} from './saved-resume-admission'

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
/** `claude … --resume <id>`, `-r <id>` or `--resume=<id>`, as typed or as a restore builds it. */
const CLAUDE_RESUME = new RegExp(
  `(?:^|[\\s;&|(])["']?(?:[^\\s"';&|]*[\\\\/])?claude(?:\\.exe|\\.cmd|\\.ps1)?["']?\\s[^\\r\\n]*?(?:--resume|-r)(?:=|\\s+)["']?(${UUID})`,
  'i'
)
/** Milliseconds from 1601-01-01 (Windows FILETIME) to 1970-01-01. */
const FILETIME_UNIX_OFFSET_MS = 11_644_473_600_000n

type ResumeLaunch = {
  launchAgent?: string
  command?: string
  resumeProviderSession?: AgentProviderSessionMetadata
  env?: Record<string, string>
}

export type RunningSessionCheck = {
  startOf?: ProcessStartReader
  /** Leave out a background process: Claude takes its session over when it resumes it. */
  backgroundYields?: boolean
}

/** When a running process started (Unix ms), 'alive' when it runs but its start is unknown, null
 *  when no such process runs. */
export type ProcessStartReader = (pid: number) => number | 'alive' | null

function readProcessStart(pid: number): number | 'alive' | null {
  if (process.platform === 'win32') {
    return readWindowsProcessCreationTimeAnyOwner(pid)
  }
  try {
    process.kill(pid, 0)
    return 'alive'
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM' ? 'alive' : null
  }
}

/** Claude Code's `procStart` on Windows: the process's creation FILETIME, in 100 ns ticks. */
function fileTimeMs(procStart: unknown): number | null {
  if (typeof procStart !== 'string' || !/^\d{15,20}$/.test(procStart)) {
    return null
  }
  return Number(BigInt(procStart) / 10_000n - FILETIME_UNIX_OFFSET_MS)
}

/** The Claude session a launch resumes; null for any other launch, and for a fork, which starts a
 *  session of its own. */
export function claudeResumedSessionId(launch: ResumeLaunch): string | null {
  const command = launch.command ?? ''
  if (/--fork-session\b/.test(command)) {
    return null
  }
  if (launch.launchAgent === 'claude' && launch.resumeProviderSession?.id) {
    return launch.resumeProviderSession.id
  }
  return CLAUDE_RESUME.exec(command)?.[1] ?? null
}

/** The config dirs whose process lists may name the session: the launch's, Orca's, the default. */
export function claudeConfigDirs(env: Record<string, string> | undefined): string[] {
  return [
    ...new Set(
      [env?.CLAUDE_CONFIG_DIR, process.env.CLAUDE_CONFIG_DIR, join(homedir(), '.claude')].filter(
        (dir): dir is string => Boolean(dir?.trim())
      )
    )
  ]
}

/** The pid of a running Claude process that holds `sessionId`, else null. An entry whose pid now
 *  names a later process (pid reuse) is stale. */
export function runningClaudeSessionPid(
  sessionId: string,
  configDirs: readonly string[],
  { startOf = readProcessStart, backgroundYields = false }: RunningSessionCheck = {}
): number | null {
  for (const configDir of configDirs) {
    const dir = join(configDir, 'sessions')
    let names: string[]
    try {
      names = readdirSync(dir)
    } catch {
      continue
    }
    for (const name of names) {
      if (!/^\d+\.json$/.test(name)) {
        continue
      }
      let entry: { pid?: unknown; sessionId?: unknown; procStart?: unknown; kind?: unknown }
      try {
        entry = JSON.parse(readFileSync(join(dir, name), 'utf8'))
      } catch {
        continue
      }
      const pid = entry.pid
      if (entry.sessionId !== sessionId || typeof pid !== 'number' || !Number.isSafeInteger(pid)) {
        continue
      }
      if (backgroundYields && typeof entry.kind === 'string' && entry.kind !== 'interactive') {
        continue
      }
      const started = startOf(pid)
      const recorded = fileTimeMs(entry.procStart)
      if (
        started !== null &&
        (started === 'alive' || recorded === null || Math.abs(started - recorded) <= 2)
      ) {
        return pid
      }
    }
  }
  return null
}

/** The conversation a local launch would resume while its own process still runs, else null. */
export function runningConversationOfResume(
  launch: ResumeLaunch & { connectionId?: string | null },
  wslDistro: string | null,
  check?: RunningSessionCheck
): { providerSession: AgentProviderSessionMetadata; pid: number } | null {
  // A remote host's or a WSL guest's processes are not listed here.
  if (launch.connectionId || wslDistro !== null) {
    return null
  }
  const sessionId = claudeResumedSessionId(launch)
  if (!sessionId) {
    return null
  }
  const pid = runningClaudeSessionPid(sessionId, claudeConfigDirs(launch.env), check)
  if (pid === null) {
    return null
  }
  const providerSession =
    launch.launchAgent === 'claude' && launch.resumeProviderSession?.id === sessionId
      ? launch.resumeProviderSession
      : { key: 'session_id' as const, id: sessionId }
  return { providerSession, pid }
}

/** Refuses a fresh launch, saved or typed, that would resume a conversation its own process still
 *  writes, as a chat-written one is refused: the pane starts as its plain shell. */
export function refuseRunningConversationResume(
  args: ResumeSpawnArgs,
  wslDistro: string | null,
  options: ResumeSpawnArgs & { startupCommandDelivery?: unknown; startupIngress?: unknown },
  check?: RunningSessionCheck
): ResumeSpawnRefusal | null {
  const running = runningConversationOfResume(args, wslDistro, check)
  if (!running) {
    return null
  }
  console.warn(`[pty] not resuming ${running.providerSession.id}: its process ${running.pid} runs`)
  suppressSavedResumeLaunch(args, options, args.launchConfig?.agentEnv ?? {})
  return {
    verdict: 'chat-writing',
    refused: { agent: 'claude', providerSession: running.providerSession }
  }
}
