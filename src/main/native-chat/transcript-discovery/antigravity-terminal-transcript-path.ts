import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  ANTIGRAVITY_FULL_TRANSCRIPT_FILE,
  ANTIGRAVITY_TRANSCRIPT_FILE,
  antigravityConversationIdFromTranscriptPath
} from '../../ai-vault/scanners/antigravity/session-scanner-antigravity-paths'
import { isSafeAntigravityConversationId } from '../../antigravity/transcripts/antigravity-brain-paths'
import { parseSshTranscriptPath } from '../transcript-filesystem/ssh-transcript-path'
import { toHostReadableTranscriptPath } from './host-readable-transcript-path'

// Fork (hub EW1355): where an agy terminal's chat view reads its conversation.

// A chunk holds part of a conversation; the chat reads the whole file beside the chunks folder.
const CHUNK = /([\\/])chunks[\\/](transcript_full|transcript)[\\/][^\\/]+$/

/** The transcript of agy conversation `sessionId`. The hook's path is authoritative and must name
 *  that conversation; without one, agy's default brain folder holds it under the conversation's
 *  id, the full transcript first. SSH paths are never read here. */
export async function resolveAntigravityTerminalTranscriptPath(
  sessionId: string,
  options: { transcriptPath?: string; wslDistro?: string },
  signal?: AbortSignal
): Promise<string | null> {
  const id = sessionId.trim()
  const hookPath = options.transcriptPath?.trim()
  if (hookPath) {
    if (
      parseSshTranscriptPath(hookPath) ||
      antigravityConversationIdFromTranscriptPath(hookPath) !== id
    ) {
      return null
    }
    return toHostReadableTranscriptPath(hookPath.replace(CHUNK, '$1$2.jsonl'), {
      signal,
      wslDistro: options.wslDistro
    })
  }
  if (!isSafeAntigravityConversationId(id)) {
    return null
  }
  const logs = join(
    homedir(),
    '.gemini',
    'antigravity-cli',
    'brain',
    id,
    '.system_generated',
    'logs'
  )
  for (const name of [ANTIGRAVITY_FULL_TRANSCRIPT_FILE, ANTIGRAVITY_TRANSCRIPT_FILE]) {
    const found = await toHostReadableTranscriptPath(join(logs, name), { signal })
    if (found) {
      return found
    }
  }
  return null
}
