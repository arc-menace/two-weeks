// The kit's shared arrow-key model for one-Tab-stop rows (tabs, radio groups, swatches).
import { afterEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { rovingIndex, useRovingRadio } from '../../../src/composables/rovingFocus'

describe('rovingIndex', () => {
    it.each([
        ['ArrowRight', 1, 2],
        ['ArrowRight', 2, 0],
        ['ArrowLeft', 0, 2],
        ['ArrowDown', 0, 1],
        ['ArrowUp', 1, 0],
        ['Home', 2, 0],
        ['End', 0, 2],
    ])('moves %s from %i to %i, wrapping', (key, from, to) => {
        expect(rovingIndex(key, from, 3)).toBe(to)
    })

    it('leaves Up and Down to the page for a horizontal row', () => {
        expect(rovingIndex('ArrowDown', 0, 3, 'horizontal')).toBeNull()
        expect(rovingIndex('ArrowUp', 0, 3, 'horizontal')).toBeNull()
    })

    it('ignores other keys and an empty row', () => {
        expect(rovingIndex('Enter', 0, 3)).toBeNull()
        expect(rovingIndex('ArrowRight', 0, 0)).toBeNull()
    })
})

describe('useRovingRadio', () => {
    afterEach(() => document.body.replaceChildren())

    /** A group of radios over `values`, wired as the kit's components wire it. */
    function group(values: readonly (string | null)[], checked: string | null) {
        const model = ref(checked)
        const { tabStop, onKey } = useRovingRadio(
            () => values,
            () => model.value,
            (value) => (model.value = value),
        )
        const radios = values.map(() => document.createElement('button'))
        radios.forEach((r) => r.addEventListener('keydown', onKey))
        const root = document.createElement('div')
        root.append(...radios)
        document.body.append(root)
        return { model, tabStop, radios }
    }

    const press = (target: HTMLElement, key: string, init: KeyboardEventInit = {}) =>
        target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }))

    it('puts the Tab stop on the checked option, or the first when none is', () => {
        expect(group(['a', 'b', null], null).tabStop.value).toBe(2)
        expect(group(['a', 'b'], 'off the list').tabStop.value).toBe(0)
    })

    it('moves the check with the focus, wrapping', () => {
        const { model, tabStop, radios } = group(['a', 'b', 'c'], 'a')

        press(radios[0], 'ArrowLeft')

        expect(model.value).toBe('c')
        expect(tabStop.value).toBe(2)
        expect(document.activeElement).toBe(radios[2])
    })

    it('leaves a modified arrow and any other key alone', () => {
        const { model, radios } = group(['a', 'b'], 'a')

        press(radios[0], 'ArrowRight', { ctrlKey: true })
        press(radios[0], 'Enter')

        expect(model.value).toBe('a')
    })
})
