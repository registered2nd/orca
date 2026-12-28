import type { RuntimeTerminalPromptDelivery } from '#shared/terminal/runtime/runtime-terminal-send-contract'
import type { AgentPromptRequestCorrelation } from './agent-prompt-request-correlation'
import type { AgentPromptActivity } from './agent-prompt-submission-verification'
import type { TerminalInputDeps } from './terminal-input-contract'

/** How long a mid-turn agent gets to take a submitted prompt out of its composer. */
export const AGENT_PROMPT_QUEUE_SETTLE_MS = 2000
const AGENT_PROMPT_QUEUE_POLL_MS = 50

/** A prompt sent mid-turn may start no turn of its own: the agent queues it, or takes it into
 *  the running turn at its next step. An empty composer after Enter shows the agent took it;
 *  the prompt still there, or no composer on screen, leaves the receipt at input_accepted. The
 *  wait is bounded by AGENT_PROMPT_QUEUE_SETTLE_MS, so it needs no abort signal. */
export async function settleQueuedAgentPrompt(
  { records, screens }: Pick<TerminalInputDeps, 'records' | 'screens'>,
  correlation: Pick<AgentPromptRequestCorrelation, 'forget'>,
  ptyId: string,
  baseline: AgentPromptActivity,
  prompt: RuntimeTerminalPromptDelivery
): Promise<RuntimeTerminalPromptDelivery> {
  // Why: only a stalled Enter leaves the receipt at input_accepted with no permission prompt.
  if (
    baseline.status !== 'working' ||
    prompt.stages.includes('turn_started') ||
    prompt.observation === 'permission'
  ) {
    return prompt
  }
  const deadline = Date.now() + AGENT_PROMPT_QUEUE_SETTLE_MS
  for (;;) {
    const screen = await screens.terminalScreens.readForWait(ptyId)
    if (screen === undefined || records.ptyGenerations.of(ptyId) !== baseline.generation) {
      return prompt
    }
    if (screen && screens.readCaughtUpComposerTypedText(ptyId) === '') {
      // Settled: taken into the running turn, it has no turn start to claim, and left
      // registered it would claim the next prompt's turn start in its place.
      correlation.forget(ptyId, prompt.generation, prompt.requestId)
      return { ...prompt, stages: ['input_accepted', 'queued'] }
    }
    if (Date.now() >= deadline) {
      return prompt
    }
    await new Promise((resolve) => setTimeout(resolve, AGENT_PROMPT_QUEUE_POLL_MS))
  }
}
