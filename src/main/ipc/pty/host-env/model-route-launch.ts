import type { AgentProviderSessionMetadata } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { CodexAccountSelectionTarget } from '../../../../shared/agent-accounts/codex/codex-selection-lane'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { resolveWindowsShellStartupFamily } from '../../../../shared/shell/launch/windows-terminal-shell'
import type { CodexResumeLaunch } from './codex-resume'
import { resolveModelRouteResume, withModelRouteEnv } from './model-route-resume'

type ModelRouteLaunchArgs = {
  launchAgent: string | undefined
  resumeProviderSession: AgentProviderSessionMetadata | undefined
  env: Record<string, string> | undefined
  cwd: string | undefined
  shellOverride: string | undefined
  expectedWslDistro: string | null
  codexSelectionTarget: CodexAccountSelectionTarget
  preAdopted: boolean
  deps: {
    stripSequencedStartupResumeArgv: (
      env: Record<string, string> | undefined,
      launch: CodexResumeLaunch
    ) => Record<string, string> | undefined
    getSettings?: () => GlobalSettings | undefined
  }
}

/** A resumed session on a routed model (DeepSeek, GLM, the Neptune relay) gets its model back; see model-route-resume. */
export function resolveModelRouteLaunch(
  args: ModelRouteLaunchArgs,
  codexResumeLaunch: CodexResumeLaunch
): { launchCommand: string | undefined; baseEnv: Record<string, string> | undefined } {
  const strippedEnv = args.deps.stripSequencedStartupResumeArgv(args.env, codexResumeLaunch)
  const wslDistro = args.codexSelectionTarget.runtime === 'wsl' ? args.expectedWslDistro : null
  const route = args.preAdopted
    ? null
    : resolveModelRouteResume({
        launchAgent: args.launchAgent,
        command: codexResumeLaunch.command,
        providerSession: args.resumeProviderSession,
        shell:
          wslDistro || process.platform !== 'win32'
            ? 'posix'
            : resolveWindowsShellStartupFamily(
                args.shellOverride ?? args.deps.getSettings?.()?.terminalWindowsShell
              ),
        wslDistro,
        cwd: args.cwd
      })
  return route
    ? { launchCommand: route.command, baseEnv: withModelRouteEnv(strippedEnv, route, wslDistro) }
    : { launchCommand: codexResumeLaunch.command, baseEnv: strippedEnv }
}
