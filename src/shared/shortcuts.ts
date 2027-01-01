// Keyboard shortcuts: the action registry and the binding rules. Pages register
// handlers by action id (composables/shortcuts.ts); nothing else names a key.
//
// A binding is modifiers then a key, joined by '+', e.g. 'Mod+Shift+N'. Mod is
// Ctrl on Windows/Linux and Cmd on macOS. Ctrl (macOS) and Meta (Windows/Linux)
// name the other key; written on the platform where Mod already means it, they
// read as Mod, so 'Ctrl+Tab' is 'Mod+Tab' on Windows.
import { t } from '../i18n'
import { asColumnPatch, type ColumnPatch } from './columnPatch'
import { labelMap } from './labels'

export type ShortcutScope = 'global' | 'applications' | 'resumes' | 'tabs'

export const SHORTCUT_SCOPE_LABELS = labelMap<ShortcutScope>({
    global: 'shared.shortcuts.scopes.global',
    applications: 'shared.shortcuts.scopes.applications',
    resumes: 'shared.shortcuts.scopes.resumes',
    tabs: 'shared.shortcuts.scopes.tabs',
})

export interface ShortcutAction {
    id: string
    label: string
    scope: ShortcutScope
    defaultBinding: string | null
    /** Overrides `defaultBinding` on macOS. */
    macBinding?: string
    /** Fires while an input has focus. Only for keys a text field has no use for. */
    whileTyping?: boolean
}

const tabAtIndex = (n: number): ShortcutAction => ({
    id: `tabs.goTo${n}`,
    get label() {
        return t('shared.shortcuts.actions.tabs.goTo', { n })
    },
    scope: 'tabs',
    defaultBinding: `Alt+${n}`,
    macBinding: `Ctrl+${n}`,
    whileTyping: true,
})

const focusPane = (n: number): ShortcutAction => ({
    id: `tabs.focusPane${n}`,
    get label() {
        return t('shared.shortcuts.actions.tabs.focusPane', { n })
    },
    scope: 'tabs',
    defaultBinding: `Mod+${n}`,
    whileTyping: true,
})

// Tab defaults follow VS Code, back and forward the browser.
export const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
    {
        id: 'navigation.back',
        get label() {
            return t('shared.shortcuts.actions.navigation.back')
        },
        scope: 'global',
        defaultBinding: 'Alt+ArrowLeft',
        macBinding: 'Mod+[',
    },
    {
        id: 'navigation.forward',
        get label() {
            return t('shared.shortcuts.actions.navigation.forward')
        },
        scope: 'global',
        defaultBinding: 'Alt+ArrowRight',
        macBinding: 'Mod+]',
    },
    {
        id: 'edit.undo',
        get label() {
            return t('shared.shortcuts.actions.edit.undo')
        },
        scope: 'global',
        defaultBinding: 'Mod+Z',
    },
    {
        id: 'edit.redo',
        get label() {
            return t('shared.shortcuts.actions.edit.redo')
        },
        scope: 'global',
        defaultBinding: 'Mod+Shift+Z',
    },
    {
        id: 'applications.add',
        get label() {
            return t('shared.shortcuts.actions.applications.add')
        },
        scope: 'applications',
        defaultBinding: 'Mod+N',
    },
    {
        id: 'applications.search',
        get label() {
            return t('shared.shortcuts.actions.applications.search')
        },
        scope: 'applications',
        defaultBinding: 'Mod+F',
        whileTyping: true,
    },
    {
        id: 'applications.save',
        get label() {
            return t('shared.shortcuts.actions.applications.save')
        },
        scope: 'applications',
        defaultBinding: 'Mod+S',
        whileTyping: true,
    },
    // ApplicationTimelineDetails reads these off a focused step. Not Alt+arrows, which go back and forward.
    {
        id: 'applications.stepEarlier',
        get label() {
            return t('shared.shortcuts.actions.applications.stepEarlier')
        },
        scope: 'applications',
        defaultBinding: 'Mod+Shift+ArrowLeft',
    },
    {
        id: 'applications.stepLater',
        get label() {
            return t('shared.shortcuts.actions.applications.stepLater')
        },
        scope: 'applications',
        defaultBinding: 'Mod+Shift+ArrowRight',
    },
    {
        id: 'documents.save',
        get label() {
            return t('shared.shortcuts.actions.documents.save')
        },
        scope: 'resumes',
        defaultBinding: 'Mod+S',
        whileTyping: true,
    },
    // The editor runs these itself, before Monaco reads the key (MarkdownEditor.vue).
    {
        id: 'documents.bold',
        get label() {
            return t('shared.shortcuts.actions.documents.bold')
        },
        scope: 'resumes',
        defaultBinding: 'Mod+B',
        whileTyping: true,
    },
    {
        id: 'documents.italic',
        get label() {
            return t('shared.shortcuts.actions.documents.italic')
        },
        scope: 'resumes',
        defaultBinding: 'Mod+I',
        whileTyping: true,
    },
    {
        id: 'documents.link',
        get label() {
            return t('shared.shortcuts.actions.documents.link')
        },
        scope: 'resumes',
        defaultBinding: 'Mod+K',
        whileTyping: true,
    },
    {
        id: 'tabs.close',
        get label() {
            return t('shared.shortcuts.actions.tabs.close')
        },
        scope: 'tabs',
        defaultBinding: 'Mod+W',
        whileTyping: true,
    },
    {
        id: 'tabs.next',
        get label() {
            return t('shared.shortcuts.actions.tabs.next')
        },
        scope: 'tabs',
        defaultBinding: 'Ctrl+PageDown',
        whileTyping: true,
    },
    {
        id: 'tabs.previous',
        get label() {
            return t('shared.shortcuts.actions.tabs.previous')
        },
        scope: 'tabs',
        defaultBinding: 'Ctrl+PageUp',
        whileTyping: true,
    },
    {
        id: 'tabs.recent',
        get label() {
            return t('shared.shortcuts.actions.tabs.recent')
        },
        scope: 'tabs',
        defaultBinding: 'Ctrl+Tab',
        whileTyping: true,
    },
    {
        id: 'tabs.recentBack',
        get label() {
            return t('shared.shortcuts.actions.tabs.recentBack')
        },
        scope: 'tabs',
        defaultBinding: 'Ctrl+Shift+Tab',
        whileTyping: true,
    },
    {
        id: 'tabs.moveLeft',
        get label() {
            return t('shared.shortcuts.actions.tabs.moveLeft')
        },
        scope: 'tabs',
        defaultBinding: 'Ctrl+Shift+PageUp',
        whileTyping: true,
    },
    {
        id: 'tabs.moveRight',
        get label() {
            return t('shared.shortcuts.actions.tabs.moveRight')
        },
        scope: 'tabs',
        defaultBinding: 'Ctrl+Shift+PageDown',
        whileTyping: true,
    },
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(tabAtIndex),
    {
        id: 'tabs.goToLast',
        get label() {
            return t('shared.shortcuts.actions.tabs.goToLast')
        },
        scope: 'tabs',
        defaultBinding: 'Alt+0',
        macBinding: 'Ctrl+0',
        whileTyping: true,
    },
    ...[1, 2, 3].map(focusPane),
]

const ACTIONS = new Map(SHORTCUT_ACTIONS.map((a) => [a.id, a]))

/** The user's changes from the defaults, by action id. Null unbinds. */
export type ShortcutOverrides = Record<string, string | null>

/** The binding in effect for each action id, or null. */
export type ShortcutBindings = Record<string, string | null>

// --- Bindings -----------------------------------------------------------------

const MODIFIERS = ['Mod', 'Ctrl', 'Meta', 'Alt', 'Shift'] as const
type Modifier = (typeof MODIFIERS)[number]

export const NAMED_KEYS = [
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'PageUp',
    'PageDown',
    'Home',
    'End',
    'Insert',
    'Delete',
    'Backspace',
    'Enter',
    'Space',
    'Tab',
    'Escape',
]

/** Punctuation, written as the unshifted US character. */
export const SYMBOL_KEYS = ['-', '=', '[', ']', '\\', ';', "'", ',', '.', '/', '`']

function isKey(key: string): boolean {
    return (
        /^[A-Z0-9]$/.test(key) ||
        /^F([1-9]|1[0-9]|2[0-4])$/.test(key) ||
        NAMED_KEYS.includes(key) ||
        SYMBOL_KEYS.includes(key)
    )
}

interface Parsed {
    modifiers: Set<Modifier>
    key: string
}

function parse(binding: string): Parsed | null {
    // Split on the '+' between parts, so a key can't be mistaken for one.
    const parts = binding.split('+')
    const key = parts.pop()
    if (!key || !isKey(key)) return null
    const modifiers = new Set<Modifier>()
    for (const part of parts) {
        if (!MODIFIERS.includes(part as Modifier) || modifiers.has(part as Modifier)) return null
        modifiers.add(part as Modifier)
    }
    return { modifiers, key }
}

function format({ modifiers, key }: Parsed): string {
    return [...MODIFIERS.filter((m) => modifiers.has(m)), key].join('+')
}

/** The binding with its modifiers in order and the platform's own Mod key as Mod.
 *  Null when it isn't a binding. */
export function canonicalBinding(binding: string, mac: boolean): string | null {
    const parsed = parse(binding)
    if (!parsed) return null
    const same = mac ? 'Meta' : 'Ctrl'
    if (parsed.modifiers.delete(same)) parsed.modifiers.add('Mod')
    return format(parsed)
}

/** Opens the page dev tools in dev builds (components/dev/DevToolsPanel.vue). Outside
 *  the registry, since packaged builds leave the key free for the user. */
export const DEV_TOOLS_BINDING = 'Mod+D'

/** Whether a dev build keeps `binding` for the dev tools. */
export function isDevToolsBinding(binding: string, mac: boolean): boolean {
    return canonicalBinding(binding, mac) === DEV_TOOLS_BINDING
}

/** Monaco's toggle for whether Tab moves focus out of the editors (sc-664): Ctrl+M,
 *  Ctrl+Shift+M on macOS. Monaco owns it, so it is outside the registry and fixed. */
export function tabFocusBinding(mac: boolean): string {
    return canonicalBinding(mac ? 'Ctrl+Shift+M' : 'Ctrl+M', mac)!
}

/** Whether `binding` is the editors' tab focus key, which no action may take. */
export function isTabFocusBinding(binding: string, mac: boolean): boolean {
    return canonicalBinding(binding, mac) === tabFocusBinding(mac)
}

/** Whether something outside the registry handles `canonical` first: the editors'
 *  tab focus key, and in a dev build (`dev`) the dev tools key. */
function isTakenBinding(canonical: string, mac: boolean, dev: boolean): boolean {
    return canonical === tabFocusBinding(mac) || (dev && canonical === DEV_TOOLS_BINDING)
}

const RESERVED = new Set(['Mod+C', 'Mod+V', 'Mod+X', 'Mod+Z', 'Mod+Y', 'Mod+A', 'Mod+Shift+Z'])

/** Editing keys, and keys that type or move focus: anything without Ctrl, Cmd or
 *  Alt except a function key, and the editors' tab focus key. In a dev build
 *  (`dev`), the dev tools key too. */
export function isReservedBinding(binding: string, mac: boolean, dev = false): boolean {
    const canonical = canonicalBinding(binding, mac)
    if (!canonical) return true
    if (RESERVED.has(canonical)) return true
    if (isTakenBinding(canonical, mac, dev)) return true
    const { modifiers, key } = parse(canonical)!
    const held = [...modifiers].filter((m) => m !== 'Shift')
    return held.length === 0 && !/^F\d+$/.test(key)
}

export function defaultBinding(action: ShortcutAction, mac: boolean): string | null {
    const binding = (mac && action.macBinding) || action.defaultBinding
    return binding && canonicalBinding(binding, mac)
}

/** Two actions may share a key only on different pages. Tabs are on both tabbed pages. */
export function scopesConflict(a: ShortcutScope, b: ShortcutScope): boolean {
    const everywhere: ShortcutScope[] = ['global', 'tabs']
    return a === b || everywhere.includes(a) || everywhere.includes(b)
}

// --- Overrides ----------------------------------------------------------------

/** Unknown action ids and unreadable bindings are dropped. Null when `value` is
 *  not an object of string or null values. */
export function normalizeShortcutOverrides(value: unknown): ShortcutOverrides | null {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
    const overrides: ShortcutOverrides = {}
    for (const [id, binding] of Object.entries(value as Record<string, unknown>)) {
        if (binding !== null && typeof binding !== 'string') return null
        if (!ACTIONS.has(id)) continue
        if (binding === null) overrides[id] = null
        else if (parse(binding)) overrides[id] = binding
    }
    return overrides
}

/**
 * The binding of every action: the user's, else the default. A default that
 * collides with a user's binding in a conflicting scope reads as unbound, so a new
 * default can never take a key the user already chose. A user's binding on the
 * editors' tab focus key reads as unbound, since Monaco takes it, and in a dev
 * build (`dev`) one on the dev tools key, since the panel takes it.
 */
export function effectiveBindings(
    overrides: ShortcutOverrides,
    mac: boolean,
    dev = false,
): ShortcutBindings {
    const bindings: ShortcutBindings = {}
    const chosen: { scope: ShortcutScope; binding: string }[] = []
    for (const action of SHORTCUT_ACTIONS) {
        if (!(action.id in overrides)) continue
        const raw = overrides[action.id]
        const canonical = raw ? canonicalBinding(raw, mac) : null
        const binding = canonical && isTakenBinding(canonical, mac, dev) ? null : canonical
        bindings[action.id] = binding
        if (binding) chosen.push({ scope: action.scope, binding })
    }
    for (const action of SHORTCUT_ACTIONS) {
        if (action.id in bindings) continue
        const binding = defaultBinding(action, mac)
        const taken = chosen.some(
            (c) => c.binding === binding && scopesConflict(c.scope, action.scope),
        )
        bindings[action.id] = taken ? null : binding
    }
    return bindings
}

/** The actions that would lose `binding` if `actionId` took it. */
export function shortcutConflicts(
    bindings: ShortcutBindings,
    actionId: string,
    binding: string,
): ShortcutAction[] {
    const action = ACTIONS.get(actionId)
    if (!action) return []
    return SHORTCUT_ACTIONS.filter(
        (other) =>
            other.id !== actionId &&
            bindings[other.id] === binding &&
            scopesConflict(other.scope, action.scope),
    )
}

/**
 * The overrides after `actionId` takes `binding`, unbinding whatever it conflicts
 * with. Null resets to the default, which stays unbound if the user gave that key
 * to another action. An override equal to the default is dropped.
 */
export function withBinding(
    overrides: ShortcutOverrides,
    actionId: string,
    binding: string | null,
    mac: boolean,
    dev = false,
): ShortcutOverrides {
    const action = ACTIONS.get(actionId)
    if (!action) return overrides
    const next = { ...overrides }
    delete next[actionId]
    if (binding === null) return next

    const target = canonicalBinding(binding, mac)
    if (target === null || isTakenBinding(target, mac, dev)) return overrides
    const bindings = effectiveBindings(next, mac, dev)
    for (const loser of shortcutConflicts(bindings, actionId, target)) next[loser.id] = null
    if (target !== defaultBinding(action, mac)) next[actionId] = target
    return next
}

/**
 * What a write changes in the overrides: only the actions it names (sc-729). `set`
 * stores a binding (null unbinds) and `reset` drops the override, back to the default.
 */
export type ShortcutsChange = { set?: ShortcutOverrides; reset?: string[] }

export type ShortcutsPatch = ColumnPatch<ShortcutsChange>

/** `overrides` with `patch` laid over it, unchecked: main's writer normalizes the result. */
export function patchShortcutOverrides(
    overrides: ShortcutOverrides,
    patch: ShortcutsChange,
): ShortcutOverrides {
    const next = { ...overrides, ...patch.set }
    for (const id of patch.reset ?? []) delete next[id]
    return next
}

/** The patch that turns `before` into `after`. */
export function shortcutsPatch(
    before: ShortcutOverrides,
    after: ShortcutOverrides,
): ShortcutsPatch {
    return asColumnPatch({
        set: Object.fromEntries(
            Object.entries(after).filter(([id, binding]) => before[id] !== binding),
        ),
        reset: Object.keys(before).filter((id) => !(id in after)),
    })
}

/** The patch that puts `actionIds` back to their defaults. */
export const resetShortcutsPatch = (actionIds: string[]): ShortcutsPatch =>
    asColumnPatch({ reset: actionIds })
