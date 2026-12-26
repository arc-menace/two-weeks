import type { TwoWeeksApi } from './shared/ipcContract'
import type { SpellcheckBridge } from './shared/spellcheck'
import type { Locale } from './i18n'
import type { Theme } from './models'

declare global {
    interface Window {
        api: TwoWeeksApi
        /** Preload's raw bridge, which src/api.ts wraps as `api`. Missing outside Electron. */
        ipcBridge?: TwoWeeksApi
        /** Missing outside Electron (the dev harness). */
        spellcheck?: SpellcheckBridge
        /** The theme main opened the window in, by shared/theme.ts. Missing outside Electron. */
        startupTheme?: Theme
        /** The UI language main is in. Missing outside Electron. */
        startupLanguage?: Locale
    }
}

export {}
