import { describe, expect, it } from 'vitest'
import {
    APPLICATION_ORIGINS,
    originFromText,
    originLabel,
} from '../../src/shared/applicationTracker'

describe('origins', () => {
    it.each(APPLICATION_ORIGINS.map((o) => o.value))(
        '%s reads back from its own label',
        (value) => {
            expect(originLabel(value)).not.toBe(value)
            expect(originFromText(originLabel(value))).toBe(value)
        },
    )

    it('takes a known origin in any case, by label or value', () => {
        expect(originFromText(' recruiter ')).toBe('recruiter')
        expect(originFromText('ONLINE JOB BOARD')).toBe('jobBoard')
        expect(originFromText('coldemailsent')).toBe('coldEmailSent')
    })

    it("keeps the user's own words, trimmed, and reads them back as typed", () => {
        expect(originFromText('  A sign in the window ')).toBe('A sign in the window')
        expect(originLabel('A sign in the window')).toBe('A sign in the window')
    })

    it('is none when blank', () => {
        expect(originFromText('   ')).toBeNull()
        expect(originLabel(null)).toBe('')
    })
})
