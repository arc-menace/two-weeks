// Natural-key ids: what makes two devices create the same row (sc-332).
import { describe, expect, it } from 'vitest'
import {
    applicationContactId,
    journalTagId,
    skillId,
    uuidV5,
    workExperienceReferenceId,
} from '../../../src/db/naturalIds'

describe('uuidV5', () => {
    it('matches the RFC 9562 example', () => {
        // RFC 9562 appendix A.4: the DNS namespace and www.example.com.
        expect(uuidV5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe(
            '2ed6657d-e927-568b-95e1-2665a8aea6a2',
        )
    })

    it('refuses a namespace that is not a uuid', () => {
        expect(() => uuidV5('x', 'not-a-uuid')).toThrow()
    })
})

describe('natural-key ids', () => {
    it('gives a skill the same id however its name is cased or padded', () => {
        expect(skillId(' REACT ')).toBe(skillId('React'))
        expect(skillId('React')).not.toBe(skillId('Vue'))
    })

    it('gives a pair the same id every time, and a different one per table', () => {
        expect(applicationContactId('t', 'c')).toBe(applicationContactId('t', 'c'))
        expect(applicationContactId('t', 'c')).not.toBe(applicationContactId('c', 't'))
        expect(workExperienceReferenceId('t', 'c')).not.toBe(applicationContactId('t', 'c'))
    })

    it('gives a tag the same id per owner however it is cased, and another on another row (sc-334)', () => {
        expect(journalTagId('job', ' REACT ')).toBe(journalTagId('job', 'React'))
        expect(journalTagId('job', 'React')).not.toBe(journalTagId('other', 'React'))
        expect(journalTagId('job', 'React')).not.toBe(skillId('React'))
    })
})
