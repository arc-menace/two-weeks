// The journal forms edit drafts, not models: '' instead of null, copied arrays,
// months as 'yyyy-mm' strings. These conversions decide what reaches the
// database (blank text must save as null, a blank end month must not silently
// turn a past job into a current one) and what the form's validation allows.
import { describe, expect, it } from 'vitest'
import {
    certificationDraftOf,
    certificationDraftProblem,
    certificationFromDraft,
    educationDraftOf,
    educationDraftProblem,
    educationFromDraft,
    entryChangesFromInterview,
    entryDraftCopy,
    entryDraftFromInterview,
    entryDraftOf,
    entryDraftProblem,
    entryFromDraft,
    experienceDraftFromInterview,
    experienceDraftOf,
    experienceDraftProblem,
    experienceFromDraft,
    interviewContextOf,
    sameDraft,
    type CertificationDraft,
    type EducationDraft,
    type EntryDraft,
    type ExperienceDraft,
} from '../../../src/drafts/journalDraft'
import type { InterviewResultEntry, WorkExperienceInterviewResult } from '../../../src/shared/ai'
import {
    buildCertification,
    buildCompany,
    buildEducation,
    buildJournalEntry,
    buildWorkExperience,
} from '../helpers/models'

const experienceDraft = (overrides: Partial<ExperienceDraft> = {}): ExperienceDraft => ({
    title: 'Engineer',
    companyId: null,
    newCompanyName: '',
    startMonth: '',
    endMonth: '',
    current: false,
    description: '',
    tags: [],
    ...overrides,
})

const entryDraft = (overrides: Partial<EntryDraft> = {}): EntryDraft => ({
    type: 'project',
    title: 'Shipped it',
    startMonth: '',
    endMonth: '',
    description: '',
    keyMetrics: [],
    tags: [],
    ...overrides,
})

describe('experienceDraftOf', () => {
    it('gives a blank, not-current draft for a new experience', () => {
        expect(experienceDraftOf(null)).toEqual({
            title: '',
            companyId: null,
            newCompanyName: '',
            startMonth: '',
            endMonth: '',
            current: false,
            description: '',
            tags: [],
        })
    })

    it('copies an existing experience into form-friendly strings', () => {
        const company = buildCompany()
        const draft = experienceDraftOf(
            buildWorkExperience({
                title: 'Staff Engineer',
                company,
                startMonth: '2020-03',
                endMonth: '2022-06',
                description: 'Did things',
                tags: ['go', 'sql'],
            }),
        )
        expect(draft).toEqual({
            title: 'Staff Engineer',
            companyId: company.id,
            newCompanyName: '',
            startMonth: '2020-03',
            endMonth: '2022-06',
            current: false,
            description: 'Did things',
            tags: ['go', 'sql'],
        })
    })

    it.each([
        ['a start and no end', '2020-03', null, true],
        ['a start and an end', '2020-03', '2022-06', false],
        ['no start and no end', null, null, false],
        ['no start and an end', null, '2022-06', false],
    ])('marks current only when there is %s', (_, startMonth, endMonth, current) => {
        expect(experienceDraftOf(buildWorkExperience({ startMonth, endMonth })).current).toBe(
            current,
        )
    })

    it('copies the tags rather than sharing the array', () => {
        const experience = buildWorkExperience({ tags: ['a'] })
        const draft = experienceDraftOf(experience)
        draft.tags.push('b')
        expect(experience.tags).toEqual(['a'])
    })
})

describe('experienceFromDraft', () => {
    it('trims text and turns blank optional fields into null', () => {
        expect(
            experienceFromDraft(
                experienceDraft({
                    title: '  Engineer  ',
                    startMonth: '  ',
                    endMonth: '',
                    description: '   ',
                }),
            ),
        ).toEqual({
            title: 'Engineer',
            companyId: null,
            startMonth: null,
            endMonth: null,
            description: null,
            tags: [],
        })
    })

    it('keeps the company id and months as typed', () => {
        const result = experienceFromDraft(
            experienceDraft({
                companyId: 'c1',
                startMonth: '2020-03',
                endMonth: '2022-06',
                description: ' Did things ',
            }),
        )
        expect(result).toMatchObject({
            companyId: 'c1',
            startMonth: '2020-03',
            endMonth: '2022-06',
            description: 'Did things',
        })
    })

    it('drops the end month for a current role even if one is still typed', () => {
        const result = experienceFromDraft(
            experienceDraft({ startMonth: '2020-03', endMonth: '2022-06', current: true }),
        )
        expect(result.endMonth).toBeNull()
    })

    it('copies the tags', () => {
        const draft = experienceDraft({ tags: ['a'] })
        const result = experienceFromDraft(draft)
        expect(result.tags).toEqual(['a'])
        expect(result.tags).not.toBe(draft.tags)
    })
})

describe('experienceDraftProblem', () => {
    it.each<[string, Partial<ExperienceDraft>, string | null]>([
        ['accepts a complete past role', { startMonth: '2020-03', endMonth: '2022-06' }, null],
        [
            'accepts equal start and end months',
            { startMonth: '2020-03', endMonth: '2020-03' },
            null,
        ],
        ['accepts a draft with only a title', {}, null],
        ['accepts an end month without a start month', { endMonth: '2022-06' }, null],
        ['accepts a current role', { startMonth: '2020-03', current: true }, null],
        [
            'ignores a stale earlier end month on a current role',
            { startMonth: '2020-03', endMonth: '2019-01', current: true },
            null,
        ],
        ['rejects a blank title', { title: '' }, 'Add a title.'],
        ['rejects a whitespace title', { title: '   ' }, 'Add a title.'],
        [
            'rejects a start month with no end month and not current',
            { startMonth: '2020-03' },
            'Add an end month, or mark this as your current role.',
        ],
        [
            'rejects an end month before the start month',
            { startMonth: '2020-03', endMonth: '2020-02' },
            'The end month is before the start month.',
        ],
        [
            'checks the title before the months',
            { title: '', startMonth: '2020-03' },
            'Add a title.',
        ],
    ])('%s', (_, overrides, problem) => {
        expect(experienceDraftProblem(experienceDraft(overrides))).toBe(problem)
    })
})

describe('interviewContextOf', () => {
    it('tells the interview what has been typed, trimmed, with blanks as null', () => {
        expect(
            interviewContextOf(
                experienceDraft({
                    title: ' Engineer ',
                    startMonth: '2020-03',
                    endMonth: '2022-06',
                    description: ' ',
                    tags: ['go'],
                }),
                'Acme',
            ),
        ).toEqual({
            title: 'Engineer',
            companyName: 'Acme',
            startMonth: '2020-03',
            endMonth: '2022-06',
            current: false,
            description: null,
            tags: ['go'],
        })
    })

    it('reports no end month for a current role and passes a null company through', () => {
        const context = interviewContextOf(
            experienceDraft({ startMonth: '2020-03', endMonth: '2022-06', current: true }),
            null,
        )
        expect(context).toMatchObject({ endMonth: null, current: true, companyName: null })
    })

    it('copies the tags', () => {
        const draft = experienceDraft({ tags: ['a'] })
        expect(interviewContextOf(draft, null).tags).not.toBe(draft.tags)
    })
})

describe('experienceDraftFromInterview', () => {
    const result = (
        experience: Partial<WorkExperienceInterviewResult['experience']> = {},
    ): WorkExperienceInterviewResult => ({
        experience: {
            title: 'Engineer',
            companyName: 'Acme',
            startMonth: '2020-03',
            endMonth: '2022-06',
            current: false,
            description: 'Did things',
            tags: ['go'],
            ...experience,
        },
        entries: [],
        removedEntries: [],
    })

    const picked = (companyId: string | null) => ({ companyId, newCompany: null })

    it('fills the form from the result with the caller-resolved company', () => {
        expect(experienceDraftFromInterview(result(), picked('c9'))).toEqual({
            title: 'Engineer',
            companyId: 'c9',
            newCompanyName: '',
            startMonth: '2020-03',
            endMonth: '2022-06',
            current: false,
            description: 'Did things',
            tags: ['go'],
        })
    })

    it('turns null months and description into empty strings', () => {
        const draft = experienceDraftFromInterview(
            result({ startMonth: null, endMonth: null, description: null, current: true }),
            picked(null),
        )
        expect(draft).toMatchObject({
            companyId: null,
            startMonth: '',
            endMonth: '',
            description: '',
            current: true,
        })
    })

    it('types a company still to be made into the form, for its save to create', () => {
        const draft = experienceDraftFromInterview(result(), {
            companyId: null,
            newCompany: { name: 'Acme' },
        })
        expect(draft).toMatchObject({ companyId: null, newCompanyName: 'Acme' })
    })

    it('copies the tags', () => {
        const input = result()
        const draft = experienceDraftFromInterview(input, picked(null))
        draft.tags.push('x')
        expect(input.experience.tags).toEqual(['go'])
    })
})

describe('entryChangesFromInterview', () => {
    const saved = [
        buildJournalEntry({ id: 'e1', type: 'project', title: 'Billing', tags: ['go'] }),
        buildJournalEntry({ id: 'e2', type: 'project', title: 'Billing again' }),
    ]
    const asResult = (entry: (typeof saved)[number]): InterviewResultEntry => ({
        id: entry.id,
        type: entry.type,
        title: entry.title,
        startMonth: entry.startMonth,
        endMonth: entry.endMonth,
        description: entry.description,
        keyMetrics: entry.keyMetrics,
        tags: entry.tags,
    })
    const result = (
        entries: InterviewResultEntry[],
        removedEntries: WorkExperienceInterviewResult['removedEntries'] = [],
    ): WorkExperienceInterviewResult => ({
        experience: {
            title: 'Engineer',
            companyName: null,
            startMonth: null,
            endMonth: null,
            current: false,
            description: null,
            tags: [],
        },
        entries,
        removedEntries,
    })

    it('makes an entry with no id a new one', () => {
        const { id: _, ...fresh } = asResult(saved[0])
        const changes = entryChangesFromInterview(result([{ ...fresh, title: 'Hiring' }]), saved)
        expect(changes).toMatchObject([{ kind: 'new', draft: { title: 'Hiring' } }])
        expect(changes[0]).not.toHaveProperty('original')
    })

    it('pairs a rewrite with the saved entry it replaces', () => {
        const changes = entryChangesFromInterview(
            result([{ ...asResult(saved[0]), title: 'Moved billing to events' }]),
            saved,
        )
        expect(changes).toMatchObject([
            {
                kind: 'updated',
                original: saved[0],
                draft: { title: 'Moved billing to events', tags: ['go'] },
            },
        ])
    })

    it('drops a rewrite that changes nothing', () => {
        expect(entryChangesFromInterview(result([asResult(saved[0])]), saved)).toEqual([])
    })

    it('lists a suggested removal with its reason, after the rewrites', () => {
        const changes = entryChangesFromInterview(
            result(
                [{ ...asResult(saved[0]), title: 'Billing, merged' }],
                [{ id: 'e2', reason: 'Duplicate of Billing' }],
            ),
            saved,
        )
        expect(changes.map((c) => c.kind)).toEqual(['updated', 'removed'])
        expect(changes[1]).toEqual({
            kind: 'removed',
            original: saved[1],
            reason: 'Duplicate of Billing',
        })
    })

    it('ignores rewrites and removals of entries no longer saved', () => {
        const gone = { ...asResult(saved[0]), id: 'deleted', title: 'Changed' }
        expect(
            entryChangesFromInterview(result([gone], [{ id: 'deleted', reason: null }]), saved),
        ).toEqual([])
    })
})

describe('entryDraftOf', () => {
    it('defaults a new entry to the project type with blank fields', () => {
        expect(entryDraftOf(null)).toEqual({
            type: 'project',
            title: '',
            startMonth: '',
            endMonth: '',
            description: '',
            keyMetrics: [],
            tags: [],
        })
    })

    it('copies an entry, nulls becoming empty strings', () => {
        const draft = entryDraftOf(
            buildJournalEntry({
                type: 'accomplishment',
                title: 'Cut costs',
                startMonth: '2021-01',
                endMonth: null,
                description: null,
                keyMetrics: [{ value: '40%', label: 'saved' }],
                tags: ['aws'],
            }),
        )
        expect(draft).toEqual({
            type: 'accomplishment',
            title: 'Cut costs',
            startMonth: '2021-01',
            endMonth: '',
            description: '',
            keyMetrics: [{ value: '40%', label: 'saved' }],
            tags: ['aws'],
        })
    })

    it('does not share metrics or tags with the entry', () => {
        const entry = buildJournalEntry({ keyMetrics: [{ value: '1', label: 'a' }], tags: ['t'] })
        const draft = entryDraftOf(entry)
        draft.keyMetrics[0].value = '2'
        draft.tags.push('u')
        expect(entry.keyMetrics[0].value).toBe('1')
        expect(entry.tags).toEqual(['t'])
    })
})

describe('entryFromDraft', () => {
    it('trims, nulls blanks and attaches the work experience id', () => {
        expect(
            entryFromDraft(
                entryDraft({
                    type: ' award ',
                    title: ' Won ',
                    startMonth: ' ',
                    endMonth: '',
                    description: '  ',
                }),
                'w1',
            ),
        ).toEqual({
            workExperienceId: 'w1',
            type: 'award',
            title: 'Won',
            startMonth: null,
            endMonth: null,
            description: null,
            keyMetrics: [],
            tags: [],
        })
    })

    it('allows an entry without a work experience', () => {
        expect(entryFromDraft(entryDraft(), null).workExperienceId).toBeNull()
    })

    it('keeps both months when set', () => {
        const result = entryFromDraft(
            entryDraft({ startMonth: '2021-01', endMonth: '2021-05' }),
            null,
        )
        expect(result).toMatchObject({ startMonth: '2021-01', endMonth: '2021-05' })
    })

    it('copies metrics down to plain value/label pairs', () => {
        const metric = { value: '40%', label: 'saved', extra: 'x' } as EntryDraft['keyMetrics'][0]
        const result = entryFromDraft(entryDraft({ keyMetrics: [metric] }), null)
        expect(result.keyMetrics).toEqual([{ value: '40%', label: 'saved' }])
        expect(result.keyMetrics[0]).not.toBe(metric)
    })

    it('copies tags', () => {
        const draft = entryDraft({ tags: ['a'] })
        const tags = entryFromDraft(draft, null).tags
        expect(tags).toEqual(['a'])
        expect(tags).not.toBe(draft.tags)
    })
})

describe('entryDraftCopy', () => {
    it('is equal to the original but shares no nested arrays or objects', () => {
        const original = entryDraft({ keyMetrics: [{ value: '1', label: 'a' }], tags: ['t'] })
        const copy = entryDraftCopy(original)
        expect(copy).toEqual(original)
        copy.keyMetrics[0].value = '2'
        copy.tags.push('u')
        expect(original.keyMetrics[0].value).toBe('1')
        expect(original.tags).toEqual(['t'])
    })
})

describe('entryDraftFromInterview', () => {
    const entry = (overrides: Partial<InterviewResultEntry> = {}): InterviewResultEntry => ({
        type: 'accomplishment',
        title: 'Cut costs',
        startMonth: '2021-01',
        endMonth: '2021-05',
        description: 'Quietly',
        keyMetrics: [{ value: '40%', label: 'saved' }],
        tags: ['aws'],
        ...overrides,
    })

    it('maps every field', () => {
        expect(entryDraftFromInterview(entry())).toEqual({
            type: 'accomplishment',
            title: 'Cut costs',
            startMonth: '2021-01',
            endMonth: '2021-05',
            description: 'Quietly',
            keyMetrics: [{ value: '40%', label: 'saved' }],
            tags: ['aws'],
        })
    })

    it('turns null months and description into empty strings', () => {
        expect(
            entryDraftFromInterview(entry({ startMonth: null, endMonth: null, description: null })),
        ).toMatchObject({ startMonth: '', endMonth: '', description: '' })
    })

    it('does not share metrics or tags with the result', () => {
        const input = entry()
        const draft = entryDraftFromInterview(input)
        draft.keyMetrics[0].value = 'x'
        draft.tags.push('y')
        expect(input.keyMetrics[0].value).toBe('40%')
        expect(input.tags).toEqual(['aws'])
    })
})

describe('entryDraftProblem', () => {
    it.each<[string, Partial<EntryDraft>, string | null]>([
        ['accepts a titled, typed entry', {}, null],
        ['accepts matching months', { startMonth: '2021-01', endMonth: '2021-01' }, null],
        ['accepts a start month alone', { startMonth: '2021-01' }, null],
        ['accepts an end month alone', { endMonth: '2021-01' }, null],
        ['rejects a blank type', { type: ' ' }, 'Pick a type.'],
        ['rejects a blank title', { title: '' }, 'Add a title.'],
        ['rejects a whitespace title', { title: '  ' }, 'Add a title.'],
        [
            'rejects an end month before the start month',
            { startMonth: '2021-05', endMonth: '2021-01' },
            'The end month is before the start month.',
        ],
        ['checks the type before the title', { type: '', title: '' }, 'Pick a type.'],
    ])('%s', (_, overrides, problem) => {
        expect(entryDraftProblem(entryDraft(overrides))).toBe(problem)
    })
})

describe('sameDraft', () => {
    it('is true for structurally equal drafts', () => {
        expect(sameDraft(entryDraft({ tags: ['a'] }), entryDraft({ tags: ['a'] }))).toBe(true)
    })

    it('is false when a field differs', () => {
        expect(sameDraft(entryDraft({ title: 'a' }), entryDraft({ title: 'b' }))).toBe(false)
    })

    it('is order-sensitive for arrays', () => {
        expect(sameDraft({ tags: ['a', 'b'] }, { tags: ['b', 'a'] })).toBe(false)
    })

    it('is order-sensitive for keys, which is why drafts are built in a fixed order', () => {
        expect(sameDraft({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(false)
    })

    it('treats a draft and its copy as the same', () => {
        const draft = entryDraft({ keyMetrics: [{ value: '1', label: 'a' }] })
        expect(sameDraft(draft, entryDraftCopy(draft))).toBe(true)
    })
})

const educationDraft = (overrides: Partial<EducationDraft> = {}): EducationDraft => ({
    school: 'State University',
    degree: '',
    fieldOfStudy: '',
    startMonth: '',
    endMonth: '',
    didNotGraduate: false,
    gpa: '',
    description: '',
    tags: [],
    ...overrides,
})

const certificationDraft = (overrides: Partial<CertificationDraft> = {}): CertificationDraft => ({
    name: 'Certified Thing',
    issuer: '',
    issuedMonth: '',
    expiresMonth: '',
    credentialId: '',
    url: '',
    description: '',
    tags: [],
    ...overrides,
})

describe('educationDraftOf', () => {
    it('starts blank for a new education', () => {
        expect(educationDraftOf(null)).toEqual(educationDraft({ school: '' }))
    })

    it('copies a saved education, showing graduated as its opposite', () => {
        const education = buildEducation({
            school: 'Tech',
            degree: 'BS',
            fieldOfStudy: 'Physics',
            startMonth: '2014-09',
            endMonth: '2018-05',
            graduated: false,
            gpa: '3.6',
            description: 'Honors',
            tags: ['science'],
        })
        expect(educationDraftOf(education)).toEqual({
            school: 'Tech',
            degree: 'BS',
            fieldOfStudy: 'Physics',
            startMonth: '2014-09',
            endMonth: '2018-05',
            didNotGraduate: true,
            gpa: '3.6',
            description: 'Honors',
            tags: ['science'],
        })
    })

    it('shows null columns as blank and a graduate as graduated', () => {
        expect(educationDraftOf(buildEducation())).toEqual(educationDraft())
    })

    it('copies tags, so editing the draft leaves the education alone', () => {
        const education = buildEducation({ tags: ['a'] })
        educationDraftOf(education).tags.push('b')
        expect(education.tags).toEqual(['a'])
    })
})

describe('educationFromDraft', () => {
    it('trims text and saves blanks as null', () => {
        expect(
            educationFromDraft(
                educationDraft({ school: ' Tech ', degree: ' BS ', gpa: ' ', description: '' }),
            ),
        ).toEqual({
            school: 'Tech',
            degree: 'BS',
            fieldOfStudy: null,
            startMonth: null,
            endMonth: null,
            graduated: true,
            gpa: null,
            description: null,
            tags: [],
        })
    })

    it('saves months, gpa and the graduated flag', () => {
        const saved = educationFromDraft(
            educationDraft({
                fieldOfStudy: 'Math',
                startMonth: '2014-09',
                endMonth: '2018-05',
                didNotGraduate: true,
                gpa: '3.9',
                description: 'Notes',
            }),
        )
        expect(saved).toMatchObject({
            fieldOfStudy: 'Math',
            startMonth: '2014-09',
            endMonth: '2018-05',
            graduated: false,
            gpa: '3.9',
            description: 'Notes',
        })
    })

    it('copies tags', () => {
        const draft = educationDraft({ tags: ['a'] })
        const saved = educationFromDraft(draft)
        draft.tags.push('b')
        expect(saved.tags).toEqual(['a'])
    })
})

describe('educationDraftProblem', () => {
    it.each<[string, Partial<EducationDraft>, string | null]>([
        ['needs a school', { school: '' }, 'Add a school.'],
        ['needs more than spaces', { school: '  ' }, 'Add a school.'],
        [
            'rejects an end before the start',
            { startMonth: '2018-05', endMonth: '2018-04' },
            'The end month is before the start month.',
        ],
        ['allows the same month', { startMonth: '2018-05', endMonth: '2018-05' }, null],
        ['allows only a start', { startMonth: '2018-05' }, null],
        ['allows only an end', { endMonth: '2018-05' }, null],
        ['passes a complete draft', {}, null],
    ])('%s', (_, overrides, problem) => {
        expect(educationDraftProblem(educationDraft(overrides))).toBe(problem)
    })
})

describe('certificationDraftOf', () => {
    it('starts blank for a new certification', () => {
        expect(certificationDraftOf(null)).toEqual(certificationDraft({ name: '' }))
    })

    it('copies a saved certification', () => {
        const certification = buildCertification({
            name: 'AWS SA',
            issuer: 'Amazon',
            issuedMonth: '2023-01',
            expiresMonth: '2026-01',
            credentialId: 'ABC-1',
            url: 'https://aws.example/c/1',
            description: 'Pro level',
            tags: ['cloud'],
        })
        expect(certificationDraftOf(certification)).toEqual({
            name: 'AWS SA',
            issuer: 'Amazon',
            issuedMonth: '2023-01',
            expiresMonth: '2026-01',
            credentialId: 'ABC-1',
            url: 'https://aws.example/c/1',
            description: 'Pro level',
            tags: ['cloud'],
        })
    })

    it('shows null columns as blank and copies tags', () => {
        const certification = buildCertification({ tags: ['a'] })
        const draft = certificationDraftOf(certification)
        expect(draft).toEqual(certificationDraft({ tags: ['a'] }))
        draft.tags.push('b')
        expect(certification.tags).toEqual(['a'])
    })
})

describe('certificationFromDraft', () => {
    it('trims text and saves blanks as null', () => {
        expect(certificationFromDraft(certificationDraft({ name: ' AWS ', issuer: ' ' }))).toEqual({
            name: 'AWS',
            issuer: null,
            issuedMonth: null,
            expiresMonth: null,
            credentialId: null,
            url: null,
            description: null,
            tags: [],
        })
    })

    it('saves every filled field', () => {
        const draft = certificationDraft({
            issuer: ' Amazon ',
            issuedMonth: '2023-01',
            expiresMonth: '2026-01',
            credentialId: 'ABC-1',
            url: 'aws.example',
            description: 'Pro',
            tags: ['cloud'],
        })
        const saved = certificationFromDraft(draft)
        draft.tags.push('more')
        expect(saved).toEqual({
            name: 'Certified Thing',
            issuer: 'Amazon',
            issuedMonth: '2023-01',
            expiresMonth: '2026-01',
            credentialId: 'ABC-1',
            url: 'aws.example',
            description: 'Pro',
            tags: ['cloud'],
        })
    })
})

describe('certificationDraftProblem', () => {
    it.each<[string, Partial<CertificationDraft>, string | null]>([
        ['needs a name', { name: ' ' }, 'Add a name.'],
        [
            'rejects an expiry before the issue',
            { issuedMonth: '2023-02', expiresMonth: '2023-01' },
            'The expiry month is before the issue month.',
        ],
        ['allows the same month', { issuedMonth: '2023-02', expiresMonth: '2023-02' }, null],
        ['allows only an issue month', { issuedMonth: '2023-02' }, null],
        ['allows only an expiry month', { expiresMonth: '2023-02' }, null],
        ['rejects a url that is not a site', { url: 'not a url' }, "That url doesn't look right."],
        ['allows a bare domain', { url: 'aws.example' }, null],
        ['allows no url', { url: '  ' }, null],
        ['checks the name first', { name: '', url: 'not a url' }, 'Add a name.'],
        [
            'checks the months before the url',
            { issuedMonth: '2023-02', expiresMonth: '2023-01', url: 'nope' },
            'The expiry month is before the issue month.',
        ],
    ])('%s', (_, overrides, problem) => {
        expect(certificationDraftProblem(certificationDraft(overrides))).toBe(problem)
    })
})
