const isBoolean = (value: unknown): boolean => typeof value === 'boolean'
const isVoice = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 200

export const speakRepliesFieldChecks = {
  speakReplies: isBoolean,
  speakScope: (value: unknown) => value === 'focused' || value === 'all',
  speakVoice: isVoice,
  speakVoiceZh: isVoice,
  speakRate: (value: unknown) =>
    typeof value === 'number' && Number.isInteger(value) && value >= -50 && value <= 100,
  speakMixedVoices: isBoolean,
  azureSpeechRegion: (value: unknown) => typeof value === 'string' && value.length <= 64,
  azureSpeechKeyConfigured: isBoolean
}
