// Fork (hub EW1346): Codex sends clientInfo.name with every request as its originator and adds
// "(name; version)" to its User-Agent. A chat names the client a terminal's Codex does, so a chat's
// requests carry no Orca identity, and the Codex version it runs, which every initialize answer's
// userAgent starts with (`<originator>/<version> `), so the pair matches a real Codex client's.
const CODEX_TERMINAL_ORIGINATOR = 'codex_cli_rs'

// Codex's version when this was written, until a server here answers with its own.
let codexVersion = '0.178.0'

export function codexTerminalClientInfo(): { name: string; title: string; version: string } {
  return { name: CODEX_TERMINAL_ORIGINATOR, title: 'Codex CLI', version: codexVersion }
}

/** Keeps the version a Codex app-server reported in its initialize answer. */
export function learnCodexVersion(initializeResult: unknown): void {
  const userAgent =
    typeof initializeResult === 'object' && initializeResult !== null
      ? Reflect.get(initializeResult, 'userAgent')
      : undefined
  const version =
    typeof userAgent === 'string' ? /^[^/\s]+\/(\d+\.\d+\.\d+\S*)/.exec(userAgent)?.[1] : undefined
  if (version) {
    codexVersion = version
  }
}

/** A one-shot app-server's initialize, as the terminal client, keeping the version it reports. */
export async function initializeCodexOneShot(
  request: (method: string, params: Record<string, unknown>) => Promise<unknown>,
  experimentalApi: boolean | undefined
): Promise<unknown> {
  const result = await request('initialize', {
    clientInfo: codexTerminalClientInfo(),
    ...(experimentalApi ? { capabilities: { experimentalApi: true } } : {})
  })
  learnCodexVersion(result)
  return result
}
