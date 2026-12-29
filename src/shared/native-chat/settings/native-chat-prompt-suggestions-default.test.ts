// Fork (hub EW1346): suggested next prompts stay off until turned on.
import { expect, it } from 'vitest'
import { nativeChatShowsPromptSuggestions } from './native-chat-appearance-settings'

it('asks for suggested prompts only when the setting is explicitly on', () => {
  expect(nativeChatShowsPromptSuggestions(undefined)).toBe(false)
  expect(nativeChatShowsPromptSuggestions({})).toBe(false)
  expect(nativeChatShowsPromptSuggestions({ nativeChatPromptSuggestions: false })).toBe(false)
  expect(nativeChatShowsPromptSuggestions({ nativeChatPromptSuggestions: true })).toBe(true)
})
