// The Monaco editors' Tab hint (sc-664): its text per platform and mode.
import { describe, expect, it, vi } from 'vitest'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { tabFocusHint, useTabFocusHint } = await import('../../../src/composables/tabFocusHint')

describe('tabFocusHint', () => {
    // covers RES-242
    it('names Ctrl+M on Windows and Linux', () => {
        expect(tabFocusHint(false, false)).toBe('Press Ctrl+M to Tab out of the editor')
        expect(tabFocusHint(true, false)).toBe('Tab moves focus. Press Ctrl+M to indent with Tab')
    })

    // covers RES-242
    it('names Ctrl+Shift+M on macOS', () => {
        expect(tabFocusHint(false, true)).toBe('Press ⌃⇧M to Tab out of the editor')
    })
})

/** Just the editor events the hint listens to, fired by hand. */
function fakeEditor() {
    const handlers: Record<string, (e?: unknown) => void> = {}
    const on = (name: string) => (fn: (e?: unknown) => void) => {
        handlers[name] = fn
        return { dispose: () => delete handlers[name] }
    }
    let tabMoves = false
    const editor = {
        getOption: () => tabMoves,
        onDidFocusEditorText: on('focus'),
        onDidBlurEditorText: on('blur'),
        onDidChangeConfiguration: on('config'),
    }
    return {
        editor: editor as unknown as Parameters<ReturnType<typeof useTabFocusHint>['attach']>[0],
        handlers,
        toggle() {
            tabMoves = !tabMoves
            handlers.config?.({ hasChanged: () => true })
        },
    }
}

describe('useTabFocusHint', () => {
    // covers RES-242
    it('shows while the editor has focus and follows the tab focus mode', () => {
        const hint = useTabFocusHint()
        const fake = fakeEditor()
        const watch = hint.attach(fake.editor)
        expect(hint.focused.value).toBe(false)
        fake.handlers.focus()
        expect(hint.focused.value).toBe(true)
        fake.toggle()
        expect(hint.tabMoves.value).toBe(true)
        fake.handlers.blur()
        expect(hint.focused.value).toBe(false)
        watch.dispose()
        expect(Object.keys(fake.handlers)).toEqual([])
    })
})
