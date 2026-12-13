// The one door to localStorage: parse-checked reads, JSON writes, and refs that write back.
import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { persisted, readStored, writeStored } from '../../../src/composables/persisted'

const asNumber = (stored: unknown) => (typeof stored === 'number' ? stored : -1)

const denyStorage = (method: 'getItem' | 'setItem') =>
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('denied')
    })

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('readStored', () => {
    it('hands parse the stored JSON', () => {
        localStorage.setItem('k', '{"a":[1,"b"]}')
        const parse = vi.fn(() => 'parsed')
        expect(readStored('k', parse)).toBe('parsed')
        expect(parse).toHaveBeenCalledWith({ a: [1, 'b'] })
    })

    it('hands parse null for a missing key', () => {
        expect(readStored('k', (stored) => stored)).toBeNull()
    })

    it('hands parse null for corrupt JSON', () => {
        localStorage.setItem('k', '{oops')
        expect(readStored('k', asNumber)).toBe(-1)
    })

    it('hands parse null when storage is unavailable', () => {
        denyStorage('getItem')
        expect(readStored('k', (stored) => stored)).toBeNull()
    })

    // The sidebar and dev features stored bare "true"/"false" before this helper.
    it.each([
        ['true', true],
        ['false', false],
    ])('reads a bare %s as a boolean', (raw, value) => {
        localStorage.setItem('k', raw)
        expect(readStored('k', (stored) => stored)).toBe(value)
    })
})

describe('writeStored', () => {
    it('writes JSON that readStored reads back', () => {
        writeStored('k', { a: 1 })
        expect(localStorage.getItem('k')).toBe('{"a":1}')
        expect(readStored('k', (stored) => stored)).toEqual({ a: 1 })
    })

    it('does not throw when storage is unavailable', () => {
        denyStorage('setItem')
        expect(() => writeStored('k', 1)).not.toThrow()
    })
})

describe('persisted', () => {
    it('starts from the parsed stored value', () => {
        localStorage.setItem('k', '7')
        expect(persisted('k', asNumber).value).toBe(7)
    })

    it('starts from the fallback with nothing valid stored', () => {
        localStorage.setItem('k', '"seven"')
        expect(persisted('k', asNumber).value).toBe(-1)
    })

    it('writes a new value at once, with no tick', () => {
        const value = persisted('k', asNumber)
        value.value = 3
        expect(localStorage.getItem('k')).toBe('3')
    })

    it('writes a nested change at once', () => {
        const value = persisted('k', () => ({ list: [] as string[] }))
        value.value.list.push('a')
        expect(localStorage.getItem('k')).toBe('{"list":["a"]}')
    })

    it('keeps saving after the scope that created it stops', () => {
        const scope = effectScope()
        const value = scope.run(() => persisted('k', asNumber))!
        scope.stop()
        value.value = 4
        expect(localStorage.getItem('k')).toBe('4')
    })

    it('keeps the value in memory when storage is unavailable', () => {
        denyStorage('getItem')
        denyStorage('setItem')
        const value = persisted('k', asNumber)
        value.value = 5
        expect(value.value).toBe(5)
    })
})
