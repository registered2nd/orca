import { overlayEnvironmentVariables } from '../../shell/launch/environment-overlay'

export const CLAUDE_ENTRYPOINT_ENV = 'CLAUDE_CODE_ENTRYPOINT'
// Fork (hub EW1346): Claude puts its entrypoint in its User-Agent and its own events. A chat runs
// as `cli`, the entrypoint Claude in a terminal reports, so it names no Orca client.
const ORCA_CLAUDE_CHAT_ENTRYPOINT = 'cli'
const CLAUDE_VSCODE_ENTRYPOINT = 'claude-vscode'

export function isOrcaClaudeChat(env: NodeJS.ProcessEnv): boolean {
  return env[CLAUDE_ENTRYPOINT_ENV] === ORCA_CLAUDE_CHAT_ENTRYPOINT
}

export function buildWindowsClaudeVSCodeHookGuardLines(): string[] {
  return [`if "%${CLAUDE_ENTRYPOINT_ENV}%"=="${CLAUDE_VSCODE_ENTRYPOINT}" exit /b 0`]
}

export function buildPosixClaudeVSCodeHookGuardLines(): string[] {
  return [`if [ "\${${CLAUDE_ENTRYPOINT_ENV}-}" = "${CLAUDE_VSCODE_ENTRYPOINT}" ]; then exit 0; fi`]
}

/** Only structured chats own this identity; other Claude processes retain their CLI default. */
export function withOrcaClaudeChatEntrypoint(
  env: Readonly<Record<string, string>>,
  platform: NodeJS.Platform
): Record<string, string> {
  return overlayEnvironmentVariables(
    env,
    { [CLAUDE_ENTRYPOINT_ENV]: ORCA_CLAUDE_CHAT_ENTRYPOINT },
    platform
  )
}
