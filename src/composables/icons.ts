// Every SVG in assets/icons, as a name -> component map.
//
// The status icon picker offers the whole folder rather than a hand-kept list,
// so dropping a new file into assets/icons is all it takes to make that icon
// choosable. The markup comes from one virtual module (config/iconsModule.mts)
// because an eager glob made each of ~2,000 icons its own dev request.
import { h, type Component, type FunctionalComponent } from 'vue'
import icons from 'virtual:icons'

const SVG_NS = 'http://www.w3.org/2000/svg'

// Attrs spread by hand: a propless functional component only inherits class, style
// and listeners, and callers pass aria-hidden. The markup is vendored, never user input.
function iconFor(viewBox: string, body: string): FunctionalComponent {
    const icon: FunctionalComponent = (_, { attrs }) =>
        h('svg', { ...attrs, xmlns: SVG_NS, viewBox, innerHTML: body })
    icon.inheritAttrs = false
    return icon
}

// Made on first lookup and kept: a page shows a handful of the ~2,000, and making all of them held up startup
const made = Object.create(null) as Record<string, Component>

function lookUp(name: string | symbol): Component | undefined {
    if (typeof name !== 'string' || !Object.hasOwn(icons, name)) return undefined
    return (made[name] ??= iconFor(icons[name].viewBox, icons[name].body))
}

/** Icon name (the file's basename, no extension) -> component. Own names only,
 *  so a stored name like "constructor" finds nothing. */
export const ICONS: Record<string, Component | undefined> = new Proxy(made, {
    get: (_, name) => lookUp(name),
    has: (_, name) => typeof name === 'string' && Object.hasOwn(icons, name),
    ownKeys: () => Object.keys(icons),
    getOwnPropertyDescriptor(_, name) {
        const value = lookUp(name)
        return value && { value, writable: true, enumerable: true, configurable: true }
    },
})

/** Sorted so the picker's list is stable between builds — the folder's own order
 *  is the filesystem's. */
export const ICON_NAMES: string[] = Object.keys(icons).sort()

/** Null for an unset name, and for one naming an icon that is no longer
 *  vendored — a stored icon name outlives the file it points at. */
export function iconComponent(name: string | null | undefined): Component | null {
    return (name && ICONS[name]) || null
}

/** Case-insensitive substring match over icon names, for the picker's search. */
export function searchIcons(term: string): string[] {
    const needle = term.trim().toLowerCase()
    if (!needle) return ICON_NAMES
    return ICON_NAMES.filter((name) => name.includes(needle))
}
