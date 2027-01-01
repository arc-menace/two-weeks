// Keyboard shortcut rules: the canonical binding form, reserved keys, which actions
// a key belongs to once the user's overrides apply, and the overrides column's shape
// check, which the handler and mapper both lean on. The action table is checked by
// its rules (sc-307), plus a list of the defaults since users see them.
import { describe, expect, it } from 'vitest'
import {
    SHORTCUT_ACTIONS,
    SHORTCUT_SCOPE_LABELS,
    canonicalBinding,
    defaultBinding,
    effectiveBindings,
    isDevToolsBinding,
    isReservedBinding,
    isTabFocusBinding,
    normalizeShortcutOverrides,
    scopesConflict,
    shortcutConflicts,
    tabFocusBinding,
    withBinding,
} from '../../src/shared/shortcuts'

const WIN = false
const MAC = true

describe('canonical bindings', () => {
    it('puts modifiers in a fixed order', () => {
        expect(canonicalBinding('Shift+Alt+Mod+N', WIN)).toBe('Mod+Alt+Shift+N')
    })

    it('reads the platform’s own Mod key as Mod', () => {
        expect(canonicalBinding('Ctrl+N', WIN)).toBe('Mod+N')
        expect(canonicalBinding('Meta+N', MAC)).toBe('Mod+N')
    })

    it('keeps the other key as itself', () => {
        expect(canonicalBinding('Ctrl+Tab', MAC)).toBe('Ctrl+Tab')
        expect(canonicalBinding('Meta+N', WIN)).toBe('Meta+N')
    })

    it.each(['', 'Mod', 'Mod+', 'Mod+Hyper', 'Mod+Mod+N', 'Banana+N', 'Mod+n', 'Mod+F25'])(
        'reads %j as null',
        (binding) => {
            expect(canonicalBinding(binding, WIN)).toBeNull()
        },
    )
})

describe('reserved bindings', () => {
    it.each([
        'Mod+C',
        'Mod+V',
        'Mod+X',
        'Mod+Z',
        'Mod+Y',
        'Mod+A',
        'Mod+Shift+Z',
        'N',
        'Shift+N',
        'Tab',
        'Shift+Tab',
        'Escape',
        'not a binding',
    ])('reserves %s', (binding) => {
        expect(isReservedBinding(binding, WIN)).toBe(true)
    })

    it.each(['F5', 'Shift+F5', 'Alt+1', 'Mod+N', 'Meta+C'])('allows %s', (binding) => {
        expect(isReservedBinding(binding, WIN)).toBe(false)
    })

    it('reserves Ctrl+C only where Ctrl is Mod', () => {
        expect(isReservedBinding('Ctrl+C', WIN)).toBe(true)
        expect(isReservedBinding('Ctrl+C', MAC)).toBe(false)
    })
})

describe('dev tools key', () => {
    it('is Mod+D on each platform', () => {
        expect(isDevToolsBinding('Ctrl+D', WIN)).toBe(true)
        expect(isDevToolsBinding('Meta+D', MAC)).toBe(true)
        expect(isDevToolsBinding('Ctrl+D', MAC)).toBe(false)
        expect(isDevToolsBinding('Mod+Shift+D', WIN)).toBe(false)
    })

    it('is reserved only in a dev build', () => {
        expect(isReservedBinding('Ctrl+D', WIN, true)).toBe(true)
        expect(isReservedBinding('Meta+D', MAC, true)).toBe(true)
        expect(isReservedBinding('Ctrl+D', WIN)).toBe(false)
    })

    it('reads a user’s binding on it as unbound in a dev build', () => {
        const overrides = { 'applications.add': 'Mod+D' }
        expect(effectiveBindings(overrides, WIN, true)['applications.add']).toBeNull()
        expect(effectiveBindings(overrides, WIN)['applications.add']).toBe('Mod+D')
    })

    it('can’t be mapped in a dev build', () => {
        expect(withBinding({}, 'applications.add', 'Mod+D', WIN, true)).toEqual({})
        expect(withBinding({}, 'applications.add', 'Mod+D', WIN)).toEqual({
            'applications.add': 'Mod+D',
        })
    })

    // A dev build would otherwise swallow a default the user never chose to lose.
    it.each([WIN, MAC])('is no action’s default (mac: %s)', (mac) => {
        for (const action of SHORTCUT_ACTIONS) {
            const binding = defaultBinding(action, mac)
            expect(binding && isDevToolsBinding(binding, mac)).toBeFalsy()
        }
    })
})

describe('editor tab focus key', () => {
    it('is Ctrl+M, and Ctrl+Shift+M on macOS', () => {
        expect(tabFocusBinding(WIN)).toBe('Mod+M')
        expect(tabFocusBinding(MAC)).toBe('Ctrl+Shift+M')
        expect(isTabFocusBinding('Ctrl+M', WIN)).toBe(true)
        expect(isTabFocusBinding('Shift+Ctrl+M', MAC)).toBe(true)
        expect(isTabFocusBinding('Meta+M', MAC)).toBe(false)
        expect(isTabFocusBinding('Ctrl+M', MAC)).toBe(false)
    })

    it('is reserved in every build', () => {
        expect(isReservedBinding('Ctrl+M', WIN)).toBe(true)
        expect(isReservedBinding('Ctrl+Shift+M', MAC)).toBe(true)
        expect(isReservedBinding('Meta+M', MAC)).toBe(false)
    })

    it('reads a user’s binding on it as unbound', () => {
        const overrides = { 'applications.add': 'Ctrl+M' }
        expect(effectiveBindings(overrides, WIN)['applications.add']).toBeNull()
        expect(effectiveBindings(overrides, MAC)['applications.add']).toBe('Ctrl+M')
    })

    it('can’t be mapped', () => {
        expect(withBinding({}, 'applications.add', 'Ctrl+M', WIN)).toEqual({})
        expect(withBinding({}, 'applications.add', 'Ctrl+Shift+M', MAC)).toEqual({})
    })

    // Monaco would swallow the key inside the editors before the action saw it.
    it.each([WIN, MAC])('is no action’s default (mac: %s)', (mac) => {
        for (const action of SHORTCUT_ACTIONS) {
            const binding = defaultBinding(action, mac)
            expect(binding && isTabFocusBinding(binding, mac)).toBeFalsy()
        }
    })
})

describe('effective bindings', () => {
    it('uses each platform’s defaults', () => {
        expect(effectiveBindings({}, WIN)).toMatchObject({
            'applications.add': 'Mod+N',
            'tabs.recent': 'Mod+Tab',
            'tabs.goTo1': 'Alt+1',
        })
        expect(effectiveBindings({}, MAC)).toMatchObject({
            'applications.add': 'Mod+N',
            'tabs.recent': 'Ctrl+Tab',
            'tabs.goTo1': 'Ctrl+1',
        })
    })

    it('lets an override replace the default', () => {
        expect(effectiveBindings({ 'applications.add': 'Mod+Shift+N' }, WIN)).toMatchObject({
            'applications.add': 'Mod+Shift+N',
        })
    })

    it('canonicalizes an override', () => {
        expect(effectiveBindings({ 'applications.add': 'Shift+Ctrl+N' }, WIN)).toMatchObject({
            'applications.add': 'Mod+Shift+N',
        })
    })

    it('reads a null override as unbound', () => {
        expect(effectiveBindings({ 'applications.add': null }, WIN)['applications.add']).toBeNull()
    })

    it('unbinds a default whose key the user gave another action', () => {
        const bindings = effectiveBindings({ 'applications.add': 'Mod+W' }, WIN)
        expect(bindings['applications.add']).toBe('Mod+W')
        expect(bindings['tabs.close']).toBeNull()
    })
})

describe('conflicts', () => {
    const bindings = effectiveBindings({}, WIN)

    it('finds the action on the same page holding the key', () => {
        expect(shortcutConflicts(bindings, 'applications.add', 'Mod+W').map((a) => a.id)).toEqual([
            'tabs.close',
        ])
    })

    it('never counts the action itself', () => {
        expect(shortcutConflicts(bindings, 'applications.add', 'Mod+N')).toEqual([])
    })

    it('finds nothing for a free key', () => {
        expect(shortcutConflicts(bindings, 'applications.add', 'Mod+Shift+K')).toEqual([])
    })

    it('ignores an unknown action', () => {
        expect(shortcutConflicts(bindings, 'nope', 'Mod+W')).toEqual([])
    })

    it('lets two pages share a key, but not a page and global', () => {
        expect(scopesConflict('applications', 'applications')).toBe(true)
        expect(scopesConflict('global', 'applications')).toBe(true)
        expect(scopesConflict('applications', 'global')).toBe(true)
        expect(scopesConflict('global', 'global')).toBe(true)
        expect(scopesConflict('applications', 'resumes')).toBe(false)
    })

    it('keeps tab keys apart from both tabbed pages', () => {
        expect(scopesConflict('tabs', 'applications')).toBe(true)
        expect(scopesConflict('resumes', 'tabs')).toBe(true)
        expect(shortcutConflicts(bindings, 'documents.save', 'Mod+W').map((a) => a.id)).toEqual([
            'tabs.close',
        ])
    })
})

describe('changing a binding', () => {
    it('unbinds the action that held the key', () => {
        expect(withBinding({}, 'applications.add', 'Mod+W', WIN)).toEqual({
            'applications.add': 'Mod+W',
            'tabs.close': null,
        })
    })

    it('stores the canonical form', () => {
        expect(withBinding({}, 'applications.add', 'Shift+Ctrl+K', WIN)).toEqual({
            'applications.add': 'Mod+Shift+K',
        })
    })

    it('stores nothing when mapped back to the default', () => {
        const moved = withBinding({}, 'applications.add', 'Mod+Shift+K', WIN)
        expect(withBinding(moved, 'applications.add', 'Ctrl+N', WIN)).toEqual({})
    })

    it('reset drops the override and leaves a taken default unassigned', () => {
        const taken = withBinding({}, 'applications.add', 'Mod+W', WIN)
        const reset = withBinding(taken, 'tabs.close', null, WIN)

        expect(reset).toEqual({ 'applications.add': 'Mod+W' })
        expect(effectiveBindings(reset, WIN)['tabs.close']).toBeNull()
    })

    it('mapping an action to its own taken default takes the key back', () => {
        const taken = withBinding({}, 'applications.add', 'Mod+W', WIN)
        const back = withBinding(taken, 'tabs.close', 'Mod+W', WIN)

        expect(back).toEqual({ 'applications.add': null })
        expect(effectiveBindings(back, WIN)['tabs.close']).toBe('Mod+W')
    })

    it('leaves the overrides alone for an unknown action or an unreadable binding', () => {
        const overrides = { 'applications.add': 'Mod+K' }
        expect(withBinding(overrides, 'nope', 'Mod+J', WIN)).toBe(overrides)
        expect(withBinding(overrides, 'applications.add', 'Mod+Banana', WIN)).toBe(overrides)
    })
})

describe('the action table', () => {
    it('gives every action its own id', () => {
        const ids = SHORTCUT_ACTIONS.map((a) => a.id)
        expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    })

    // Checked on the table itself, so a clash can't hide behind effectiveBindings' unbinding.
    it.each([WIN, MAC])('gives no two actions live at once the same default (mac: %s)', (mac) => {
        const clashes: string[] = []
        SHORTCUT_ACTIONS.forEach((a, i) => {
            for (const b of SHORTCUT_ACTIONS.slice(i + 1)) {
                const binding = defaultBinding(a, mac)
                if (
                    binding &&
                    binding === defaultBinding(b, mac) &&
                    scopesConflict(a.scope, b.scope)
                )
                    clashes.push(`${a.id} / ${b.id}: ${binding}`)
            }
        })
        expect(clashes).toEqual([])
    })

    it('labels every scope', () => {
        for (const label of Object.values(SHORTCUT_SCOPE_LABELS)) expect(label).toMatch(/\S/)
    })

    // The defaults are user-facing (the table in features.md): a change here should be on purpose.
    it('keeps the documented defaults', () => {
        const rows = SHORTCUT_ACTIONS.map(
            (a) =>
                `${a.id} ${a.defaultBinding}` +
                (a.macBinding ? ` (mac ${a.macBinding})` : '') +
                (a.whileTyping ? ' typing' : ''),
        )
        expect(rows).toEqual([
            'navigation.back Alt+ArrowLeft (mac Mod+[)',
            'navigation.forward Alt+ArrowRight (mac Mod+])',
            'edit.undo Mod+Z',
            'edit.redo Mod+Shift+Z',
            'applications.add Mod+N',
            'applications.search Mod+F typing',
            'applications.save Mod+S typing',
            'applications.stepEarlier Mod+Shift+ArrowLeft',
            'applications.stepLater Mod+Shift+ArrowRight',
            'documents.save Mod+S typing',
            'documents.bold Mod+B typing',
            'documents.italic Mod+I typing',
            'documents.link Mod+K typing',
            'tabs.close Mod+W typing',
            'tabs.next Ctrl+PageDown typing',
            'tabs.previous Ctrl+PageUp typing',
            'tabs.recent Ctrl+Tab typing',
            'tabs.recentBack Ctrl+Shift+Tab typing',
            'tabs.moveLeft Ctrl+Shift+PageUp typing',
            'tabs.moveRight Ctrl+Shift+PageDown typing',
            ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(
                (n) => `tabs.goTo${n} Alt+${n} (mac Ctrl+${n}) typing`,
            ),
            'tabs.goToLast Alt+0 (mac Ctrl+0) typing',
            'tabs.focusPane1 Mod+1 typing',
            'tabs.focusPane2 Mod+2 typing',
            'tabs.focusPane3 Mod+3 typing',
        ])
    })
})

describe('normalizing overrides', () => {
    it.each([null, undefined, 'Mod+N', 3, [], [['applications.add', 'Mod+N']]])(
        'reads %j as null',
        (value) => {
            expect(normalizeShortcutOverrides(value)).toBeNull()
        },
    )

    it('reads any value that is not a string or null as null', () => {
        expect(normalizeShortcutOverrides({ 'applications.add': 3 })).toBeNull()
        expect(normalizeShortcutOverrides({ 'applications.add': {} })).toBeNull()
    })

    it('drops unknown actions and unreadable bindings', () => {
        expect(
            normalizeShortcutOverrides({
                'applications.add': 'Ctrl+Shift+N',
                'tabs.close': 'Mod+Banana',
                'removed.action': 'Mod+Q',
            }),
        ).toEqual({ 'applications.add': 'Ctrl+Shift+N' })
    })

    it('keeps null, which unbinds', () => {
        expect(normalizeShortcutOverrides({ 'tabs.next': null })).toEqual({ 'tabs.next': null })
    })
})
