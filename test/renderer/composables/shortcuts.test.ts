// The keydown side of shortcuts: reading a binding off an event, and dispatching it
// to a registered handler only when the key isn't meant for a text field or a modal.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    bindingFromEvent,
    dispatchShortcut,
    formatBinding,
    heldModifiers,
    installShortcuts,
    registerShortcuts,
    swallowMenuKey,
    type ShortcutHandlers,
} from '../../../src/composables/shortcuts'
import { effectiveBindings } from '../../../src/shared/shortcuts'

const bindings = effectiveBindings({}, false)

const cleanups: (() => void)[] = []
afterEach(() => {
    cleanups.splice(0).forEach((c) => c())
    document.body.innerHTML = ''
})

function register(handlers: ShortcutHandlers) {
    cleanups.push(registerShortcuts(handlers))
}

function key(init: KeyboardEventInit, target: EventTarget = document.body) {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    Object.defineProperty(event, 'target', { value: target })
    return event
}

const ctrlN = { key: 'n', code: 'KeyN', ctrlKey: true }
const ctrlW = { key: 'w', code: 'KeyW', ctrlKey: true }

function mount<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}) {
    const el = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    document.body.append(el)
    return el
}

describe('reading a binding', () => {
    it('reads letters by code, as capitals', () => {
        expect(bindingFromEvent({ ...ctrlN, metaKey: false, altKey: false, shiftKey: false })).toBe(
            'Mod+N',
        )
    })

    it('reads a shifted digit as the digit', () => {
        expect(
            bindingFromEvent({
                key: '!',
                code: 'Digit1',
                ctrlKey: true,
                metaKey: false,
                altKey: false,
                shiftKey: true,
            }),
        ).toBe('Mod+Shift+1')
    })

    it('reads punctuation by code', () => {
        expect(
            bindingFromEvent({
                key: '|',
                code: 'Backslash',
                ctrlKey: true,
                metaKey: false,
                altKey: false,
                shiftKey: true,
            }),
        ).toBe('Mod+Shift+\\')
    })

    it('reads Cmd as Mod and Ctrl as Ctrl on macOS', () => {
        const event = { key: 'Tab', code: 'Tab', altKey: false, shiftKey: false }
        expect(bindingFromEvent({ ...event, metaKey: true, ctrlKey: false }, true)).toBe('Mod+Tab')
        expect(bindingFromEvent({ ...event, metaKey: false, ctrlKey: true }, true)).toBe('Ctrl+Tab')
    })

    it.each([
        ['a lone modifier', { key: 'Control', code: 'ControlLeft' }],
        ['a numpad digit', { key: '1', code: 'Numpad1' }],
        ['an unnamed key', { key: 'MediaPlayPause', code: 'MediaPlayPause' }],
    ])('reads %s as null', (_label, event) => {
        expect(
            bindingFromEvent({
                ...event,
                ctrlKey: true,
                metaKey: false,
                altKey: false,
                shiftKey: false,
            }),
        ).toBeNull()
    })
})

describe('showing a binding', () => {
    it('spells out modifiers on Windows', () => {
        expect(formatBinding('Mod+Shift+ArrowLeft', false)).toBe('Ctrl+Shift+←')
    })

    it('uses symbols on macOS', () => {
        expect(formatBinding('Mod+Shift+N', true)).toBe('⇧⌘N')
    })
})

describe('showing held modifiers', () => {
    const none = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }

    it('shows them waiting for a key', () => {
        expect(heldModifiers({ ...none, ctrlKey: true, altKey: true }, false)).toBe('Ctrl+Alt+…')
        expect(heldModifiers({ ...none, metaKey: true, altKey: true }, true)).toBe('⌥⌘…')
    })

    it('is null with none held', () => {
        expect(heldModifiers(none, false)).toBeNull()
    })
})

describe('the menu keys', () => {
    function press(type: 'keydown' | 'keyup', init: KeyboardEventInit) {
        return new KeyboardEvent(type, { cancelable: true, ...init })
    }

    it.each([
        ['an Alt press', press('keydown', { key: 'Alt', altKey: true })],
        ['an Alt release', press('keyup', { key: 'Alt' })],
        ['a lone F10', press('keydown', { key: 'F10' })],
    ])('claims %s, so Windows never opens the menu', (_label, event) => {
        swallowMenuKey(event)
        expect(event.defaultPrevented).toBe(true)
    })

    it.each([
        ['Shift+F10, the context menu key', press('keydown', { key: 'F10', shiftKey: true })],
        ['a letter', press('keydown', { key: 'a' })],
        ['Alt+F4', press('keydown', { key: 'F4', altKey: true })],
    ])('leaves %s alone', (_label, event) => {
        swallowMenuKey(event)
        expect(event.defaultPrevented).toBe(false)
    })

    it('is claimed by the installed listeners, alongside dispatch', () => {
        const add = vi.fn()
        register({ 'applications.add': add })
        cleanups.push(installShortcuts(() => bindings))
        const release = press('keyup', { key: 'Alt' })
        const ctrlNPress = press('keydown', ctrlN)

        window.dispatchEvent(release)
        window.dispatchEvent(ctrlNPress)

        expect(release.defaultPrevented).toBe(true)
        expect(add).toHaveBeenCalledOnce()
    })
})

describe('dispatching', () => {
    it('runs the handler for the pressed binding and claims the event', () => {
        const add = vi.fn()
        register({ 'applications.add': add })
        const event = key(ctrlN)

        expect(dispatchShortcut(event, bindings, false)).toBe(true)
        expect(add).toHaveBeenCalledOnce()
        expect(event.defaultPrevented).toBe(true)
    })

    it('leaves a binding with no registered handler alone', () => {
        register({ 'tabs.close': vi.fn() })
        const event = key(ctrlN)

        expect(dispatchShortcut(event, bindings, false)).toBe(false)
        expect(event.defaultPrevented).toBe(false)
    })

    it('follows remapped bindings', () => {
        const add = vi.fn()
        register({ 'applications.add': add })
        const remapped = effectiveBindings({ 'applications.add': 'Mod+K' }, false)

        dispatchShortcut(key(ctrlN), remapped, false)
        dispatchShortcut(key({ key: 'k', code: 'KeyK', ctrlKey: true }), remapped, false)
        expect(add).toHaveBeenCalledOnce()
    })

    it('skips an event something else already handled', () => {
        const add = vi.fn()
        register({ 'applications.add': add })
        const event = key(ctrlN)
        event.preventDefault()

        expect(dispatchShortcut(event, bindings, false)).toBe(false)
        expect(add).not.toHaveBeenCalled()
    })

    it('ignores a keydown that carries no key, as browser autofill sends', () => {
        expect(dispatchShortcut(new Event('keydown') as KeyboardEvent, bindings, false)).toBe(false)
    })

    it('does nothing while a dialog is open', () => {
        const add = vi.fn()
        register({ 'applications.add': add })
        mount('dialog', { open: '' })

        const event = key(ctrlN)
        expect(dispatchShortcut(event, bindings, false)).toBe(false)
        expect(add).not.toHaveBeenCalled()
        expect(event.defaultPrevented).toBe(false)
    })

    it('runs again once the dialog has closed', () => {
        const add = vi.fn()
        register({ 'applications.add': add })
        const dialog = mount('dialog', { open: '' })
        dispatchShortcut(key(ctrlN), bindings, false)
        dialog.removeAttribute('open')

        expect(dispatchShortcut(key(ctrlN), bindings, false)).toBe(true)
        expect(add).toHaveBeenCalledOnce()
    })

    // Most keys are typing, so only a key that would run something looks for a dialog.
    it('looks for an open dialog only for a key bound to a registered action', () => {
        register({ 'applications.add': vi.fn() })
        const find = vi.spyOn(document, 'querySelector')

        dispatchShortcut(key({ key: 'a', code: 'KeyA' }), bindings, false)
        dispatchShortcut(key(ctrlW), bindings, false)
        expect(find).not.toHaveBeenCalled()
        dispatchShortcut(key(ctrlN), bindings, false)
        expect(find).toHaveBeenCalledExactlyOnceWith('dialog[open]')
        find.mockRestore()
    })

    it('lets the latest registration win, and hands back on unregister', () => {
        const first = vi.fn()
        const second = vi.fn()
        register({ 'applications.add': first })
        const unregister = registerShortcuts({ 'applications.add': second })

        dispatchShortcut(key(ctrlN), bindings, false)
        unregister()
        dispatchShortcut(key(ctrlN), bindings, false)

        expect(second).toHaveBeenCalledOnce()
        expect(first).toHaveBeenCalledOnce()
    })
})

describe('while typing', () => {
    function editable() {
        const div = mount('div', { contenteditable: 'true' })
        // jsdom doesn't compute isContentEditable.
        Object.defineProperty(div, 'isContentEditable', { value: true })
        return div
    }

    it.each([
        ['a text input', () => mount('input', { type: 'text' })],
        ['a search input', () => mount('input', { type: 'search' })],
        ['a textarea', () => mount('textarea')],
        ['a select', () => mount('select')],
        ['a combobox', () => mount('button', { role: 'combobox' })],
        ['a contenteditable', editable],
    ])('skips an action not flagged for it in %s', (_label, target) => {
        const add = vi.fn()
        register({ 'applications.add': add })

        expect(dispatchShortcut(key(ctrlN, target()), bindings, false)).toBe(false)
        expect(add).not.toHaveBeenCalled()
    })

    it('runs an action flagged for it', () => {
        const close = vi.fn()
        register({ 'tabs.close': close })

        expect(dispatchShortcut(key(ctrlW, mount('textarea')), bindings, false)).toBe(true)
        expect(close).toHaveBeenCalledOnce()
    })

    it.each([
        ['a checkbox', () => mount('input', { type: 'checkbox' })],
        ['a button', () => mount('button')],
    ])('does not count focus on %s', (_label, target) => {
        const add = vi.fn()
        register({ 'applications.add': add })

        expect(dispatchShortcut(key(ctrlN, target()), bindings, false)).toBe(true)
        expect(add).toHaveBeenCalledOnce()
    })
})
