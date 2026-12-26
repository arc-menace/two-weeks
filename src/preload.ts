// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts
import { contextBridge, ipcRenderer, webFrame } from 'electron'
import { apiChannels, eventChannels, type TwoWeeksApi } from './shared/ipcContract'
import type { SpellcheckBridge } from './shared/spellcheck'
import { LANGUAGE_CHANNEL } from './shared/language'
import { themeArgumentOf } from './shared/theme'

// Built from apiChannels rather than listed by hand, so window.api's methods
// can't drift from the channels ipc.ts registers on the main side.
const api = Object.fromEntries([
    ...Object.entries(apiChannels).map(([method, channel]) => [
        method,
        (...args: unknown[]) => ipcRenderer.invoke(channel, ...args),
    ]),
    // The listener never sees the IpcRendererEvent, which carries `sender`.
    ...Object.entries(eventChannels).map(([method, channel]) => [
        method,
        (listener: (payload: unknown) => void) => {
            const handler = (_event: unknown, payload: unknown) => listener(payload)
            ipcRenderer.on(channel, handler)
            return () => ipcRenderer.removeListener(channel, handler)
        },
    ]),
]) as TwoWeeksApi

// As `ipcBridge`: the page's own src/api.ts wraps it as window.api, unwrapping Vue's proxies
// where they live, since neither the bridge nor IPC can clone one.
contextBridge.exposeInMainWorld('ipcBridge', api)

// Electron's own spellchecker, which is all in this process, so no IPC.
const spellcheck: SpellcheckBridge = {
    misspelled: (words) => words.filter((word) => webFrame.isWordMisspelled(word)),
    suggestions: (word) => webFrame.getWordSuggestions(word),
}
contextBridge.exposeInMainWorld('spellcheck', spellcheck)

// The UI language, before any page script words anything (docs/i18n.md).
contextBridge.exposeInMainWorld('startupLanguage', ipcRenderer.sendSync(LANGUAGE_CHANNEL))

// Stamps the theme main opened the window in on <html> before any page script
// runs, so the inline style in index.html paints the opening frame in the
// user's theme rather than the OS one.
//
// tsconfig.node.json deliberately withholds the DOM lib from this project (a
// preload is the one file in it that genuinely has both), so the two members
// used here are declared locally rather than opening `document` up to main.ts.
declare const document: {
    documentElement: { dataset: Record<string, string> } | null
    addEventListener: (type: string, listener: () => void) => void
}

const theme = themeArgumentOf(process.argv)
if (theme) {
    // Main and the renderer reach the theme by one rule (shared/theme.ts), so App.vue's stamp is this same value.
    const apply = () => {
        const root = document.documentElement
        if (root) root.dataset.theme = theme
    }
    apply()
    document.addEventListener('DOMContentLoaded', apply)
    // The page's own answer until its settings load.
    contextBridge.exposeInMainWorld('startupTheme', theme)
}
