// The work search activity dialog's draft (sc-499): what it opens on and what a save writes.
import { describe, expect, it } from 'vitest'
import {
    activityDraftFields,
    activityDraftOf,
    activityDraftProblem,
    newActivityDraft,
    type JobSearchActivityDraft,
} from '../../../src/drafts/jobSearchActivityDraft'
import type { JobSearchActivity } from '../../../src/models'

const draft = (patch: Partial<JobSearchActivityDraft> = {}): JobSearchActivityDraft => ({
    ...newActivityDraft(new Date(2026, 10, 4, 21, 30)),
    name: 'Indeed',
    ...patch,
})

describe('newActivityDraft', () => {
    // covers HOME-50
    it('opens on a job board activity dated on the given local day, the rest blank', () => {
        expect(newActivityDraft(new Date(2026, 10, 4, 23, 45))).toEqual({
            kind: 'jobBoard',
            name: '',
            eventDate: '2026-11-04',
            location: '',
            contact: '',
            contactMethod: '',
            notes: '',
        })
    })
})

describe('activityDraftProblem', () => {
    // covers HOME-50
    it('asks for a name, then a date', () => {
        expect(activityDraftProblem(draft({ name: '  ', eventDate: '' }))).toBe('Give it a name.')
        expect(activityDraftProblem(draft({ eventDate: '' }))).toBe('Give it a date.')
        expect(activityDraftProblem(draft())).toBeNull()
    })
})

describe('activityDraftFields', () => {
    it('reads the date as local midnight, trims the text and reads blanks as none', () => {
        expect(
            activityDraftFields(
                draft({
                    name: ' Indeed ',
                    location: '  ',
                    contact: ' Pat Lee ',
                    contactMethod: '',
                    notes: '',
                }),
            ),
        ).toEqual({
            kind: 'jobBoard',
            name: 'Indeed',
            eventDate: new Date(2026, 10, 4),
            location: null,
            contact: 'Pat Lee',
            contactMethod: null,
            notes: null,
        })
    })

    it('round-trips an activity through the draft', () => {
        const activity: JobSearchActivity = {
            id: 'a1',
            objectCreated: new Date(2026, 0, 1),
            objectUpdated: null,
            objectDeleted: null,
            jobSearchId: 'search',
            kind: 'workshop',
            name: 'Resume workshop',
            eventDate: new Date(2026, 10, 5),
            location: 'https://example.org/workshop',
            contact: 'Confirmation 4417',
            contactMethod: 'online',
            notes: 'Rewrote my summary',
        }
        const {
            id: _id,
            objectCreated: _created,
            objectUpdated: _updated,
            objectDeleted: _deleted,
            jobSearchId: _search,
            ...fields
        } = activity
        expect(activityDraftFields(activityDraftOf(activity))).toEqual(fields)
    })
})
