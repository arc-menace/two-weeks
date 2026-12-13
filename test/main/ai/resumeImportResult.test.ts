// The resume import's reply parser (sc-327). The block is untrusted and large,
// so only an unreadable block or a section that isn't a list goes back for a
// fix; a bad item is dropped and counted, and a bad field becomes null. Items
// under a journal ref become updates holding only what they change.
import { describe, expect, it } from 'vitest'
import { resumeJournalOf, type ResumeJournal } from '../../../src/main/ai/resumeImportJournal'
import { parseResumeReply, type ResumeReply } from '../../../src/main/ai/resumeImportResult'
import type {
    Award,
    Certification,
    Company,
    Education,
    JournalEntry,
    User,
    WorkExperience,
} from '../../../src/models'

const block = (body: unknown) => `Here you go.\n<journal>${JSON.stringify(body)}</journal>`

function read(body: unknown, journal?: ResumeJournal): ResumeReply {
    const parsed = parseResumeReply(block(body), journal)
    if ('error' in parsed) throw new Error(parsed.error)
    return parsed.value
}

const NO_UPDATES = {
    experienceUpdates: [],
    highlights: [],
    highlightUpdates: [],
    educationUpdates: [],
    certificationUpdates: [],
    awardUpdates: [],
}

const errorOf = (reply: string) => {
    const parsed = parseResumeReply(reply)
    return 'error' in parsed ? parsed.error : null
}

const job = (overrides: Record<string, unknown> = {}) => ({
    title: 'Engineer',
    companyName: 'Acme',
    startMonth: '2020-01',
    endMonth: '2022-06',
    current: false,
    description: null,
    tags: [],
    highlights: [],
    ...overrides,
})

describe('a readable block', () => {
    it('maps every section', () => {
        const reply = read({
            profile: {
                firstName: 'Jane',
                lastName: 'Doe',
                email: 'jane@example.com',
                phone: '5551234567',
                location: 'Denver, CO',
                links: [{ label: 'GitHub', url: 'https://github.com/jane' }],
            },
            experiences: [
                job({
                    description: '- On call',
                    tags: ['Go'],
                    highlights: [
                        {
                            type: 'Project',
                            title: 'Streaming settlement',
                            startMonth: null,
                            endMonth: null,
                            description: 'Cut delay.',
                            keyMetrics: [{ value: '15 min', label: 'payout delay' }],
                            tags: ['Kafka'],
                        },
                    ],
                }),
            ],
            education: [
                {
                    school: 'CU',
                    degree: 'BS',
                    fieldOfStudy: 'CS',
                    gpa: '3.7',
                    startMonth: '2013-08',
                    endMonth: '2017-05',
                    graduated: true,
                    description: null,
                    tags: [],
                },
            ],
            certifications: [
                {
                    name: 'AWS SA',
                    issuer: 'AWS',
                    credentialId: 'X1',
                    url: 'aws.amazon.com/cert',
                    issuedMonth: '2023-02',
                    expiresMonth: '2026-02',
                    description: null,
                    tags: ['AWS'],
                },
            ],
            awards: [{ name: 'MVP', issuer: 'Acme', receivedMonth: '2021-11', experience: 0 }],
            skills: [{ name: 'Go', years: 5 }],
            notes: '### Languages\n\nSpanish',
        })
        expect(reply).toEqual({
            profile: {
                firstName: 'Jane',
                lastName: 'Doe',
                email: 'jane@example.com',
                phone: '(555) 123-4567',
                location: 'Denver, CO',
                links: [{ label: 'GitHub', url: 'https://github.com/jane' }],
            },
            experiences: [
                {
                    title: 'Engineer',
                    companyName: 'Acme',
                    startMonth: '2020-01',
                    endMonth: '2022-06',
                    current: false,
                    description: '- On call',
                    tags: ['Go'],
                    highlights: [
                        {
                            type: 'project',
                            title: 'Streaming settlement',
                            startMonth: null,
                            endMonth: null,
                            description: 'Cut delay.',
                            keyMetrics: [{ value: '15 min', label: 'payout delay' }],
                            tags: ['Kafka'],
                        },
                    ],
                },
            ],
            education: [
                {
                    school: 'CU',
                    degree: 'BS',
                    fieldOfStudy: 'CS',
                    gpa: '3.7',
                    startMonth: '2013-08',
                    endMonth: '2017-05',
                    graduated: true,
                    description: null,
                    tags: [],
                },
            ],
            certifications: [
                {
                    name: 'AWS SA',
                    issuer: 'AWS',
                    credentialId: 'X1',
                    url: 'aws.amazon.com/cert',
                    issuedMonth: '2023-02',
                    expiresMonth: '2026-02',
                    description: null,
                    tags: ['AWS'],
                },
            ],
            awards: [
                {
                    name: 'MVP',
                    issuer: 'Acme',
                    receivedMonth: '2021-11',
                    experience: 0,
                    workExperienceId: null,
                    description: null,
                    tags: [],
                },
            ],
            skills: [{ name: 'Go', years: 5 }],
            notes: '### Languages\n\nSpanish',
            dropped: 0,
            ...NO_UPDATES,
        })
    })

    it('reads an empty object as nothing found', () => {
        expect(read({})).toEqual({
            profile: {
                firstName: null,
                lastName: null,
                email: null,
                phone: null,
                location: null,
                links: [],
            },
            experiences: [],
            education: [],
            certifications: [],
            awards: [],
            skills: [],
            notes: null,
            dropped: 0,
            ...NO_UPDATES,
        })
    })

    it('reads a block fenced as json', () => {
        const reply = '<journal>\n```json\n{"notes":"Hi"}\n```\n</journal>'
        expect(errorOf(reply)).toBeNull()
    })
})

describe('what goes back for a fix', () => {
    it('a reply with no block', () => {
        expect(errorOf('I could not read it.')).toMatch(/no <journal> block/)
    })

    it('a block that is not JSON', () => {
        expect(errorOf('<journal>{oops</journal>')).toMatch(/not valid JSON/)
    })

    it('a block that is not an object', () => {
        expect(errorOf(block([1, 2]))).toBe('The block must be a JSON object.')
    })

    it.each(['experiences', 'education', 'certifications', 'awards', 'skills'])(
        'a %s section that is not a list',
        (key) => {
            expect(errorOf(block({ [key]: { title: 'x' } }))).toBe(`"${key}" must be a list.`)
        },
    )

    it('not a null section', () => {
        expect(errorOf(block({ experiences: null }))).toBeNull()
    })
})

describe('items that are dropped and counted', () => {
    it('drops items missing the field each one needs', () => {
        const reply = read({
            experiences: [job({ title: ' ' }), job()],
            education: [{ degree: 'BS' }],
            certifications: [{ issuer: 'AWS' }],
            awards: [{ issuer: 'Acme' }],
            skills: [{ years: 3 }, 'Go'],
        })
        expect(reply.experiences).toHaveLength(1)
        expect(reply.education).toEqual([])
        expect(reply.certifications).toEqual([])
        expect(reply.awards).toEqual([])
        expect(reply.skills).toEqual([])
        expect(reply.dropped).toBe(6)
    })

    it('drops a highlight with no title and keeps its job', () => {
        const reply = read({
            experiences: [job({ highlights: [{ type: 'project' }, { title: 'Kept' }] })],
        })
        expect(reply.experiences[0]!.highlights.map((h) => h.title)).toEqual(['Kept'])
        expect(reply.experiences[0]!.highlights[0]!.type).toBe('accomplishment')
        expect(reply.dropped).toBe(1)
    })

    it('caps each list', () => {
        const reply = read({
            experiences: Array.from({ length: 70 }, (_, i) =>
                job({
                    title: `Job ${i}`,
                    highlights: Array.from({ length: 50 }, (_, j) => ({ title: `H${j}` })),
                }),
            ),
            skills: Array.from({ length: 250 }, (_, i) => ({ name: `Skill ${i}` })),
        })
        expect(reply.experiences).toHaveLength(60)
        expect(reply.experiences[0]!.highlights).toHaveLength(40)
        expect(reply.skills).toHaveLength(200)
    })
})

describe('fields that become null', () => {
    it('turns a malformed month into null', () => {
        const reply = read({ experiences: [job({ startMonth: 'Jan 2020', endMonth: '2022-13' })] })
        expect(reply.experiences[0]).toMatchObject({ startMonth: null, endMonth: null })
    })

    it('drops an end before the start, keeping the start as a one-month job', () => {
        const reply = read({ experiences: [job({ startMonth: '2022-01', endMonth: '2021-01' })] })
        expect(reply.experiences[0]).toMatchObject({ startMonth: '2022-01', endMonth: '2022-01' })
    })

    it('clears the end month of a current job', () => {
        const reply = read({ experiences: [job({ current: true, endMonth: '2024-01' })] })
        expect(reply.experiences[0]).toMatchObject({ current: true, endMonth: null })
    })

    it('ends a past job with only a start in that month, since no end reads as current', () => {
        const reply = read({ experiences: [job({ startMonth: '2019-01', endMonth: null })] })
        expect(reply.experiences[0]).toMatchObject({ startMonth: '2019-01', endMonth: '2019-01' })
    })

    it('reads only true as current', () => {
        const reply = read({ experiences: [job({ current: 'yes' })] })
        expect(reply.experiences[0]!.current).toBe(false)
    })

    it('treats education as graduated unless it says false', () => {
        const reply = read({
            education: [{ school: 'A' }, { school: 'B', graduated: false }],
        })
        expect(reply.education.map((e) => e.graduated)).toEqual([true, false])
    })

    it('drops a certification url that is not a web address', () => {
        const reply = read({ certifications: [{ name: 'X', url: 'not a url' }] })
        expect(reply.certifications[0]!.url).toBeNull()
    })

    it('drops a bad tag list and bad metrics, keeping the item', () => {
        const reply = read({
            experiences: [
                job({ tags: 'Go', highlights: [{ title: 'H', keyMetrics: 'fast', tags: [1] }] }),
            ],
        })
        expect(reply.experiences[0]!.tags).toEqual([])
        expect(reply.experiences[0]!.highlights[0]).toMatchObject({ keyMetrics: [], tags: [] })
    })
})

describe('profile', () => {
    it('drops an email that is not an address', () => {
        expect(read({ profile: { email: 'jane at example' } }).profile.email).toBeNull()
    })

    it('drops links that are not web addresses or repeat, and defaults the label', () => {
        const reply = read({
            profile: {
                links: [
                    { label: 'GitHub', url: 'github.com/jane' },
                    { label: 'Again', url: 'GITHUB.com/jane' },
                    { label: 'Bad', url: 'not a link' },
                    'jane.dev',
                    { url: 'linkedin.com/in/jane' },
                ],
            },
        })
        expect(reply.profile.links).toEqual([
            { label: 'GitHub', url: 'github.com/jane' },
            { label: '', url: 'jane.dev' },
            { label: '', url: 'linkedin.com/in/jane' },
        ])
    })

    it('reads a profile that is not an object as empty', () => {
        expect(read({ profile: 'Jane' }).profile.firstName).toBeNull()
    })
})

describe('awards', () => {
    it('keeps the job an award points at when an earlier job is dropped', () => {
        const reply = read({
            experiences: [job({ title: null }), job({ title: 'Kept' })],
            awards: [{ name: 'MVP', experience: 1 }],
        })
        expect(reply.awards[0]!.experience).toBe(0)
    })

    it('points nowhere for an index that is missing, dropped or not a whole number', () => {
        const reply = read({
            experiences: [job({ title: null }), job()],
            awards: [
                { name: 'A', experience: 5 },
                { name: 'B', experience: 0 },
                { name: 'C', experience: 0.5 },
                { name: 'D', experience: '1' },
            ],
        })
        expect(reply.awards.map((a) => a.experience)).toEqual([null, null, null, null])
    })
})

describe('skills', () => {
    it('keeps the first of names that differ only in case, not counting the repeat as dropped', () => {
        const reply = read({ skills: [{ name: 'Go' }, { name: 'go', years: 3 }] })
        expect(reply.skills).toEqual([{ name: 'Go', years: null }])
        expect(reply.dropped).toBe(0)
    })

    it.each([-1, 51, 2.5, '3'])('drops years of %s', (years) => {
        expect(read({ skills: [{ name: 'Go', years }] }).skills[0]!.years).toBeNull()
    })
})

describe('merging into the journal', () => {
    // Only the fields the snapshot reads; the renderer's builders are outside main's project.
    const job = (fields: Partial<WorkExperience>) =>
        ({
            company: null,
            startMonth: '2020-01',
            endMonth: '2022-06',
            description: null,
            tags: [],
            entries: [],
            ...fields,
        }) as WorkExperience
    const journal = () =>
        resumeJournalOf(
            { journalNotes: '### Summary\n\nBuilds payment systems.' } as User,
            [
                job({
                    id: 'job-id',
                    title: 'Engineer',
                    company: { name: 'Acme' } as Company,
                    endMonth: null,
                    description: '- On call',
                    tags: ['Go'],
                    entries: [
                        {
                            id: 'entry-id',
                            title: 'Settlement',
                            type: 'project',
                            startMonth: null,
                            endMonth: null,
                            description: 'Moved it.',
                            keyMetrics: [{ value: '24h', label: 'delay' }],
                            tags: [],
                        } as Partial<JournalEntry> as JournalEntry,
                    ],
                }),
                job({ id: 'other-job', title: 'Intern', startMonth: null, endMonth: null }),
            ],
            [
                {
                    id: 'side-id',
                    workExperienceId: null,
                    title: 'Feed reader',
                    type: 'project',
                    startMonth: '2020-03',
                    endMonth: null,
                    description: 'Maintains it.',
                    keyMetrics: [],
                    tags: ['TypeScript'],
                } as Partial<JournalEntry> as JournalEntry,
            ],
            [
                {
                    id: 'edu-id',
                    school: 'CU',
                    degree: 'BS',
                    fieldOfStudy: null,
                    gpa: null,
                    startMonth: null,
                    endMonth: null,
                    graduated: true,
                    description: null,
                    tags: [],
                } as Partial<Education> as Education,
            ],
            [
                {
                    id: 'cert-id',
                    name: 'AWS SA',
                    issuer: null,
                    credentialId: null,
                    url: null,
                    issuedMonth: null,
                    expiresMonth: null,
                    description: null,
                    tags: [],
                } as Partial<Certification> as Certification,
            ],
            [
                {
                    id: 'award-id',
                    name: 'MVP',
                    workExperienceId: 'job-id',
                    issuer: null,
                    receivedMonth: null,
                    description: null,
                    tags: [],
                } as Partial<Award> as Award,
            ],
        )

    it('sends the journal under refs, never ids', () => {
        const sent = JSON.parse(journal().prompt) as Record<string, unknown>
        expect(sent).toMatchObject({
            experiences: [
                {
                    ref: 'job-1',
                    title: 'Engineer',
                    companyName: 'Acme',
                    current: true,
                    highlights: [{ ref: 'entry-1', title: 'Settlement' }],
                },
                { ref: 'job-2', title: 'Intern', companyName: null },
            ],
            highlights: [{ ref: 'entry-2', title: 'Feed reader', tags: ['TypeScript'] }],
            education: [{ ref: 'edu-1', school: 'CU' }],
            certifications: [{ ref: 'cert-1', name: 'AWS SA' }],
            awards: [{ ref: 'award-1', name: 'MVP', experience: 'job-1' }],
            notes: '### Summary\n\nBuilds payment systems.',
        })
        expect(journal().prompt).not.toContain('job-id')
    })

    it('turns a ref into an update of only the fields that change', () => {
        const reply = read(
            {
                experiences: [
                    {
                        ref: 'job-1',
                        title: 'Renamed',
                        startMonth: '2020-01',
                        endMonth: '2022-12',
                        description: '- On  call\n',
                        tags: ['go', 'Kafka'],
                    },
                ],
            },
            journal(),
        )
        expect(reply.experiences).toEqual([])
        expect(reply.experienceUpdates).toEqual([
            {
                id: 'job-id',
                label: 'Engineer at Acme',
                current: {
                    startMonth: '2020-01',
                    endMonth: null,
                    current: true,
                    description: '- On call',
                    tags: ['Go'],
                },
                changes: { endMonth: '2022-12', current: false, tags: ['Go', 'Kafka'] },
                highlights: [],
                highlightUpdates: [],
            },
        ])
    })

    it('updates a highlight outside any job by ref and adds new ones there', () => {
        const reply = read(
            {
                highlights: [
                    { ref: 'entry-2', tags: ['Go'] },
                    { type: 'project', title: 'Volunteer tutor' },
                ],
            },
            journal(),
        )
        expect(reply.highlightUpdates).toEqual([
            {
                id: 'side-id',
                label: 'Feed reader',
                current: {
                    type: 'project',
                    title: 'Feed reader',
                    startMonth: '2020-03',
                    endMonth: null,
                    description: 'Maintains it.',
                    keyMetrics: [],
                    tags: ['TypeScript'],
                },
                changes: { tags: ['TypeScript', 'Go'] },
            },
        ])
        expect(reply.highlights.map((h) => h.title)).toEqual(['Volunteer tutor'])
        expect(reply.dropped).toBe(0)
    })

    it("drops a job's highlight ref sent outside any job", () => {
        const reply = read({ highlights: [{ ref: 'entry-1', tags: ['Go'] }] }, journal())
        expect(reply.highlightUpdates).toEqual([])
        expect(reply.dropped).toBe(1)
    })

    it('leaves out an update that changes nothing, but an award can still name its job', () => {
        const reply = read(
            {
                experiences: [{ ref: 'job-1', description: '- On call', tags: ['Go'] }],
                awards: [
                    { name: 'Spot award', experience: 0 },
                    { name: 'Hackathon', experience: 'job-2' },
                ],
            },
            journal(),
        )
        expect(reply.experienceUpdates).toEqual([])
        expect(reply.awards.map((a) => [a.experience, a.workExperienceId])).toEqual([
            [null, 'job-id'],
            [null, 'other-job'],
        ])
        expect(reply.dropped).toBe(0)
    })

    it("updates a saved job's highlights by ref and adds new ones", () => {
        const reply = read(
            {
                experiences: [
                    {
                        ref: 'job-1',
                        highlights: [
                            {
                                ref: 'entry-1',
                                keyMetrics: [
                                    { value: '24h', label: 'delay' },
                                    { value: '15 min', label: 'new delay' },
                                ],
                            },
                            { title: 'Mentored new hires' },
                        ],
                    },
                ],
            },
            journal(),
        )
        const update = reply.experienceUpdates[0]!
        expect(update.changes).toEqual({})
        expect(update.highlights.map((h) => h.title)).toEqual(['Mentored new hires'])
        expect(update.highlightUpdates).toEqual([
            expect.objectContaining({
                id: 'entry-id',
                label: 'Settlement',
                changes: {
                    keyMetrics: [
                        { value: '24h', label: 'delay' },
                        { value: '15 min', label: 'new delay' },
                    ],
                },
            }),
        ])
    })

    it("drops an unknown ref, a ref used twice and another job's entry", () => {
        const reply = read(
            {
                experiences: [
                    { ref: 'job-9', description: 'x' },
                    { ref: 'job-2', highlights: [{ ref: 'entry-1', description: 'x' }] },
                    { ref: 'job-2', description: 'again' },
                ],
                education: [{ ref: 'edu-7', gpa: '3.9' }],
            },
            journal(),
        )
        expect(reply.experienceUpdates).toEqual([])
        expect(reply.educationUpdates).toEqual([])
        expect(reply.dropped).toBe(4)
    })

    it('never blanks a field: null or a bad value keeps the saved one', () => {
        const reply = read(
            {
                education: [{ ref: 'edu-1', degree: null, gpa: '3.7', startMonth: 'soon' }],
                certifications: [{ ref: 'cert-1', issuer: 'AWS', url: 'not a link' }],
                awards: [{ ref: 'award-1', description: 'For the launch.' }],
            },
            journal(),
        )
        expect(reply.educationUpdates.map((u) => u.changes)).toEqual([{ gpa: '3.7' }])
        expect(reply.certificationUpdates.map((u) => u.changes)).toEqual([{ issuer: 'AWS' }])
        expect(reply.awardUpdates.map((u) => [u.label, u.changes])).toEqual([
            ['MVP', { description: 'For the launch.' }],
        ])
    })

    it('keeps an update of dates only when the end still follows the start', () => {
        const reply = read({ experiences: [{ ref: 'job-1', endMonth: '2019-01' }] }, journal())
        expect(reply.experienceUpdates).toEqual([])
    })

    it('ends a saved job with no dates in the one month the resume gives', () => {
        const reply = read({ experiences: [{ ref: 'job-2', startMonth: '2018-05' }] }, journal())
        expect(reply.experienceUpdates[0]!.changes).toMatchObject({
            startMonth: '2018-05',
            endMonth: '2018-05',
        })
    })

    it('leaves out and counts notes too long to keep whole, rather than cutting them', () => {
        const reply = read({ notes: 'x'.repeat(100_001) }, journal())
        expect(reply.notes).toBeNull()
        expect(reply.dropped).toBe(1)
    })

    it('drops notes equal to the saved ones, whitespace aside', () => {
        const same = read({ notes: '### Summary\n\nBuilds  payment systems.\n' }, journal())
        expect(same.notes).toBeNull()
        const merged = read(
            { notes: '### Summary\n\nBuilds payment systems.\n\n### Languages\n\nSpanish' },
            journal(),
        )
        expect(merged.notes).toContain('### Languages')
    })
})
