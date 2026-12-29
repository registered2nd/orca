import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const VOICE_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['voice', 'status'],
    summary: 'Show read-aloud, voice and dictation settings',
    rootHelp: { section: 'Voice' },
    usage: 'orca voice status [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca voice status']
  },
  {
    path: ['voice', 'speak', 'on'],
    summary: 'Read finished agent replies aloud',
    usage: 'orca voice speak on [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Speaks the agent pane you last focused, or every agent with `orca voice set --scope all`. Uses Azure Speech when a key is available, else the system voice.'
    ],
    examples: ['orca voice speak on']
  },
  {
    path: ['voice', 'speak', 'off'],
    summary: 'Stop reading agent replies aloud',
    usage: 'orca voice speak off [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca voice speak off']
  },
  {
    path: ['voice', 'set'],
    summary: 'Change who speaks, the voices, the speaking rate or the Azure region',
    rootHelp: {
      section: 'Voice',
      order: 1,
      summary: 'Change who speaks, the voices, the rate or the Azure region'
    },
    usage:
      'orca voice set [--scope focused|all] [--voice <name>] [--voice-zh <name>] [--rate <percent>] [--region <region>] [--mixed-voices on|off] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'scope', 'voice', 'voice-zh', 'rate', 'region', 'mixed-voices'],
    examples: [
      'orca voice set --scope all',
      'orca voice set --voice en-US-Andrew:DragonHDLatestNeural --rate 15'
    ]
  },
  {
    path: ['voice', 'stop'],
    summary: 'Stop the reply being read aloud now',
    rootHelp: { section: 'Voice', order: 1 },
    usage: 'orca voice stop [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: ['Same as the Stop Reading Aloud shortcut (Shift+Alt+Q by default).'],
    examples: ['orca voice stop']
  },
  {
    path: ['voice', 'say'],
    summary: 'Read a piece of text aloud with the configured voice',
    rootHelp: { section: 'Voice', order: 1, summary: 'Read a piece of text aloud' },
    usage: 'orca voice say --text <text> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'text'],
    examples: ['orca voice say --text "Build finished."']
  },
  {
    path: ['voice', 'azure-key', 'set'],
    summary: 'Store the Azure Speech key Orca uses for its voices',
    usage: 'orca voice azure-key set (--key <key> | --from-env) [--region <region>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'key', 'from-env', 'region'],
    notes: [
      'The key is encrypted at rest like other Orca credentials. Without a stored key Orca falls back to AZURE_SPEECH_KEY and AZURE_SPEECH_REGION from its own environment.'
    ],
    examples: ['orca voice azure-key set --from-env']
  },
  {
    path: ['voice', 'azure-key', 'clear'],
    summary: 'Remove the stored Azure Speech key',
    usage: 'orca voice azure-key clear [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    destructive: true,
    examples: ['orca voice azure-key clear']
  },
  {
    path: ['voice', 'dictation', 'on'],
    summary: 'Turn on voice dictation',
    usage: 'orca voice dictation on [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca voice dictation on']
  },
  {
    path: ['voice', 'dictation', 'off'],
    summary: 'Turn off voice dictation',
    usage: 'orca voice dictation off [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca voice dictation off']
  }
]
