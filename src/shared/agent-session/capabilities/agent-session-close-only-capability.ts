// Fork (hub EW1346): a client that closes chats without reading them (the paired CLI's `chat close`)
// asks for agentSession.close alone, as it asks for agentSession.rename alone.
export const AGENT_SESSION_CLOSE_ONLY_CLIENT_CAPABILITY = 'agent-session.close-only.v1' as const
