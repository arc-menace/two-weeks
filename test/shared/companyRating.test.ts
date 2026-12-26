// A company's review rating: stored in tenths, typed and shown in stars.
import { describe, expect, it } from 'vitest'
import { formatRating, isValidRating, readRating } from '../../src/shared/companyRating'
import { setLanguage } from '../../src/i18n'

describe('readRating', () => {
    it('reads stars as tenths', () => {
        expect(readRating('3.8')).toBe(38)
        expect(readRating('5')).toBe(50)
        expect(readRating('1.0')).toBe(10)
        expect(readRating(' 4.2 ')).toBe(42)
        expect(readRating('3,8')).toBe(38)
    })

    it('is null when blank', () => {
        expect(readRating('')).toBeNull()
        expect(readRating('   ')).toBeNull()
    })

    it.each(['0.5', '5.1', '3.85', '10', 'abc', '.5', '3.'])('%s is not a rating', (text) => {
        expect(readRating(text)).toBeNaN()
    })
})

describe('formatRating', () => {
    it('shows one decimal place', () => {
        expect(formatRating(35)).toBe('3.5')
        expect(formatRating(40)).toBe('4.0')
    })

    it('writes the decimal as the language does, and reads it back', () => {
        setLanguage('de')
        expect(formatRating(38)).toBe('3,8')
        expect(readRating(formatRating(38))).toBe(38)
        setLanguage(null)
    })
})

describe('isValidRating', () => {
    it('takes whole tenths from 10 to 50', () => {
        expect(isValidRating(10)).toBe(true)
        expect(isValidRating(50)).toBe(true)
        expect(isValidRating(9)).toBe(false)
        expect(isValidRating(51)).toBe(false)
        expect(isValidRating(35.5)).toBe(false)
    })
})
