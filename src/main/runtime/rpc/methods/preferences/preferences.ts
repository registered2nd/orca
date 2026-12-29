import { defineMethod } from '../../core'
import {
  KeybindingSet,
  PreferencesUpdate
} from '../../../../../shared/rpc-contract/preferences/preferences-params'
import {
  getCliPreferences,
  listCliShortcuts,
  setCliShortcut,
  updateCliPreferences
} from '../../../../preferences/cli-preferences-service'

export const PREFERENCES_METHODS = [
  defineMethod({
    name: 'preferences.get',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: null,
    handler: () => getCliPreferences()
  }),
  defineMethod({
    name: 'preferences.update',
    permission: 'settings-write',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: PreferencesUpdate,
    handler: (params) => updateCliPreferences(params)
  }),
  defineMethod({
    name: 'preferences.shortcuts.list',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: null,
    handler: () => ({ shortcuts: listCliShortcuts() })
  }),
  defineMethod({
    name: 'preferences.shortcuts.set',
    permission: 'settings-write',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: KeybindingSet,
    handler: (params) => setCliShortcut(params.actionId, params.bindings)
  })
]
