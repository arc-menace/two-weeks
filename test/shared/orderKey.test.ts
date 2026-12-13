// Fractional order keys: the stored position of a timeline step, a status option and a pay item.
import { describe, expect, it } from 'vitest'
import {
    compareKeys,
    firstKeys,
    isOrderKey,
    keyBetween,
    keysInOrder,
} from '../../src/shared/orderKey'

const increasing = (keys: readonly string[]) => keys.every((k, i) => i === 0 || keys[i - 1]! < k)

describe('compareKeys', () => {
    it('compares by code unit, so an upper-case head sorts before a lower-case one', () => {
        expect(['a1', 'Zz', 'a0V', 'a0'].sort(compareKeys)).toEqual(['Zz', 'a0', 'a0V', 'a1'])
        expect(compareKeys('a0', 'a0')).toBe(0)
    })
})

describe('isOrderKey', () => {
    it('accepts the keys it generates', () => {
        const keys = [...firstKeys(3), keyBetween('a0', 'a1'), keyBetween(null, 'a0')]
        expect(keys.every(isOrderKey)).toBe(true)
    })

    it.each([[''], ['0'], ['a00'], ['a'], [0], [null]])('refuses %j', (key) => {
        expect(isOrderKey(key)).toBe(false)
    })
})

describe('keysInOrder', () => {
    it('gives a new list increasing keys', () => {
        const keys = keysInOrder([null, null, null])
        expect(keys).toHaveLength(3)
        expect(increasing(keys)).toBe(true)
    })

    it('keeps keys that are already in order', () => {
        expect(keysInOrder(['a0', 'a1', 'a5'])).toEqual(['a0', 'a1', 'a5'])
    })

    it('puts a new row between its neighbours without touching them', () => {
        const keys = keysInOrder(['a0', null, 'a1'])
        expect([keys[0], keys[2]]).toEqual(['a0', 'a1'])
        expect(increasing(keys)).toBe(true)
    })

    it('rewrites only the row that is out of order', () => {
        const keys = keysInOrder(['a3', 'a0', 'a1', 'a2'])
        expect(keys.slice(1)).toEqual(['a0', 'a1', 'a2'])
        expect(increasing(keys)).toBe(true)
    })

    it('leaves equal keys alone when nothing goes between them', () => {
        expect(keysInOrder(['a0', 'a0', 'a1'])).toEqual(['a0', 'a0', 'a1'])
    })

    it('rekeys the later of two equal keys when a row goes between them', () => {
        const keys = keysInOrder(['a0', null, 'a0', 'a1'])
        expect([keys[0], keys[3]]).toEqual(['a0', 'a1'])
        expect(increasing(keys)).toBe(true)
    })

    it('after any sequence of moves, keys stay strictly increasing and one row changes per move', () => {
        // Seeded, so a failure replays.
        let seed = 331
        const random = (n: number) => {
            seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
            return seed % n
        }
        let keys = firstKeys(8)
        for (let move = 0; move < 500; move++) {
            const from = random(keys.length)
            const to = random(keys.length)
            const current: (string | null)[] = keys.filter((_, i) => i !== from)
            current.splice(to, 0, null)
            const next = keysInOrder(current)
            expect(increasing(next)).toBe(true)
            const kept = keys.filter((_, i) => i !== from)
            expect(next.filter((_, i) => i !== to)).toEqual(kept)
            keys = next
        }
    })
})
