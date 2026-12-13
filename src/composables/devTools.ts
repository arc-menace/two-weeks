// Page dev tools: the panel's open state and the options pages register for it.
// Dev builds only; in a packaged build every option keeps its default and nothing
// is registered, so a page can read its options without its own DEV check.
import { onBeforeUnmount, onMounted, ref, shallowReactive, type Ref } from 'vue'

export const devToolsOpen = ref(false)

export type DevOptionSpec =
    | { toggle: string }
    /** The first choice is the default. */
    | { choice: string; options: readonly string[] }
    | { action: string; run: () => unknown }

export type DevItem =
    | { kind: 'toggle'; label: string; value: Ref<boolean> }
    | { kind: 'choice'; label: string; value: Ref<string>; options: readonly string[] }
    | { kind: 'action'; label: string; run: () => unknown }

export interface DevSection {
    /** Unique per registration; titles repeat when one component mounts twice. */
    id: number
    title: string
    items: DevItem[]
}

type DevValue<S> = S extends { toggle: string }
    ? Ref<boolean>
    : S extends { choice: string; options: readonly (infer O)[] }
      ? Ref<O>
      : never

export type DevValues<T extends Record<string, DevOptionSpec>> = {
    [K in keyof T as T[K] extends { action: string } ? never : K]: DevValue<T[K]>
}

/** Mounted components' sections, in mount order. */
export const devSections = shallowReactive<DevSection[]>([])

let nextSectionId = 0

/**
 * Registers a section of options while the calling component is mounted. Returns a
 * ref per toggle and choice; they start at their default each time the page mounts,
 * so a forced state never outlives the page.
 */
export function useDevOptions<const T extends Record<string, DevOptionSpec>>(
    title: string,
    specs: T,
): DevValues<T> {
    const values: Record<string, Ref<unknown>> = {}
    const items: DevItem[] = []
    for (const [key, spec] of Object.entries(specs)) {
        if ('toggle' in spec) {
            const value = ref(false)
            values[key] = value
            items.push({ kind: 'toggle', label: spec.toggle, value })
        } else if ('choice' in spec) {
            const value = ref(spec.options[0] ?? '')
            values[key] = value
            items.push({ kind: 'choice', label: spec.choice, value, options: spec.options })
        } else {
            items.push({ kind: 'action', label: spec.action, run: spec.run })
        }
    }
    if (import.meta.env.DEV) {
        const section: DevSection = { id: nextSectionId++, title, items }
        onMounted(() => devSections.push(section))
        onBeforeUnmount(() => {
            const i = devSections.indexOf(section)
            if (i !== -1) devSections.splice(i, 1)
        })
    }
    return values as DevValues<T>
}
