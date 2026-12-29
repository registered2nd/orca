// Fork (hub EW1346): a Codex chat names the client a terminal's Codex does.
import { describe, expect, it } from 'vitest'
import { codexTerminalClientInfo, learnCodexVersion } from './codex-terminal-client-info'

describe('Codex chat client identity', () => {
  it('names the terminal Codex client, never Orca', () => {
    expect(codexTerminalClientInfo()).toMatchObject({ name: 'codex_cli_rs', title: 'Codex CLI' })
    expect(JSON.stringify(codexTerminalClientInfo())).not.toMatch(/orca/i)
  })

  it('takes the version from an initialize answer and ignores anything else', () => {
    learnCodexVersion({
      userAgent:
        'codex_cli_rs/0.181.2 (Windows 10.0.26200; x86_64) WindowsTerminal (codex_cli_rs; 0.178.0)'
    })
    expect(codexTerminalClientInfo().version).toBe('0.181.2')
    learnCodexVersion(null)
    learnCodexVersion({ userAgent: 'garbage' })
    learnCodexVersion({ userAgent: 42 })
    expect(codexTerminalClientInfo().version).toBe('0.181.2')
  })
})
