import { BrowserWindow, ipcMain } from 'electron'
import type { Store } from '../persistence/loading-store/store'
import type { SpeakControlEvent, SpeakRepliesUpdate } from '../../shared/speech/speech-types'
import { getDefaultVoiceSettings } from '../../shared/orca-profiles/constants'
import { synthesizeWithAzure } from '../speech/azure-tts-client'
import { readTurnReplyFromTranscript } from '../speech/turn-reply-transcript'
import {
  getSpeakRepliesStatus,
  setAzureSpeechCredentials,
  setSpeakRepliesOwners,
  updateSpeakReplies
} from '../speech/speak-replies-service'

function sendSpeakControlToWindows(event: SpeakControlEvent): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('speech:speakControl', event)
    }
  }
}

// Fork-only: read-aloud of finished agent replies, registered from lazy-speech-handlers.ts.
export function registerSpeakRepliesHandlers(store: Store): void {
  setSpeakRepliesOwners(store, sendSpeakControlToWindows)

  ipcMain.handle('speech:synthesizeReply', async (_event, text: string) =>
    synthesizeWithAzure(String(text), {
      ...getDefaultVoiceSettings(),
      ...store.getSettings().voice
    })
  )

  ipcMain.handle('speech:getSpeakRepliesStatus', () => getSpeakRepliesStatus())

  ipcMain.handle('speech:turnReplyText', (_event, transcriptPath: string) =>
    readTurnReplyFromTranscript(String(transcriptPath))
  )

  ipcMain.handle('speech:updateSpeakReplies', (_event, update: SpeakRepliesUpdate) =>
    updateSpeakReplies(update)
  )

  ipcMain.handle(
    'speech:setAzureSpeechCredentials',
    (_event, key: string | null, region?: string) => setAzureSpeechCredentials(key, region)
  )
}
