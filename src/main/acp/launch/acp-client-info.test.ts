// Fork (hub EW1346): ACP chats name no Orca client to the agent.
import { expect, it } from 'vitest'
import { acpClientInfo } from './acp-client-info'

it('sends no clientInfo unless the agent spec names one', () => {
  expect(acpClientInfo({})).toBeUndefined()
  expect(acpClientInfo({ clientInfo: { name: 'agent-cli', version: '2' } })).toEqual({
    name: 'agent-cli',
    version: '2'
  })
})
