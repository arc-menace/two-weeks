// `t` for everything outside a template, in both processes: main, shared, stores, composables, component scripts.
// Templates use vue-i18n's `$t` (vue.ts), which reads the same catalog with the same rules.
import {
    compile,
    createCoreContext,
    fallbackWithLocaleChain,
    registerLocaleFallbacker,
    registerMessageCompiler,
    registerMessageResolver,
    resolveValue,
    translate,
    type CoreContext,
} from '@intlify/core-base'
import { uiLocale } from './locale'
import {
    DEFAULT_LOCALE,
    messages,
    type Message,
    type MessageKey,
    type MessageParams,
} from './messages'

// vue-i18n registers the same three in the renderer; main has no vue-i18n, so this module does it for both
registerMessageCompiler(compile)
registerMessageResolver(resolveValue)
registerLocaleFallbacker(fallbackWithLocaleChain)

let onMissing = (key: string) => console.warn(`[i18n] missing message: ${key}`)

/** Tests make a missing key throw, so a dynamic key that names nothing fails instead of showing its path. */
export function setMissingHandler(handler: (key: string) => void) {
    onMissing = handler
}

let context: CoreContext | null = null

function current(): CoreContext {
    if (context?.locale !== uiLocale()) {
        context = createCoreContext({
            locale: uiLocale(),
            fallbackLocale: DEFAULT_LOCALE,
            // The catalog's own type makes core-base's key inference crawl every path; MessageKey checks keys instead
            messages: messages as Record<string, never>,
            missingWarn: false,
            fallbackWarn: false,
            missing: (_ctx, _locale, key) => {
                onMissing(key)
                return key
            },
        })
    }
    return context
}

/**
 * The message for `key` in the app's language. `{name}` placeholders come from `params`; a message
 * with `|` choices picks one by `plural` (`{n}` and `{count}` default to it). Pass numbers already
 * formatted (format.ts) when they can reach four digits.
 */
export function t(key: MessageKey, params?: MessageParams, plural?: number): string
export function t(key: MessageKey, plural: number): string
export function t(
    key: MessageKey,
    paramsOrPlural?: MessageParams | number,
    plural?: number,
): string {
    const ctx = current()
    const out =
        typeof paramsOrPlural === 'number'
            ? translate(ctx, key, paramsOrPlural)
            : plural === undefined
              ? translate(ctx, key, paramsOrPlural ?? {})
              : translate(ctx, key, paramsOrPlural ?? {}, plural)
    return String(out)
}

/** A `Message` from main or a shared module, in the app's language. */
export const tm = (message: Message) => t(message.key, message.params ?? {}, message.plural)
