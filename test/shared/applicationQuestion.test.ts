import { describe, expect, it } from 'vitest'
import {
    characterCount,
    charactersOver,
    countAgainstLimit,
    isValidCharacterLimit,
} from '../../src/shared/applicationQuestion'

describe('characterCount', () => {
    it('counts spaces and line breaks', () => {
        expect(characterCount('a b\nc')).toBe(5)
    })

    // Matches the browser's maxlength, which is what most forms enforce.
    it('counts in UTF-16 units, so an emoji is two', () => {
        expect(characterCount('🐤')).toBe(2)
    })
})

describe('charactersOver', () => {
    it('is 0 with no limit, at the limit or under it', () => {
        expect(charactersOver('x'.repeat(900), null)).toBe(0)
        expect(charactersOver('abc', 3)).toBe(0)
        expect(charactersOver('ab', 3)).toBe(0)
    })

    it('is how far past the limit the text runs', () => {
        expect(charactersOver('abcde', 3)).toBe(2)
    })
})

describe('countAgainstLimit', () => {
    it('reads the count alone with no limit', () => {
        expect(countAgainstLimit('abc', null)).toBe('3')
    })

    it('reads the count against the limit, tight when asked', () => {
        expect(countAgainstLimit('abc', 1500)).toBe(`3 / ${(1500).toLocaleString()}`)
        expect(countAgainstLimit('abc', 500, true)).toBe('3/500')
    })
})

describe('isValidCharacterLimit', () => {
    it.each([1, 500, 50_000])('accepts %s', (value) => {
        expect(isValidCharacterLimit(value)).toBe(true)
    })

    it.each([0, -1, 50_001, 2.5, Number.NaN, '500', null])('refuses %s', (value) => {
        expect(isValidCharacterLimit(value)).toBe(false)
    })
})
