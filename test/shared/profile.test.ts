import { describe, expect, it } from 'vitest'
import { isValidEmail } from '../../src/shared/profile'

describe('isValidEmail', () => {
    it.each([
        ['a@b.co', true],
        ['  a@b.co  ', true],
        ['first.last+tag@sub.example.com', true],
        ['', false],
        ['   ', false],
        ['a@b', false],
        ['@b.co', false],
        ['a@.co', false],
        ['a@b.', false],
        ['a b@c.de', false],
        ['a@b@c.de', false],
        ['plain', false],
    ])('for %j is %s', (value, valid) => {
        expect(isValidEmail(value)).toBe(valid)
    })
})
