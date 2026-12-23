import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type * as NodeOs from 'node:os'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveSessionFilePath } from '../session-file-resolver'

vi.mock('node:os', async (original) => ({
  ...(await original<typeof NodeOs>()),
  homedir: vi.fn<() => string>()
}))

const ID = '8996e88c-c9bb-4b00-bb3f-0339a69ed484'

function logsDir(home: string, id = ID): string {
  return join(home, '.gemini', 'antigravity-cli', 'brain', id, '.system_generated', 'logs')
}

function writeTranscript(path: string): string {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, '{"step_index":0}\n')
  return path
}

describe('resolveSessionFilePath for an agy terminal', () => {
  let home: string
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'agy-chat-'))
    vi.mocked(homedir).mockReturnValue(home)
    return () => rmSync(home, { recursive: true, force: true })
  })

  it('reads the transcript the hook names', async () => {
    const full = writeTranscript(join(logsDir(home), 'transcript_full.jsonl'))
    await expect(resolveSessionFilePath('antigravity', ID, { transcriptPath: full })).resolves.toBe(
      full
    )
  })

  it('reads the whole file when the hook names one of its chunks', async () => {
    const full = writeTranscript(join(logsDir(home), 'transcript_full.jsonl'))
    const chunk = join(logsDir(home), 'chunks', 'transcript_full', '00000003.jsonl')
    await expect(
      resolveSessionFilePath('antigravity', ID, { transcriptPath: chunk })
    ).resolves.toBe(full)
  })

  it('refuses a hook path of another conversation, and waits for a missing one', async () => {
    const other = writeTranscript(
      join(logsDir(home, '11111111-2222-4333-8444-555555555555'), 'transcript_full.jsonl')
    )
    await expect(
      resolveSessionFilePath('antigravity', ID, { transcriptPath: other })
    ).resolves.toBe(null)
    await expect(
      resolveSessionFilePath('antigravity', ID, {
        transcriptPath: join(logsDir(home), 'transcript_full.jsonl')
      })
    ).resolves.toBe(null)
  })

  it('finds the conversation by id in agy’s brain folder, the full transcript first', async () => {
    await expect(resolveSessionFilePath('antigravity', ID)).resolves.toBe(null)
    const short = writeTranscript(join(logsDir(home), 'transcript.jsonl'))
    await expect(resolveSessionFilePath('antigravity', ID)).resolves.toBe(short)
    const full = writeTranscript(join(logsDir(home), 'transcript_full.jsonl'))
    await expect(resolveSessionFilePath('antigravity', ID)).resolves.toBe(full)
    await expect(resolveSessionFilePath('antigravity', '../escape')).resolves.toBe(null)
  })
})
