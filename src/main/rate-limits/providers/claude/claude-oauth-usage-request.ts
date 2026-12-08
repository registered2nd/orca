import type {
  ProviderRateLimits,
  RateLimitWindow
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { getMainHttpClient } from '../../../network/http-client'
import { abortSignalWithTimeout } from '../../../lib/abort-signal-with-timeout'
import {
  ClaudeOAuthNoProxyRouteError,
  ClaudeUsageRequestError,
  createOAuthUsageError,
  OAuthUsageError
} from './claude-oauth-usage-error'
import { mapClaudeUsageWindow, type ClaudeUsageWindowInput } from './claude-usage-window'
import { abortedClaudeRateLimitResult } from './claude-usage-result'
import { readClaudeOAuthProxy } from './claude-settings-proxy'
import type { NetworkProxySettings } from '../../../../shared/network/network-proxy'
import {
  mapClaudeExtraUsage,
  mapClaudeSpendLimitWindow,
  type ClaudeOAuthExtraUsage,
  type ClaudeOAuthSpend
} from './claude-usage-credits'

const OAUTH_USAGE_URL = 'https://api.anthropic.com/api/oauth/usage'
const API_TIMEOUT_MS = 10_000

type OAuthUsageLimit = {
  kind?: string
  percent?: number
  resets_at?: string | number
  is_active?: boolean
  scope?: { model?: { display_name?: string } | null } | null
}

type OAuthUsageResponse = {
  five_hour?: ClaudeUsageWindowInput
  seven_day?: ClaudeUsageWindowInput
  fable_weekly?: ClaudeUsageWindowInput
  fable_seven_day?: ClaudeUsageWindowInput
  seven_day_fable?: ClaudeUsageWindowInput
  spend?: ClaudeOAuthSpend
  extra_usage?: ClaudeOAuthExtraUsage
  limits?: OAuthUsageLimit[] | null
}

function mapFableWeeklyWindow(data: OAuthUsageResponse): RateLimitWindow | null {
  const scoped = Array.isArray(data.limits)
    ? data.limits.find(
        (limit) =>
          limit?.kind === 'weekly_scoped' &&
          Number.isFinite(limit.percent) &&
          limit.scope?.model?.display_name?.trim().toLowerCase() === 'fable'
      )
    : undefined
  return (
    mapClaudeUsageWindow(
      scoped ? { used_percentage: scoped.percent, resets_at: scoped.resets_at } : undefined,
      10080
    ) ??
    mapClaudeUsageWindow(data.fable_weekly, 10080) ??
    mapClaudeUsageWindow(data.fable_seven_day, 10080) ??
    mapClaudeUsageWindow(data.seven_day_fable, 10080)
  )
}

type ClaudeOAuthRequestOptions = {
  method?: 'GET' | 'POST'
  body?: string
  timeoutMs?: number
  userAgent?: string
  shouldAbortBeforeSend?: () => boolean
  onBeforeDispatch?: () => void
}

function oauthRequestInit(
  token: string,
  options: ClaudeOAuthRequestOptions,
  signal: AbortSignal | undefined,
  timeoutMs: number
): RequestInit {
  return {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'anthropic-beta': 'oauth-2025-04-20',
      'User-Agent': options.userAgent ?? 'claude-code/2.1.0',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    ...(options.body !== undefined ? { body: options.body } : {}),
    signal: abortSignalWithTimeout(signal, timeoutMs)
  }
}

export type ClaudeUsageAccount = {
  /** The account's Claude folder, whose settings.json proxy Claude uses over the one Orca launches it with. */
  configDir: string
  networkProxySettings?: NetworkProxySettings
}

/** Fork (hub EW1276): a login's token leaves only through the proxy Claude Code uses with it.
 *  Claude would connect directly, the account is a WSL guest's, or the host has no per-request
 *  proxy: no request. A proxy that refuses fails the read; nothing retries it directly. */
export async function requestClaudeOAuthEndpoint(
  url: string,
  token: string,
  options: ClaudeOAuthRequestOptions,
  signal: AbortSignal | undefined,
  account: ClaudeUsageAccount | undefined
): Promise<Response> {
  const client = getMainHttpClient()
  const proxy =
    account && client.fetchThroughProxy
      ? await readClaudeOAuthProxy(account.configDir, account.networkProxySettings, url)
      : null
  if (signal?.aborted || options.shouldAbortBeforeSend?.()) {
    throw new DOMException('Request aborted before send', 'AbortError')
  }
  if (!proxy || !client.fetchThroughProxy) {
    throw new ClaudeOAuthNoProxyRouteError()
  }
  options.onBeforeDispatch?.()
  return client.fetchThroughProxy(
    proxy,
    url,
    oauthRequestInit(token, options, signal, options.timeoutMs ?? API_TIMEOUT_MS)
  )
}

export async function fetchClaudeOAuthUsage(
  token: string,
  signal?: AbortSignal,
  account?: ClaudeUsageAccount
): Promise<ProviderRateLimits> {
  if (signal?.aborted) {
    return abortedClaudeRateLimitResult()
  }

  let data: OAuthUsageResponse
  try {
    const response = await requestClaudeOAuthEndpoint(OAUTH_USAGE_URL, token, {}, signal, account)
    if (!response.ok) {
      throw await createOAuthUsageError(response)
    }

    data = await response.json()
  } catch (error) {
    if (signal?.aborted) {
      return abortedClaudeRateLimitResult()
    }
    throw error instanceof OAuthUsageError ? error : new ClaudeUsageRequestError(error)
  }
  if (signal?.aborted) {
    return abortedClaudeRateLimitResult()
  }
  const session = mapClaudeUsageWindow(data.five_hour, 300)
  const weekly = mapClaudeUsageWindow(data.seven_day, 10080)
  return {
    provider: 'claude',
    session,
    weekly,
    fableWeekly: mapFableWeeklyWindow(data),
    // Why only without plan windows: there, spend is overage after a cap, not the account's limit.
    monthly: session || weekly ? null : mapClaudeSpendLimitWindow(data),
    extraUsage: mapClaudeExtraUsage(data),
    updatedAt: Date.now(),
    error: null,
    status: 'ok'
  }
}
