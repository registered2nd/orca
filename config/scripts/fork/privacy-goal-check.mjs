#!/usr/bin/env node
// Fork (hub EW1276): the patched Orca sends no Claude or Codex account token outside the route
// Switchy gives that account, and no telemetry. Upstream keeps adding code of both kinds, so every
// release build runs this check on the patched tree and stops when the goal no longer holds.
//
//   node config/scripts/fork/privacy-goal-check.mjs          check (exit 1 on any finding)
//   node config/scripts/fork/privacy-goal-check.mjs --write  record the current sites as reviewed
//   node config/scripts/fork/privacy-goal-check.mjs --built [out]  check a finished build
//
// Part 1, the guards: Claude OAuth calls leave only through the proxy Claude uses with the login;
// Orca's own Codex account reads stay off; the build carries no telemetry identity or key, and --built
// confirms its telemetry transport was compiled out.
// Every usage meter stays off (hub EW1346): the usage policy enables no provider, Claude's meter
// sends no OAuth usage read, and each provider's usage read returns before it reaches the provider.
// Part 2, the tripwire: every source file that names an account endpoint, an account RPC, a
// borrowed client identity or an analytics service is listed with its counts in
// privacy-goal-sites.json. A file or count that differs is new upstream code to review: make it
// send nothing outside those guards (extend the fix), then record it with --write.
// Provider usage endpoints and usage commands are listed too: each stays behind
// ORCA_READS_NO_PROVIDER_USAGE (src/main/rate-limits/usage-meters-off.ts).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { ORCA_CLIENT_IDENTITY_MARKER, checkChatGuards } from './privacy-goal-chat-guards.mjs'

const ROOT = join(import.meta.dirname, '..', '..', '..')
const SITES_FILE = join(ROOT, 'config', 'scripts', 'fork', 'privacy-goal-sites.json')
const SCAN_DIRS = ['src', 'mobile', 'native']
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/
const SKIP =
  /(\.test\.|\.spec\.|\.fixture\.|test-fixture|test-harness|[\\/]__fixtures__[\\/]|[\\/]__mocks__[\\/]|[\\/]node_modules[\\/]|[\\/]out[\\/])/

const MARKERS = {
  'provider-usage-endpoint':
    /copilot_internal|\/api\/usage|get-current-period-usage|grok\.com\/v1|cloudcode-pa|user\/balance|billing\/budget|\/usages`|coding_plan\/remains|token_plan\/remains|monitor\/usage|getCustomerInfo|zen\/go\/v1\/usage|console\/api\/(?:go|billing)\/status/g,
  'provider-usage-command':
    /['"`]usage['"`],\s*['"`]--(?:output-format|json)['"`]|['"`]-p['"`],\s*['"`]\/usage['"`]/g,
  'anthropic-account-api': /api\.anthropic\.com\/api\//g,
  'anthropic-oauth-header': /oauth-20\d\d-\d\d-\d\d/g,
  'oauth-token-endpoint':
    /(?:anthropic\.com|claude\.com|claude\.ai|auth\.openai\.com)\/(?:v1\/)?oauth\/token/g,
  'chatgpt-backend': /chatgpt\.com\/backend-api/g,
  'codex-account-rpc': /['"`]account\/[A-Za-z/]+['"`]/g,
  'borrowed-client-identity':
    /claude-cli\/|claude-code\/\d|['"`]codex-cli['"`]|Codex Desktop|codex_cli_rs/g,
  'orca-client-identity': ORCA_CLIENT_IDENTITY_MARKER,
  analytics:
    /posthog|@sentry\/|sentry[._-]dsn|segment\.(?:io|com)|amplitude\.com|mixpanel|bugsnag|honeycomb\.io|browser-intake|http-intake|sendBeacon|google-analytics|googletagmanager|plausible\.io/gi
}
const ANALYTICS_PACKAGE =
  /posthog|sentry|segment|amplitude|mixpanel|datadog|bugsnag|honeycomb|analytics|telemetry/i

function walk(dir, out) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'out') {
        walk(path, out)
      }
    } else if (SOURCE.test(entry.name) && !SKIP.test(path)) {
      out.push(path)
    }
  }
}

function scanSites() {
  const files = []
  for (const dir of SCAN_DIRS) {
    walk(join(ROOT, dir), files)
  }
  const sites = {}
  for (const file of files.sort()) {
    const text = readFileSync(file, 'utf8')
    const counts = {}
    for (const [name, pattern] of Object.entries(MARKERS)) {
      const n = text.match(pattern)?.length ?? 0
      if (n > 0) {
        counts[name] = n
      }
    }
    if (Object.keys(counts).length > 0) {
      sites[relative(ROOT, file).split(sep).join('/')] = counts
    }
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const packages = Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies })
    .filter((name) => ANALYTICS_PACKAGE.test(name))
    .sort()
  return { sites, packages }
}

function read(path) {
  return readFileSync(join(ROOT, path), 'utf8')
}

function functionBody(text, header) {
  const start = text.indexOf(header)
  if (start === -1) {
    return null
  }
  const open = text.indexOf('{', text.indexOf(')', start))
  let depth = 0
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '{') {
      depth += 1
    }
    if (text[i] === '}' && --depth === 0) {
      return text.slice(open, i + 1)
    }
  }
  return null
}

// Fork (hub EW1346): where Orca's own usage reads stop, and the statement each must open with.
const PROVIDERS = 'src/main/rate-limits/providers'
const USAGE_READS_OFF = 'if (ORCA_READS_NO_PROVIDER_USAGE)'
const USAGE_METER_GUARDS = [
  [
    'src/main/rate-limits/service/provider-usage-gate.ts',
    'private resolvePolicy(',
    USAGE_READS_OFF
  ],
  [
    'src/main/rate-limits/service/claude-usage-account.ts',
    'isOAuthEnabled(): boolean',
    'return !ORCA_READS_NO_PROVIDER_USAGE &&'
  ],
  ...[
    ['antigravity/antigravity-usage-fetcher.ts', 'fetchAntigravityRateLimits'],
    ['antigravity/antigravity-inactive-account-usage.ts', 'fetchInactiveAntigravityAccountUsage'],
    ['claude/claude-managed-account-usage.ts', 'fetchInactiveClaudeAccountUsage'],
    ['copilot/copilot-fetcher.ts', 'resolveCopilotUsage'],
    ['copilot/copilot-wsl-usage.ts', 'readCopilotUsageForTarget'],
    ['cursor/cursor-fetcher.ts', 'fetchCursorRateLimits'],
    ['deepseek/deepseek-fetcher.ts', 'fetchDeepSeekUsage'],
    ['gemini/gemini-usage-fetcher.ts', 'fetchGeminiRateLimits'],
    ['grok/grok-fetcher.ts', 'fetchGrokRateLimits'],
    ['grok/grok-wsl-usage.ts', 'readGrokUsageForTarget'],
    ['kimi/kimi-fetcher.ts', 'fetchKimiRateLimits'],
    ['minimax/minimax-fetcher.ts', 'fetchMiniMaxRateLimits'],
    ['mistral-vibe/mistral-vibe-usage-fetcher.ts', 'fetchMistralVibeRateLimits'],
    ['muse/muse-usage-fetcher.ts', 'fetchMuseRateLimits'],
    ['opencode-go/opencode-go-usage-source-selection.ts', 'fetchOpenCodeGoUsage'],
    ['zcode/zcode-usage-fetcher.ts', 'fetchZcodeRateLimits']
  ].map(([file, name]) => [
    `${PROVIDERS}/${file}`,
    `export async function ${name}(`,
    USAGE_READS_OFF
  ])
]

// The first statement past a function's signature and any comment lines.
function firstStatement(text, header) {
  const start = text.indexOf(header)
  if (start === -1) {
    return null
  }
  const lines = text.slice(start).split(/\r?\n/)
  const open = lines.findIndex((line) => /\)(?:: .*)? \{$/.test(line))
  if (open === -1) {
    return null
  }
  return (
    lines
      .slice(open + 1)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('//')) ?? null
  )
}

function checkGuards() {
  const problems = []
  if (
    !/^export const ORCA_READS_NO_PROVIDER_USAGE: boolean = true$/m.test(
      read('src/main/rate-limits/usage-meters-off.ts')
    )
  ) {
    problems.push('ORCA_READS_NO_PROVIDER_USAGE is not true')
  }
  for (const [file, header, guard] of USAGE_METER_GUARDS) {
    if (!firstStatement(read(file), header)?.startsWith(guard)) {
      problems.push(`${file}: ${header.trim()} no longer stops before any usage read`)
    }
  }
  const claude = read('src/main/rate-limits/providers/claude/claude-oauth-usage-request.ts')
  const endpoint = functionBody(claude, 'async function requestClaudeOAuthUsage(')
  if (!endpoint) {
    problems.push(
      "requestClaudeOAuthUsage is gone: find what now sends Claude OAuth calls and route it through Claude's proxy only"
    )
  } else {
    if (/\.fetch\(/.test(endpoint)) {
      problems.push(
        'requestClaudeOAuthUsage calls fetch: a Claude token could leave without the proxy Claude uses'
      )
    }
    if (!/fetchThroughProxy\(/.test(endpoint) || !/ClaudeOAuthNoProxyRouteError/.test(endpoint)) {
      problems.push('requestClaudeOAuthUsage no longer refuses a login with no proxy route')
    }
  }
  if (
    !/export const ORCA_SENDS_NO_CODEX_ACCOUNT_READS: boolean = true/.test(
      read('src/main/rate-limits/providers/codex/codex-account-reads-off.ts')
    )
  ) {
    problems.push('ORCA_SENDS_NO_CODEX_ACCOUNT_READS is not true')
  }
  const guarded = [
    [
      'src/main/rate-limits/providers/codex/codex-fetcher.ts',
      'async function readCodexRateLimits(',
      'if (codexAccountReadsOff()'
    ],
    [
      'src/main/rate-limits/providers/codex/codex-fetcher.ts',
      'export async function consumeCodexRateLimitResetCredit(',
      'throwIfCodexAccountReadsOff()'
    ],
    [
      'src/main/rate-limits/providers/codex/codex-reset-credit-client.ts',
      'export async function consumeCodexRateLimitResetCreditFromBackend(',
      'if (ORCA_SENDS_NO_CODEX_ACCOUNT_READS)'
    ],
    [
      'src/main/codex/structured/session-lifecycle/codex-session-account-usage.ts',
      'export function readCodexSessionAccountUsage(',
      'if (ORCA_SENDS_NO_CODEX_ACCOUNT_READS)'
    ]
  ]
  for (const [file, header, guard] of guarded) {
    const body = functionBody(read(file), header)
    const first =
      body
        ?.replace(/\/\/[^\n]*\n/g, '')
        .match(/\{\s*(?:return async \([^)]*\) => \{\s*)?([^\n]*)/)?.[1] ?? ''
    if (!first.startsWith(guard)) {
      problems.push(
        `${file}: ${header.replace(/\($/, '')} no longer stops before any Codex account read`
      )
    }
  }
  const vite = read('electron.vite.config.ts')
  for (const name of ['ORCA_BUILD_IDENTITY', 'ORCA_POSTHOG_WRITE_KEY']) {
    if (
      !new RegExp(`^const ${name}_LITERAL = 'null'$`, 'm').test(vite) ||
      !new RegExp(`\\b${name}: ${name}_LITERAL\\b`).test(vite)
    ) {
      problems.push(`electron.vite.config.ts: ${name} is no longer forced to null in the build`)
    }
  }
  const capabilities = read('src/main/backend-desktop/backend-desktop-capabilities.ts')
  if (
    !/if \(method === DESKTOP_TELEMETRY_HTTP_FETCH_METHOD\) \{\s*throw /.test(capabilities) ||
    capabilities.includes('relayTelemetryHttpFetch')
  ) {
    problems.push('The desktop must refuse telemetry posts from the backend')
  }
  const client = read('src/main/telemetry/client.ts')
  for (const marker of TRANSPORT_MARKERS) {
    if (!client.includes(marker)) {
      problems.push(
        `src/main/telemetry/client.ts no longer says "${marker}": update TRANSPORT_MARKERS so --built can still see the transport`
      )
    }
  }
  return problems
}

// Strings only telemetry's transport start-up carries; absent from a build whose identity and key are null.
const TRANSPORT_MARKERS = [
  '[telemetry] installId missing after migration',
  '[telemetry] common props failed schema validation'
]

function checkBuilt(dir) {
  const files = []
  const stack = [dir]
  while (stack.length > 0) {
    const current = stack.pop()
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) {
        stack.push(path)
      } else if (/\.(js|cjs|mjs)$/.test(entry.name)) {
        files.push(path)
      }
    }
  }
  const problems = []
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const marker of TRANSPORT_MARKERS) {
      if (text.includes(marker)) {
        problems.push(`${relative(dir, file)}: telemetry transport is compiled in ("${marker}")`)
      }
    }
    if (/phc_[A-Za-z0-9]{20,}/.test(text)) {
      problems.push(`${relative(dir, file)}: carries a PostHog project key`)
    }
  }
  if (files.length === 0) {
    problems.push(`${dir}: no built scripts found`)
  }
  return problems
}

function diffSites(recorded, current) {
  const lines = []
  const files = new Set([...Object.keys(recorded.sites), ...Object.keys(current.sites)])
  for (const file of [...files].sort()) {
    const was = JSON.stringify(recorded.sites[file] ?? null)
    const now = JSON.stringify(current.sites[file] ?? null)
    if (was !== now) {
      lines.push(`  ${file}: reviewed ${was}, now ${now}`)
    }
  }
  if (JSON.stringify(recorded.packages) !== JSON.stringify(current.packages)) {
    lines.push(
      `  package.json analytics-like packages: reviewed ${JSON.stringify(recorded.packages)}, now ${JSON.stringify(current.packages)}`
    )
  }
  return lines
}

const builtIndex = process.argv.indexOf('--built')
if (builtIndex !== -1) {
  const problems = checkBuilt(process.argv[builtIndex + 1] ?? join(ROOT, 'out'))
  if (problems.length === 0) {
    console.log('privacy goal: the build carries no telemetry transport')
    process.exit(0)
  }
  console.error('privacy goal: NOT verified for this build')
  for (const problem of problems) {
    console.error(`- ${problem}`)
  }
  process.exit(1)
}

const current = scanSites()
if (process.argv.includes('--write')) {
  writeFileSync(SITES_FILE, `${JSON.stringify(current, null, 2)}\n`)
  console.log(`privacy goal: recorded ${Object.keys(current.sites).length} reviewed files`)
  process.exit(0)
}
const problems = [...checkGuards(), ...checkChatGuards(read, functionBody)]
let recorded = { sites: {}, packages: [] }
try {
  recorded = JSON.parse(readFileSync(SITES_FILE, 'utf8'))
} catch {
  problems.push(`${relative(ROOT, SITES_FILE)} is missing or unreadable`)
}
const changed = diffSites(recorded, current)
if (problems.length === 0 && changed.length === 0) {
  console.log('privacy goal: holds')
  process.exit(0)
}
console.error('privacy goal: NOT verified for this tree')
for (const problem of problems) {
  console.error(`- ${problem}`)
}
if (changed.length > 0) {
  console.error('- account-call or telemetry sites changed since the last review:')
  for (const line of changed) {
    console.error(line)
  }
  console.error(
    "  Review each change: a Claude login's token may leave only through requestClaudeOAuthUsage, Orca sends no Codex account read, and nothing sends telemetry. Extend the fix where it does, then run with --write."
  )
}
process.exit(1)
