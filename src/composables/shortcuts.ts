// The keydown side of shared/shortcuts.ts: reading a binding off an event, and one
// window listener that runs whichever registered handler the binding names.
import { onBeforeUnmount, onMounted } from 'vue'
import {
    NAMED_KEYS,
    SHORTCUT_ACTIONS,
    canonicalBinding,
    type ShortcutBindings,
} from '../shared/shortcuts'
import { t, type MessageKey } from '../i18n'

export const IS_MAC = typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent)

// By code rather than key, so Shift and Alt (macOS) don't change what is read.
const SYMBOL_CODES: Record<string, string> = {
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backquote: '`',
}

const MODIFIER_KEYS = ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'CapsLock']

type KeyInput = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>

export function isModifierKey(event: Pick<KeyboardEvent, 'key'>): boolean {
    return MODIFIER_KEYS.includes(event.key)
}

function keyName({ key, code }: KeyInput): string | null {
    // Chromium's autofill fires a plain Event named keydown, with no key or code.
    if (code === undefined) return null
    let m: RegExpMatchArray | null
    if ((m = code.match(/^Key([A-Z])$/))) return m[1]
    if ((m = code.match(/^Digit(\d)$/))) return m[1]
    if (code in SYMBOL_CODES) return SYMBOL_CODES[code]
    if (code === 'Space') return 'Space'
    if (/^F\d{1,2}$/.test(key)) return key
    if (NAMED_KEYS.includes(key)) return key
    return null
}

/** The binding an event presses, or null for a lone modifier or a key there is no
 *  name for. */
export function bindingFromEvent(event: KeyInput, mac = IS_MAC): string | null {
    const key = keyName(event)
    if (!key) return null
    return canonicalBinding([...modifierParts(event, mac), key].join('+'), mac)
}

function modifierParts(event: Omit<KeyInput, 'key' | 'code'>, mac: boolean): string[] {
    const parts: string[] = []
    if (mac ? event.metaKey : event.ctrlKey) parts.push('Mod')
    if (mac && event.ctrlKey) parts.push('Ctrl')
    if (!mac && event.metaKey) parts.push('Meta')
    if (event.altKey) parts.push('Alt')
    if (event.shiftKey) parts.push('Shift')
    return parts
}

/** The modifiers an event holds, shown as a binding still waiting for its key
 *  ('Ctrl+Alt+…'), or null when none are held. */
export function heldModifiers(event: Omit<KeyInput, 'key' | 'code'>, mac = IS_MAC): string | null {
    const parts = modifierParts(event, mac)
    return parts.length ? formatBinding([...parts, '…'].join('+'), mac) : null
}

const MAC_SYMBOLS: Record<string, string> = { Mod: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' }
const KEY_GLYPHS: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
}
// Keyboards print these in their own language (Strg on a German one); Mod is Ctrl off macOS
const KEY_NAMES: Record<string, MessageKey> = {
    Mod: 'composables.shortcuts.keys.ctrl',
    Ctrl: 'composables.shortcuts.keys.ctrl',
    Meta: 'composables.shortcuts.keys.meta',
    Alt: 'composables.shortcuts.keys.alt',
    Shift: 'composables.shortcuts.keys.shift',
    PageUp: 'composables.shortcuts.keys.pageUp',
    PageDown: 'composables.shortcuts.keys.pageDown',
    Home: 'composables.shortcuts.keys.home',
    End: 'composables.shortcuts.keys.end',
    Insert: 'composables.shortcuts.keys.insert',
    Delete: 'composables.shortcuts.keys.delete',
    Backspace: 'composables.shortcuts.keys.backspace',
    Enter: 'composables.shortcuts.keys.enter',
    Space: 'composables.shortcuts.keys.space',
    Tab: 'composables.shortcuts.keys.tab',
    Escape: 'composables.shortcuts.keys.escape',
}

const keyLabel = (key: string) => KEY_GLYPHS[key] ?? (key in KEY_NAMES ? t(KEY_NAMES[key]) : key)

/** How a binding reads on screen: 'Ctrl+Shift+N', or '⇧⌘N' on macOS. */
export function formatBinding(binding: string, mac = IS_MAC): string {
    // The last '+' splits off the key, which can't itself be '+'.
    const parts = binding.split('+')
    const key = parts.pop() ?? ''
    if (mac) {
        const order = ['Ctrl', 'Alt', 'Shift', 'Mod']
        const mods = order.filter((m) => parts.includes(m)).map((m) => MAC_SYMBOLS[m])
        return [...mods, keyLabel(key)].join('')
    }
    return [...parts, key].map(keyLabel).join('+')
}

/** Whether a keystroke would go into a text field rather than the page. */
export function isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    if (target.isContentEditable) return true
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
    // SelectField: its keys pick an option.
    if (target.getAttribute('role') === 'combobox') return true
    if (!(target instanceof HTMLInputElement)) return false
    const nonText = ['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file']
    return !nonText.includes(target.type)
}

// --- Dispatch -------------------------------------------------------------------

export type ShortcutHandler = (event: KeyboardEvent) => void
export type ShortcutHandlers = Partial<Record<string, ShortcutHandler>>

/** Registered handler sets, newest last. A later set wins for the same action. */
const registered: ShortcutHandlers[] = []

export function registerShortcuts(handlers: ShortcutHandlers): () => void {
    registered.push(handlers)
    return () => {
        const i = registered.indexOf(handlers)
        if (i !== -1) registered.splice(i, 1)
    }
}

/** Handlers live while the calling component is mounted. */
export function useShortcuts(handlers: ShortcutHandlers) {
    let unregister: (() => void) | null = null
    onMounted(() => (unregister = registerShortcuts(handlers)))
    onBeforeUnmount(() => unregister?.())
}

function handlerFor(id: string): ShortcutHandler | undefined {
    for (let i = registered.length - 1; i >= 0; i--) {
        const handler = registered[i][id]
        if (handler) return handler
    }
    return undefined
}

/**
 * Runs the handler for the action `event` presses, if one is registered. Skipped
 * while a modal is open, and for actions not flagged `whileTyping` while a text
 * field has focus. Returns whether it ran.
 */
export function dispatchShortcut(
    event: KeyboardEvent,
    bindings: ShortcutBindings,
    mac = IS_MAC,
): boolean {
    if (event.defaultPrevented || event.isComposing) return false
    const binding = bindingFromEvent(event, mac)
    if (!binding) return false
    const typing = isTypingTarget(event.target)
    for (const action of SHORTCUT_ACTIONS) {
        if (bindings[action.id] !== binding) continue
        if (typing && !action.whileTyping) continue
        const handler = handlerFor(action.id)
        if (!handler) continue
        // Asked only for a key that would run something: it searches the page, and most keys are typing.
        if (document.querySelector('dialog[open]')) return false
        event.preventDefault()
        handler(event)
        return true
    }
    return false
}

/**
 * Claims a lone Alt or F10. On Windows a key the page leaves unhandled goes to the
 * native window, where either one opens the (absent) menu and keys stop reaching the
 * page until a click. An Alt+1 the page handled still leaves Alt's release, which
 * Windows then reads as a lone Alt.
 */
export function swallowMenuKey(event: KeyboardEvent) {
    const lone = !event.ctrlKey && !event.metaKey && !event.shiftKey
    if (event.key === 'Alt' || (event.key === 'F10' && lone && !event.altKey)) {
        event.preventDefault()
    }
}

/** The window listeners, reading the bindings fresh on every key. */
export function installShortcuts(bindings: () => ShortcutBindings): () => void {
    const onKeydown = (event: KeyboardEvent) => {
        if (!dispatchShortcut(event, bindings())) swallowMenuKey(event)
    }
    window.addEventListener('keydown', onKeydown)
    window.addEventListener('keyup', swallowMenuKey)
    return () => {
        window.removeEventListener('keydown', onKeydown)
        window.removeEventListener('keyup', swallowMenuKey)
    }
}
