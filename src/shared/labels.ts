// Module-level option lists and label maps whose text is read in the app's language each time it's
// used: a constant built with `t` would translate at import, before the locale is set (docs/i18n.md).
import { t, type MessageKey } from '../i18n'

/** `{ value, label }` (plus `extra`'s fields) whose label is looked up on every read. */
export function option<const V, X extends object = object>(
    value: V,
    key: MessageKey,
    extra?: X,
): X & { readonly value: V; readonly label: string } {
    return {
        ...(extra as X),
        value,
        get label() {
            return t(key)
        },
    }
}

/** A map from each name to its message, translated on every read. */
export function labelMap<K extends string>(
    keys: Record<K, MessageKey>,
): Readonly<Record<K, string>> {
    const out = {} as Record<K, string>
    for (const name of Object.keys(keys) as K[]) {
        Object.defineProperty(out, name, { get: () => t(keys[name]), enumerable: true })
    }
    return out
}
