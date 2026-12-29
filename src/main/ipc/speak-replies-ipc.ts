import { BrowserWindow, ipcMain } from 'electron'
import type { Store } from '../persistence/loading-store/store'
import type { SpeakControlEvent, SpeakRepliesUpdate } from '../../shared/speech/speech-types'
import { getDefaultVoiceSettings } from '../../shared/orca-profiles/constants'
import { synthesizeWithAzure } from '../speech/azure-tts-client'
import { focusedFullWindow, fullAppWindows, mainWindow } from '../window/app-window-registry'
import { readTurnReplyFromTranscript } from '../speech/turn-reply-transcript'
import {
  getSpeakRepliesStatus,
  setAzureSpeechCredentials,
  setSpeakRepliesOwners,
  updateSpeakReplies
} from '../speech/speak-replies-service'

/** The one window that plays a spoken text: the focused full window, else the main window. */
function speakingWindow(): BrowserWindow | null {
  return focusedFullWindow()?.window ?? mainWindow() ?? fullAppWindows()[0]?.window ?? null
}

function sendSpeakControlToWindows(event: SpeakControlEvent): void {
  // Why: every full window plays what it is sent, so a text goes to one window and a stop to all.
  const targets = event.action === 'stop' ? BrowserWindow.getAllWindows() : [speakingWindow()]
  for (const win of targets) {
    if (win && !win.isDestroyed()) {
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
