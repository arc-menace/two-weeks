import { describe, expect, it } from 'vitest'
import { formatPhone, phoneHrefNumber } from '../../src/shared/phone'

describe('phoneHrefNumber', () => {
    it.each([
        ['+1 (555) 123-4567', '+15551234567'],
        ['+44 20 7946 0958', '+442079460958'],
        ['555.123.4567', '5551234567'],
    ])('reduces %j to %j', (phone, target) => {
        expect(phoneHrefNumber(phone)).toBe(target)
    })

    it.each([
        ['+1 (555) 123-4567 x89'],
        ['+1 (555) 123-4567 ext. 89'],
        ['+1 (555) 123-4567 Ext 89'],
        ['+1 (555) 123-4567 #89'],
        ['+1 (555) 123-4567;ext=89'],
        ['+1 (555) 123-4567,89'],
    ])('drops the extension from %j', (phone) => {
        expect(phoneHrefNumber(phone)).toBe('+15551234567')
    })
})

describe('formatPhone', () => {
    it.each([
        ['5551234567', '(555) 123-4567'],
        ['555.123.4567', '(555) 123-4567'],
        ['555-123-4567', '(555) 123-4567'],
        ['15551234567', '+1 (555) 123-4567'],
        ['+1 555 123 4567', '+1 (555) 123-4567'],
        ['  (555)1234567 ', '(555) 123-4567'],
        ['555 123 4567 x89', '(555) 123-4567 ext. 89'],
        ['5551234567 ext. 89', '(555) 123-4567 ext. 89'],
        ['5551234567#89', '(555) 123-4567 ext. 89'],
    ])('formats %j as %j', (phone, formatted) => {
        expect(formatPhone(phone)).toBe(formatted)
    })

    it.each([['+44 20 7946 0958'], ['123'], ['555-CALL-NOW'], ['']])(
        'leaves %j as typed',
        (phone) => {
            expect(formatPhone(phone)).toBe(phone)
        },
    )
})
