// The renderer's vue-i18n: `$t` and `<i18n-t>` in templates. Scripts use `t` from translate.ts.
import { createI18n } from 'vue-i18n'
import { uiLocale } from './locale'
import { DEFAULT_LOCALE, messages, pluralRules } from './messages'

let onMissing = (key: string) => console.warn(`[i18n] missing message: ${key}`)

/** Tests make a missing template key throw, as translate.ts's setMissingHandler does for scripts. */
export function setTemplateMissingHandler(handler: (key: string) => void) {
    onMissing = handler
}

export function createAppI18n() {
    return createI18n({
        legacy: false,
        locale: uiLocale(),
        fallbackLocale: DEFAULT_LOCALE,
        messages: messages as unknown as Record<string, never>,
        pluralRules,
        missingWarn: false,
        fallbackWarn: false,
        // As translate.ts: only English lacking the key is a missing message
        missing: (locale, key) => {
            if (locale === DEFAULT_LOCALE) onMissing(key)
            return key
        },
    })
}
