import type {
  SpeakControlEvent,
  SpeakRepliesStatus,
  SpeakRepliesUpdate,
  SpeakSynthesisResult
} from '#shared/speech/speech-types'
import { coreIpc, subscribeCore } from '../core-ipc'

export const speakRepliesBridge = {
  synthesizeReply: (text: string): Promise<SpeakSynthesisResult> =>
    coreIpc.invoke('speech:synthesizeReply', text),
  turnReplyText: (transcriptPath: string): Promise<string | null> =>
    coreIpc.invoke('speech:turnReplyText', transcriptPath),
  getSpeakRepliesStatus: (): Promise<SpeakRepliesStatus> =>
    coreIpc.invoke('speech:getSpeakRepliesStatus'),
  updateSpeakReplies: (update: SpeakRepliesUpdate): Promise<SpeakRepliesStatus> =>
    coreIpc.invoke('speech:updateSpeakReplies', update),
  setAzureSpeechCredentials: (key: string | null, region?: string): Promise<SpeakRepliesStatus> =>
    coreIpc.invoke('speech:setAzureSpeechCredentials', key, region),
  onSpeakControl: (callback: (event: SpeakControlEvent) => void) =>
    subscribeCore('speech:speakControl', callback)
}
