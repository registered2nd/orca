// Fork (hub EW1346): a chat exposes no more than the agent's CLI in a terminal. It names no Orca
// client to a provider, and Orca makes no model call or model listing of its own that the CLI would
// not make. privacy-goal-check.mjs runs these guards beside its own; the marker it adds for Orca's
// client names trips on a new site that names Orca to a provider.

/** Orca naming itself as a client: an Orca clientInfo (inline or as a `…_CLIENT_INFO` constant),
 *  Codex originator or Claude entrypoint. */
export const ORCA_CLIENT_IDENTITY_MARKER =
  /['"`](?:orca_desktop|orca-chat-naming|orca-prompt-suggestion)['"`]|ORCA_ACP_CLIENT_INFO|(?:clientInfo:|CLIENT_INFO\s*=)\s*\{\s*name:\s*['"`]orca/gi

/** Problems with the chat guards in the tree `read(path)` reads; `functionBody` as the checker's. */
export function checkChatGuards(read, functionBody) {
  const problems = []
  const codex = read('src/main/codex/app-server/codex-terminal-client-info.ts')
  if (!/^const CODEX_TERMINAL_ORIGINATOR = 'codex_cli_rs'$/m.test(codex)) {
    problems.push('Codex chats no longer name the client a terminal Codex does (codex_cli_rs)')
  }
  for (const [file, initialize] of [
    [
      'src/main/codex/app-server/codex-terminal-client-info.ts',
      /clientInfo: codexTerminalClientInfo\(\)/
    ],
    [
      'src/main/codex/app-server/codex-app-server-handshake.ts',
      /clientInfo: codexTerminalClientInfo\(\)/
    ],
    ['src/main/codex/app-server/codex-app-server-session.ts', /await initializeCodexOneShot\(/],
    [
      'src/main/text-generation/models/codex-model-list-discovery.ts',
      /clientInfo: codexTerminalClientInfo\(\)/
    ]
  ]) {
    if (!initialize.test(read(file))) {
      problems.push(`${file}: Codex initialize no longer names the terminal Codex client`)
    }
  }
  if (
    !/^const ORCA_CLAUDE_CHAT_ENTRYPOINT = 'cli'$/m.test(
      read('src/shared/agent-launch/startup/claude-chat-entrypoint.ts')
    )
  ) {
    problems.push("Claude chats no longer run as the terminal's entrypoint (cli)")
  }
  const acpFile = read('src/main/acp/launch/acp-client-info.ts')
  const acp = functionBody(acpFile, 'export function acpClientInfo(')
  if (!acp || !/^\{\s*return spec\.clientInfo\s*\}$/.test(acp)) {
    problems.push('acpClientInfo no longer leaves clientInfo out when the spec names none')
  }
  if (
    !/export function acpConnectionProtocolOptions\(\s*spec: Pick<AcpLaunchSpec, 'clientInfo' \| 'dialect'>\s*\)[^]*?return \{\s*clientInfo: acpClientInfo\(spec\),/.test(
      acpFile
    )
  ) {
    problems.push('acpConnectionProtocolOptions no longer takes clientInfo from the spec alone')
  }
  const initialize = functionBody(
    read('src/main/acp/protocol/acp-session-runtime-options.ts'),
    'export function acpInitializeRequest('
  )
  if (!initialize || !/clientInfo: options\.clientInfo\s*\}\s*\}$/.test(initialize)) {
    problems.push('ACP initialization must use only the client identity supplied by the agent spec')
  }
  if (
    !/export const ORCA_LISTS_NO_MODELS_UNASKED: boolean = true/.test(
      read('src/main/native-chat/agent-model-catalog/agent-model-catalog-unasked-listing-off.ts')
    )
  ) {
    problems.push('ORCA_LISTS_NO_MODELS_UNASKED is not true')
  }
  const prewarm = functionBody(
    read('src/main/native-chat/agent-model-catalog/agent-model-catalog-prewarm.ts'),
    'export async function prewarmAgentModelCatalog('
  )
  if (!prewarm || !/^\{\s*if \(ORCA_LISTS_NO_MODELS_UNASKED\) \{\s*return\s*\}/.test(prewarm)) {
    problems.push('prewarmAgentModelCatalog no longer stops before listing any model at startup')
  }
  const suggestions = functionBody(
    read('src/shared/native-chat/settings/native-chat-appearance-settings.ts'),
    'export function nativeChatShowsPromptSuggestions('
  )
  if (!suggestions || !/nativeChatPromptSuggestions === true/.test(suggestions)) {
    problems.push('suggested next prompts are no longer off unless turned on')
  }
  return problems
}
