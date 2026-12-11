import { ipcRenderer } from 'electron'
import type {
  BrowserAskReadPageArgs,
  BrowserAskReadPageResult,
  BrowserAskSaveAttachmentArgs
} from '../../../shared/browser/element-grab/browser-grab-types'

/** window.api.browser members behind the toolbar's Ask panel. */
export type BrowserAskApi = {
  askReadPage: (args: BrowserAskReadPageArgs) => Promise<BrowserAskReadPageResult>
  askSaveAttachment: (args: BrowserAskSaveAttachmentArgs) => Promise<string | null>
}

export const browserAskApi = {
  askReadPage: (args) => ipcRenderer.invoke('browser:askReadPage', args),
  askSaveAttachment: (args) => ipcRenderer.invoke('browser:askSaveAttachment', args)
} satisfies BrowserAskApi
