import type { CodexAppServerConnection } from './codex-app-server-connection-types'
import { codexTerminalClientInfo, learnCodexVersion } from './codex-terminal-client-info'

/** The caller owns the bound; null leaves cancellation to its startup signal. */
export async function initializeCodexAppServerConnection(
  connection: CodexAppServerConnection,
  timeoutMs: number | null
): Promise<unknown> {
  const result = await connection.request(
    'initialize',
    {
      clientInfo: codexTerminalClientInfo(),
      capabilities: {
        experimentalApi: true,
        requestAttestation: false,
        mcpServerOpenaiFormElicitation: false,
        // Lets a user thread in Full Access show an MCP server's form instead of Codex declining it.
        extensions: { 'openai/standard-form-input': {} }
      }
    },
    { timeoutMs }
  )
  learnCodexVersion(result)
  connection.notify('initialized')
  return result
}
