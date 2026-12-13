// The journal's Profile form: blank text saves as null, links with no url are
// dropped, a save writes only what was edited, and the checks run email first, then links.
import { describe, expect, it } from 'vitest'
import {
    profileChanges,
    profileDraftOf,
    profileDraftProblem,
    profileFromDraft,
    type ProfileDraft,
} from '../../../src/drafts/profileDraft'
import { buildUser } from '../helpers/models'

const draft = (overrides: Partial<ProfileDraft> = {}): ProfileDraft => ({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    location: '',
    links: [],
    ...overrides,
})

describe('profileDraftOf', () => {
    it('starts blank with no user', () => {
        expect(profileDraftOf(null)).toEqual(draft())
    })

    it("copies the user's details, showing nulls as blank", () => {
        const user = buildUser({
            firstName: 'Ada',
            lastName: null,
            email: 'ada@example.com',
            phone: '555-0100',
            location: 'London',
            links: [{ label: 'Site', url: 'ada.example' }],
        })
        expect(profileDraftOf(user)).toEqual({
            firstName: 'Ada',
            lastName: '',
            email: 'ada@example.com',
            phone: '555-0100',
            location: 'London',
            links: [{ label: 'Site', url: 'ada.example' }],
        })
    })

    it('copies links, so editing one leaves the user alone', () => {
        const user = buildUser({ links: [{ label: 'Site', url: 'ada.example' }] })
        profileDraftOf(user).links[0].url = 'changed.example'
        expect(user.links[0].url).toBe('ada.example')
    })
})

describe('profileFromDraft', () => {
    it('trims fields and saves blanks as null', () => {
        expect(
            profileFromDraft(
                draft({ firstName: ' Ada ', lastName: ' ', email: ' a@b.co ', location: 'X' }),
            ),
        ).toEqual({
            firstName: 'Ada',
            lastName: null,
            email: 'a@b.co',
            phone: null,
            location: 'X',
            links: [],
        })
    })

    it('saves the phone', () => {
        expect(profileFromDraft(draft({ phone: ' 555 ' })).phone).toBe('555')
    })

    it('drops links with no url and trims the rest', () => {
        const links = [
            { label: ' Site ', url: ' ada.example ' },
            { label: 'Empty', url: '  ' },
            { label: '', url: 'gh.example/ada' },
        ]
        expect(profileFromDraft(draft({ links })).links).toEqual([
            { label: 'Site', url: 'ada.example' },
            { label: '', url: 'gh.example/ada' },
        ])
    })
})

describe('profileDraftProblem', () => {
    it.each<[string, Partial<ProfileDraft>, string | null]>([
        ['passes a blank draft', {}, null],
        ['treats a whitespace email as blank', { email: '  ' }, null],
        ['passes a good email', { email: ' ada@example.com ' }, null],
        ['rejects a bad email', { email: 'ada@' }, "That doesn't look like an email."],
        [
            'needs a url on a named link',
            { links: [{ label: 'Site', url: ' ' }] },
            'Add a url to each named link.',
        ],
        [
            'rejects a link that is not a site',
            { links: [{ label: '', url: 'not a site' }] },
            "A link doesn't look like a web address.",
        ],
        ['ignores an empty link row', { links: [{ label: ' ', url: '' }] }, null],
        ['treats a whitespace url as blank', { links: [{ label: '', url: '  ' }] }, null],
        ['passes a good link', { links: [{ label: 'Site', url: 'ada.example' }] }, null],
        [
            'checks the email first',
            { email: 'nope', links: [{ label: 'Site', url: '' }] },
            "That doesn't look like an email.",
        ],
        [
            'checks for missing urls before bad ones',
            {
                links: [
                    { label: '', url: 'not a site' },
                    { label: 'Site', url: '' },
                ],
            },
            'Add a url to each named link.',
        ],
    ])('%s', (_, overrides, problem) => {
        expect(profileDraftProblem(draft(overrides))).toBe(problem)
    })
})

// sc-537, sc-652: a save sends only what the form changed, so a column changed elsewhere meanwhile
// (the CLI, an undo of a resume import) survives.
describe('profileChanges', () => {
    it('holds only the columns the edit changed, as they save', () => {
        const start = draft({
            firstName: 'Ada',
            phone: '555',
            links: [{ label: '', url: 'a.dev' }],
        })
        const edited = { ...start, firstName: ' Grace ', links: [{ label: '', url: 'b.dev' }] }
        expect(profileChanges(start, edited)).toEqual({
            firstName: 'Grace',
            links: [{ label: '', url: 'b.dev' }],
        })
    })

    it('is empty when nothing that saves changed', () => {
        const start = draft({ firstName: 'Ada' })
        expect(profileChanges(start, { ...start, firstName: 'Ada  ' })).toEqual({})
    })

    it('saves an edited link list whole', () => {
        const base = draft({ links: [{ label: 'Site', url: 'ada.dev' }] })
        const links = [...base.links, { label: '', url: 'blog.dev' }]
        expect(profileChanges(base, { ...base, links })).toEqual({ links })
    })

    it('saves nothing for an untouched form', () => {
        const base = draft({ firstName: 'Ada', links: [{ label: '', url: 'ada.dev' }] })
        expect(profileChanges(base, structuredClone(base))).toEqual({})
    })
})
