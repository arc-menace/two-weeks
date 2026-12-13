// Template refs for a v-for whose instances are looked up by key, as the tab
// bodies' editors and details are.
import type { ComponentPublicInstance } from 'vue'

export type KeyedRef = (el: Element | ComponentPublicInstance | null) => void

/**
 * A ref function per key that keeps `items` in step with what is mounted. The same
 * function comes back for a key while its instance lives: an inline one is new each
 * render, so Vue would unset and reset it every time, retriggering whatever reads `items`.
 */
export function keyedRefs<T>(items: Map<string, T>): (key: string) => KeyedRef {
    const fns = new Map<string, KeyedRef>()
    return (key) => {
        let fn = fns.get(key)
        if (!fn) {
            fn = (el) => {
                if (el) return void items.set(key, el as unknown as T)
                items.delete(key)
                fns.delete(key)
            }
            fns.set(key, fn)
        }
        return fn
    }
}
