// The resume import's review (sc-327): what starts checked beside the journal,
// how updates to saved items show as field changes, and the save that writes only
// checked rows, matches or creates companies, carries on past a failure and
// undoes as one.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { redo, resetUndo, setUndoScope, undo } from '../../../src/composables/undo'
import {
    checkedCount,
    reviewOf,
    saveResumeImport,
    type ResumeReview,
} from '../../../src/composables/resumeImport'
import type { Company, User } from '../../../src/models'
import type {
    ResumeEducationFields,
    ResumeExperienceFields,
    ResumeExperienceUpdate,
    ResumeExperienceProposal,
    ResumeHighlightFields,
    ResumeImportProposal,
} from '../../../src/shared/resumeImport'
import { useCompanyStore } from '../../../src/store/companies'
import { useJournalStore } from '../../../src/store/journal'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, type FakeApi, savedUserPatch } from '../helpers/api'
import {
    buildAward,
    buildCertification,
    buildCompany,
    buildEducation,
    buildJournalEntry,
    buildSkill,
    buildUser,
    buildWorkExperience,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let release: () => void
let companies: Company[]

beforeEach(() => {
    api = fakeApi()
    resetUndo()
    release = setUndoScope(() => 'journal')
    companies = []
    let next = 0
    const id = (kind: string) => `${kind}-${++next}`
    api.getAllCompanies.mockImplementation(() => Promise.resolve([...companies]))
    api.getCompany.mockImplementation((companyId) =>
        Promise.resolve(companies.find((c) => c.id === companyId) ?? null),
    )
    api.createCompany.mockImplementation((input) => {
        const company = buildCompany({ id: id('company'), name: input.name })
        companies.push(company)
        return Promise.resolve(company.id)
    })
    api.deleteCompany.mockResolvedValue({ moved: [] } as never)
    api.createWorkExperience.mockImplementation(() => Promise.resolve(id('job')))
    api.getWorkExperience.mockImplementation((jobId) =>
        Promise.resolve(buildWorkExperience({ id: jobId })),
    )
    api.deleteWorkExperience.mockResolvedValue(true)
    api.createJournalEntry.mockImplementation(() => Promise.resolve(id('entry')))
    api.deleteJournalEntry.mockResolvedValue(true)
    api.getJournalEntryTypes.mockResolvedValue([])
    api.getStandaloneJournalEntries.mockResolvedValue([])
    for (const kind of ['Education', 'Certification', 'Award', 'Skill'] as const) {
        api[`create${kind}`].mockImplementation(() => Promise.resolve(id(kind)))
        api[`delete${kind}`].mockResolvedValue(true)
    }
    api.getAllEducation.mockResolvedValue([])
    api.getAllCertifications.mockResolvedValue([])
    api.getAllAwards.mockResolvedValue([])
    api.getAllSkills.mockResolvedValue([])
    api.updateUser.mockImplementation(savedUserPatch)
    // An update returns the written row; the input stands in for it.
    api.updateWorkExperience.mockImplementation((input) => Promise.resolve(input as never))
    api.updateJournalEntry.mockImplementation((input) => Promise.resolve(input as never))
    api.updateEducation.mockImplementation((input) => Promise.resolve(input as never))
    api.updateCertification.mockImplementation((input) => Promise.resolve(input as never))
    api.updateAward.mockImplementation((input) => Promise.resolve(input as never))
})
afterEach(() => release())

const job = (overrides: Partial<ResumeExperienceProposal> = {}): ResumeExperienceProposal => ({
    title: 'Engineer',
    companyName: 'Acme',
    startMonth: '2020-01',
    endMonth: null,
    current: true,
    description: null,
    tags: [],
    highlights: [],
    ...overrides,
})

const highlight = (title: string) => ({
    type: 'accomplishment',
    title,
    startMonth: null,
    endMonth: null,
    description: null,
    keyMetrics: [],
    tags: [],
})

function proposal(overrides: Partial<ResumeImportProposal> = {}): ResumeImportProposal {
    return {
        profile: {
            firstName: null,
            lastName: null,
            email: null,
            phone: null,
            location: null,
            links: [],
        },
        experiences: [],
        experienceUpdates: [],
        highlights: [],
        highlightUpdates: [],
        education: [],
        educationUpdates: [],
        certifications: [],
        certificationUpdates: [],
        awards: [],
        awardUpdates: [],
        skills: [],
        notes: null,
        dropped: 0,
        usage: null,
        ...overrides,
    }
}

const education = (school: string, degree: string | null = null) => ({
    school,
    degree,
    fieldOfStudy: null,
    gpa: null,
    startMonth: null,
    endMonth: null,
    graduated: true,
    description: null,
    tags: [],
})

const certification = (name: string) => ({
    name,
    issuer: null,
    credentialId: null,
    url: null,
    issuedMonth: null,
    expiresMonth: null,
    description: null,
    tags: [],
})

const award = (
    name: string,
    experience: number | null = null,
    workExperienceId: string | null = null,
) => ({
    name,
    issuer: null,
    receivedMonth: null,
    experience,
    workExperienceId,
    description: null,
    tags: [],
})

const savedJobFields: ResumeExperienceFields = {
    startMonth: '2020-01',
    endMonth: null,
    current: true,
    description: '- On call',
    tags: ['Go'],
}

const jobUpdate = (
    changes: Partial<ResumeExperienceFields>,
    more: Partial<ResumeExperienceUpdate> = {},
): ResumeExperienceUpdate => ({
    id: 'saved',
    label: 'Engineer at Acme',
    current: savedJobFields,
    changes,
    highlights: [],
    highlightUpdates: [],
    ...more,
})

const savedEntryFields: ResumeHighlightFields = {
    type: 'project',
    title: 'Settlement',
    startMonth: null,
    endMonth: null,
    description: 'Moved it.',
    keyMetrics: [],
    tags: [],
}

const savedEducationFields: ResumeEducationFields = {
    degree: 'BS',
    fieldOfStudy: null,
    gpa: null,
    startMonth: null,
    endMonth: null,
    graduated: true,
    description: null,
    tags: [],
}

/** The journal's own job and entry that the updates above point at. */
function savedJob() {
    useJournalStore().workExperiences = [
        buildWorkExperience({
            id: 'saved',
            title: 'Engineer',
            company: buildCompany({ id: 'acme', name: 'Acme' }),
            startMonth: '2020-01',
            endMonth: null,
            description: '- On call',
            tags: ['Go'],
            entries: [
                buildJournalEntry({
                    id: 'entry-saved',
                    workExperienceId: 'saved',
                    title: 'Settlement',
                    description: 'Moved it.',
                }),
            ],
        }),
    ]
}

function review(p: ResumeImportProposal, user: User | null = buildUser()) {
    return reviewOf(p, user, useJournalStore())
}

const checks = (rows: { checked: boolean }[]) => rows.map((r) => r.checked)

describe('reviewOf: what is already in the journal', () => {
    it('unchecks a job with the same title and company, ignoring case and legal suffixes', () => {
        const acme = buildCompany({ name: 'Acme, Inc.' })
        useJournalStore().workExperiences = [
            buildWorkExperience({ id: 'saved', title: 'engineer', company: acme }),
        ]
        const r = review(
            proposal({
                experiences: [job(), job({ title: 'Lead' }), job({ companyName: 'Initech' })],
            }),
        )
        expect(checks(r.experiences)).toEqual([false, true, true])
        expect(r.experiences.map((e) => e.matchId)).toEqual(['saved', null, null])
    })

    it('matches a job with no company only to a saved job with none', () => {
        useJournalStore().workExperiences = [
            buildWorkExperience({ title: 'Engineer', company: null }),
        ]
        const r = review(proposal({ experiences: [job({ companyName: null }), job()] }))
        expect(checks(r.experiences)).toEqual([false, true])
    })

    it('checks every highlight, even under a duplicate job', () => {
        useJournalStore().workExperiences = [
            buildWorkExperience({ title: 'Engineer', company: buildCompany({ name: 'Acme' }) }),
        ]
        const r = review(proposal({ experiences: [job({ highlights: [highlight('A')] })] }))
        expect(checks(r.experiences[0].highlights)).toEqual([true])
    })

    it('unchecks a highlight outside any job with the title of a saved one there', () => {
        useJournalStore().standaloneEntries = [
            buildJournalEntry({ workExperienceId: null, title: 'Feed reader' }),
        ]
        const r = review(proposal({ highlights: [highlight('feed reader'), highlight('Tutor')] }))
        expect(checks(r.highlights)).toEqual([false, true])
    })

    it('unchecks education at the same school with the same or a missing degree', () => {
        useJournalStore().education = [buildEducation({ school: 'CU Boulder', degree: 'BS' })]
        const r = review(
            proposal({
                education: [
                    education('cu boulder', 'bs'),
                    education('CU Boulder'),
                    education('CU Boulder', 'MS'),
                    education('MIT', 'BS'),
                ],
            }),
        )
        expect(checks(r.education)).toEqual([false, false, true, true])
    })

    it('unchecks certifications and awards with the same name', () => {
        const journal = useJournalStore()
        journal.certifications = [buildCertification({ name: 'AWS SA' })]
        journal.awards = [buildAward({ name: 'MVP' })]
        const r = review(
            proposal({
                certifications: [certification('aws sa'), certification('CKA')],
                awards: [award('mvp'), award('Hackathon')],
            }),
        )
        expect(checks(r.certifications)).toEqual([false, true])
        expect(checks(r.awards)).toEqual([false, true])
        expect(r.awards[0].duplicate).toBe(true)
    })

    it('keeps a skill only tagged so far when the resume gives its years', () => {
        useJournalStore().workExperiences = [buildWorkExperience({ tags: ['Go', 'Rust'] })]
        const r = review(
            proposal({
                skills: [
                    { name: 'go', years: 5 },
                    { name: 'Rust', years: null },
                ],
            }),
        )
        expect(r.skills.map((s) => s.item.name)).toEqual(['go'])
    })

    it('leaves out skills the journal already lists, ignoring case', () => {
        useJournalStore().skills = [buildSkill({ name: 'TypeScript' })]
        const r = review(
            proposal({
                skills: [
                    { name: 'typescript', years: 3 },
                    { name: 'Go', years: null },
                ],
            }),
        )
        expect(r.skills.map((s) => s.item.name)).toEqual(['Go'])
    })
})

describe('reviewOf: profile', () => {
    const withProfile = (fields: Partial<ResumeImportProposal['profile']>) =>
        proposal({ profile: { ...proposal().profile, ...fields } })

    it('checks a field the user left blank and unchecks one that would replace a value', () => {
        const user = buildUser({ firstName: null, lastName: 'Smith', location: null })
        const r = review(withProfile({ firstName: 'Jane', lastName: 'Doe' }), user)
        expect(r.profile.map((p) => [p.field, p.checked, p.current])).toEqual([
            ['firstName', true, null],
            ['lastName', false, 'Smith'],
        ])
    })

    it('leaves out a field equal to the saved one, ignoring case and spaces', () => {
        const user = buildUser({ email: 'jane@example.com' })
        expect(review(withProfile({ email: ' JANE@example.com ' }), user).profile).toEqual([])
    })

    it('leaves out links already on the profile, ignoring scheme, www and a trailing slash', () => {
        const user = buildUser({
            links: [{ label: 'GitHub', url: 'https://www.github.com/jane/' }],
        })
        const r = review(
            withProfile({
                links: [
                    { label: 'GitHub', url: 'github.com/jane' },
                    { label: 'Site', url: 'jane.dev' },
                ],
            }),
            user,
        )
        expect(r.links.map((l) => l.item.url)).toEqual(['jane.dev'])
    })
})

describe('reviewOf: updates to saved items', () => {
    it('shows each changed field group as now and after, all checked', () => {
        const r = review(
            proposal({
                experienceUpdates: [
                    jobUpdate({
                        endMonth: '2022-12',
                        current: false,
                        description: '- On call\n- Ran the release',
                        tags: ['Go', 'Kafka'],
                    }),
                ],
            }),
        )
        expect(r.experienceUpdates[0].changes).toEqual([
            {
                label: 'Dates',
                fields: ['startMonth', 'endMonth', 'current'],
                current: 'Jan 2020 – Present',
                value: 'Jan 2020 – Dec 2022',
                diff: false,
                removes: false,
                checked: true,
            },
            {
                label: 'Description',
                fields: ['description'],
                current: '- On call',
                value: '- On call\n- Ran the release',
                diff: true,
                removes: false,
                checked: true,
            },
            {
                label: 'New tags',
                fields: ['tags'],
                current: null,
                value: 'Kafka',
                diff: false,
                removes: false,
                checked: true,
            },
        ])
    })

    it("unchecks a new highlight on a saved job that matches one of the job's entries", () => {
        savedJob()
        const r = review(
            proposal({
                experienceUpdates: [
                    jobUpdate({}, { highlights: [highlight('settlement'), highlight('New')] }),
                ],
            }),
        )
        expect(checks(r.experienceUpdates[0].highlights)).toEqual([false, true])
    })

    it('shows the saved notes beside the merged ones', () => {
        const r = review(
            proposal({ notes: 'Mine.\n\nMore' }),
            buildUser({ journalNotes: ' Mine. ' }),
        )
        expect(r.notes).toEqual({
            current: 'Mine.',
            value: 'Mine.\n\nMore',
            removes: false,
            checked: true,
        })
    })

    it('starts unchecked a description or notes change that drops saved text', () => {
        const r = review(
            proposal({
                experienceUpdates: [jobUpdate({ description: '- Paged' })],
                notes: 'Something else entirely',
            }),
            buildUser({ journalNotes: 'Mine.' }),
        )
        expect(r.experienceUpdates[0].changes[0]).toMatchObject({ removes: true, checked: false })
        expect(r.notes).toMatchObject({ removes: true, checked: false })
    })
})

describe('checkedCount', () => {
    it('counts checked rows and the checked highlights of checked jobs', () => {
        const r = review(
            proposal({
                profile: { ...proposal().profile, firstName: 'Jane' },
                experiences: [
                    job({ highlights: [highlight('A'), highlight('B')] }),
                    job({ title: 'Lead', highlights: [highlight('C')] }),
                ],
                skills: [{ name: 'Go', years: null }],
                notes: 'Hi',
            }),
            buildUser({ firstName: null }),
        )
        expect(checkedCount(r)).toBe(1 + 2 + 3 + 1 + 1)
        r.experiences[1].checked = false
        r.experiences[0].highlights[1].checked = false
        expect(checkedCount(r)).toBe(1 + 1 + 1 + 1 + 1)
    })

    it("counts each field change, and a saved job's new and changed highlights", () => {
        const r = review(
            proposal({
                experienceUpdates: [
                    jobUpdate(
                        { description: '- On call\n- More', tags: ['Go', 'Kafka'] },
                        {
                            highlights: [highlight('A')],
                            highlightUpdates: [
                                {
                                    id: 'entry-saved',
                                    label: 'Settlement',
                                    current: savedEntryFields,
                                    changes: { description: 'Moved it, fast.' },
                                },
                            ],
                        },
                    ),
                ],
            }),
        )
        expect(checkedCount(r)).toBe(2 + 1 + 1)
        r.experienceUpdates[0].changes[1].checked = false
        expect(checkedCount(r)).toBe(1 + 1 + 1)
    })
})

describe('saveResumeImport', () => {
    async function save(r: ResumeReview) {
        useUserStore().user = buildUser({ firstName: null, journalNotes: 'Mine.' })
        return saveResumeImport(r)
    }

    it('writes only checked rows', async () => {
        const r = review(
            proposal({
                experiences: [job({ highlights: [highlight('Kept'), highlight('Skipped')] })],
                education: [education('CU'), education('MIT')],
            }),
        )
        r.experiences[0].highlights[1].checked = false
        r.education[1].checked = false
        const result = await save(r)
        expect(api.createJournalEntry.mock.calls.map(([e]) => e.title)).toEqual(['Kept'])
        expect(api.createEducation.mock.calls.map(([e]) => e.school)).toEqual(['CU'])
        expect(result).toEqual({ saved: 3, failures: [] })
    })

    it('writes a job with its fields and its highlights under it', async () => {
        const r = review(
            proposal({
                experiences: [
                    job({
                        companyName: null,
                        current: false,
                        endMonth: '2022-01',
                        tags: ['Go'],
                        highlights: [highlight('H')],
                    }),
                ],
            }),
        )
        await save(r)
        expect(api.createWorkExperience).toHaveBeenCalledWith(
            {
                companyId: null,
                title: 'Engineer',
                description: null,
                startMonth: '2020-01',
                endMonth: '2022-01',
                tags: ['Go'],
            },
            true,
        )
        expect(api.createJournalEntry.mock.calls[0][0].workExperienceId).toBe('job-1')
    })

    it("marks every create as imported, so usage doesn't count the import's rows as adds", async () => {
        const r = review(
            proposal({
                experiences: [job({ companyName: 'Initech', highlights: [highlight('H')] })],
                highlights: [highlight('Outside')],
                education: [education('CU')],
                certifications: [certification('CKA')],
                awards: [award('MVP')],
                skills: [{ name: 'Go', years: 4 }],
            }),
        )
        await save(r)
        const creates = [
            api.createCompany,
            api.createWorkExperience,
            api.createJournalEntry,
            api.createEducation,
            api.createCertification,
            api.createAward,
            api.createSkill,
        ]
        for (const create of creates) expect(create).toHaveBeenCalled()
        expect(creates.flatMap((create) => create.mock.calls.map((call) => call[1]))).toEqual(
            Array(8).fill(true),
        )
    })

    it('saves no highlights of an unchecked job', async () => {
        const r = review(proposal({ experiences: [job({ highlights: [highlight('H')] })] }))
        r.experiences[0].checked = false
        await save(r)
        expect(api.createWorkExperience).not.toHaveBeenCalled()
        expect(api.createJournalEntry).not.toHaveBeenCalled()
    })

    it('matches an existing company and creates a new one once per name', async () => {
        companies.push(buildCompany({ id: 'acme', name: 'Acme Inc.' }))
        await useCompanyStore().loadCompanies()
        const r = review(
            proposal({
                experiences: [
                    job(),
                    job({ title: 'Dev', companyName: 'Initech' }),
                    job({ title: 'Senior Dev', companyName: 'initech' }),
                ],
            }),
        )
        await save(r)
        expect(api.createCompany).toHaveBeenCalledTimes(1)
        const created = companies.find((c) => c.name === 'Initech')!.id
        expect(api.createWorkExperience.mock.calls.map(([e]) => e.companyId)).toEqual([
            'acme',
            created,
            created,
        ])
    })

    it("points an award at the imported job, or at the journal's match for a skipped duplicate", async () => {
        useJournalStore().workExperiences = [
            buildWorkExperience({
                id: 'saved',
                title: 'Engineer',
                company: buildCompany({ name: 'Acme' }),
            }),
        ]
        const r = review(
            proposal({
                experiences: [job(), job({ title: 'Lead', companyName: 'Initech' })],
                awards: [award('Old', 0), award('New', 1), award('None')],
            }),
        )
        await save(r)
        expect(api.createAward.mock.calls.map(([a]) => a.workExperienceId)).toEqual([
            'saved',
            'job-2',
            null,
        ])
    })

    it('carries on past a failure and lists it', async () => {
        api.createEducation.mockRejectedValueOnce(
            new Error(
                "Error invoking remote method 'education:create': AppError: school is too long",
            ),
        )
        const r = review(
            proposal({
                education: [education('Bad'), education('Good')],
                skills: [{ name: 'Go', years: 4 }],
            }),
        )
        const result = await save(r)
        expect(result).toEqual({ saved: 2, failures: ['"Bad": school is too long'] })
        expect(api.createSkill).toHaveBeenCalledWith(
            { name: 'Go', yearsOfExperience: 4, note: null },
            true,
        )
    })

    it('fills checked profile fields and links, and replaces the notes with the merged ones', async () => {
        const r = review(
            proposal({
                profile: {
                    ...proposal().profile,
                    firstName: 'Jane',
                    lastName: 'Doe',
                    links: [{ label: 'Site', url: 'jane.dev' }],
                },
                notes: 'Mine.\n\n### Languages\n\nSpanish',
            }),
            buildUser({ firstName: null, lastName: 'Smith' }),
        )
        const result = await save(r)
        expect(api.updateUser).toHaveBeenCalledTimes(1)
        expect(api.updateUser.mock.calls[0][0]).toEqual({
            firstName: 'Jane',
            links: [{ label: 'Site', url: 'jane.dev' }],
            journalNotes: 'Mine.\n\n### Languages\n\nSpanish',
        })
        expect(result.saved).toBe(3)
    })

    it('adds links only up to the 20 the profile holds and lists the rest', async () => {
        const full = Array.from({ length: 19 }, (_, i) => ({ label: '', url: `site${i}.com` }))
        const r = review(
            proposal({
                profile: {
                    ...proposal().profile,
                    links: [
                        { label: 'A', url: 'a.dev' },
                        { label: 'B', url: 'b.dev' },
                    ],
                },
            }),
            buildUser({ links: full }),
        )
        useUserStore().user = buildUser({ links: full })
        const result = await saveResumeImport(r)
        expect(api.updateUser.mock.calls[0][0].links).toHaveLength(20)
        expect(result).toEqual({
            saved: 1,
            failures: ['b.dev: the profile holds at most 20 links'],
        })
    })

    it("points an award at the journal's match when its checked duplicate fails", async () => {
        useJournalStore().workExperiences = [
            buildWorkExperience({
                id: 'saved',
                title: 'Engineer',
                company: buildCompany({ name: 'Acme' }),
            }),
        ]
        api.createWorkExperience.mockRejectedValueOnce(new Error('title is too long'))
        const r = review(proposal({ experiences: [job()], awards: [award('MVP', 0)] }))
        r.experiences[0].checked = true
        await save(r)
        expect(api.createAward.mock.calls[0][0].workExperienceId).toBe('saved')
    })

    it('writes nothing to the user when no profile row or notes are checked', async () => {
        await save(review(proposal({ skills: [{ name: 'Go', years: null }] })))
        expect(api.updateUser).not.toHaveBeenCalled()
    })

    it("writes a saved job's checked changes over the row as the journal holds it", async () => {
        savedJob()
        const r = review(
            proposal({
                experienceUpdates: [
                    jobUpdate({
                        endMonth: '2022-12',
                        current: false,
                        description: 'Rewritten',
                        tags: ['Go', 'Kafka'],
                    }),
                ],
            }),
        )
        r.experienceUpdates[0].changes[1].checked = false
        const result = await save(r)
        expect(api.updateWorkExperience).toHaveBeenCalledWith({
            id: 'saved',
            companyId: 'acme',
            title: 'Engineer',
            description: '- On call',
            startMonth: '2020-01',
            endMonth: '2022-12',
            tags: ['Go', 'Kafka'],
        })
        expect(result).toEqual({ saved: 2, failures: [] })
    })

    it('ends a saved past job when the resume says it is current', async () => {
        savedJob()
        useJournalStore().workExperiences[0].endMonth = '2021-06'
        const r = review(
            proposal({
                experienceUpdates: [
                    jobUpdate(
                        { endMonth: null, current: true },
                        { current: { ...savedJobFields, endMonth: '2021-06', current: false } },
                    ),
                ],
            }),
        )
        await save(r)
        expect(api.updateWorkExperience.mock.calls[0][0].endMonth).toBeNull()
    })

    it("updates a saved job's highlight and adds new ones under it", async () => {
        savedJob()
        const r = review(
            proposal({
                experienceUpdates: [
                    jobUpdate(
                        {},
                        {
                            highlights: [highlight('New')],
                            highlightUpdates: [
                                {
                                    id: 'entry-saved',
                                    label: 'Settlement',
                                    current: savedEntryFields,
                                    changes: {
                                        keyMetrics: [{ value: '15 min', label: 'delay' }],
                                    },
                                },
                            ],
                        },
                    ),
                ],
            }),
        )
        const result = await save(r)
        expect(api.updateWorkExperience).not.toHaveBeenCalled()
        expect(api.updateJournalEntry.mock.calls[0][0]).toMatchObject({
            id: 'entry-saved',
            title: 'Settlement',
            keyMetrics: [{ value: '15 min', label: 'delay' }],
        })
        expect(api.createJournalEntry.mock.calls[0][0]).toMatchObject({
            workExperienceId: 'saved',
            title: 'New',
        })
        expect(result).toEqual({ saved: 2, failures: [] })
    })

    it('writes highlights outside any job with no job, and updates saved ones there', async () => {
        useJournalStore().standaloneEntries = [
            buildJournalEntry({ id: 'side', workExperienceId: null, title: 'Feed reader' }),
        ]
        const r = review(
            proposal({
                highlights: [highlight('Tutor')],
                highlightUpdates: [
                    {
                        id: 'side',
                        label: 'Feed reader',
                        current: savedEntryFields,
                        changes: { tags: ['Go'] },
                    },
                ],
            }),
        )
        expect(checkedCount(r)).toBe(2)
        const result = await save(r)
        expect(api.updateJournalEntry.mock.calls[0][0]).toMatchObject({
            id: 'side',
            workExperienceId: null,
            title: 'Feed reader',
            tags: ['Go'],
        })
        expect(api.createJournalEntry.mock.calls[0][0]).toMatchObject({
            workExperienceId: null,
            title: 'Tutor',
        })
        expect(result).toEqual({ saved: 2, failures: [] })
    })

    it('lists an update whose item is gone from the journal', async () => {
        const r = review(
            proposal({
                educationUpdates: [
                    {
                        id: 'gone',
                        label: 'CU',
                        current: savedEducationFields,
                        changes: { gpa: '3.7' },
                    },
                ],
            }),
        )
        const result = await save(r)
        expect(result).toEqual({
            saved: 0,
            failures: ['"CU": it is no longer in your journal'],
        })
    })

    it('points a new award at the saved job the AI named', async () => {
        await save(review(proposal({ awards: [award('MVP', null, 'saved')] })))
        expect(api.createAward.mock.calls[0][0].workExperienceId).toBe('saved')
    })

    it('undoes an update by writing the old row back', async () => {
        useJournalStore().education = [buildEducation({ id: 'edu', school: 'CU', degree: 'BS' })]
        const r = review(
            proposal({
                educationUpdates: [
                    {
                        id: 'edu',
                        label: 'CU',
                        current: savedEducationFields,
                        changes: { gpa: '3.7' },
                    },
                ],
            }),
        )
        await save(r)
        expect(api.updateEducation.mock.calls[0][0]).toMatchObject({ id: 'edu', gpa: '3.7' })
        expect(await undo()).toBe(true)
        expect(api.updateEducation.mock.calls[1][0]).toMatchObject({ id: 'edu', gpa: null })
    })

    it('keeps a later edit to another field when the update is undone', async () => {
        useJournalStore().education = [buildEducation({ id: 'edu', school: 'CU', degree: 'BS' })]
        const r = review(
            proposal({
                educationUpdates: [
                    {
                        id: 'edu',
                        label: 'CU',
                        current: savedEducationFields,
                        changes: { gpa: '3.7' },
                    },
                ],
            }),
        )
        await save(r)
        useJournalStore().education[0].degree = 'MS'
        await undo()
        expect(api.updateEducation.mock.calls[1][0]).toMatchObject({ degree: 'MS', gpa: null })
    })

    describe('a journal field edited since the import or its undo (sc-724)', () => {
        const edu = () => useJournalStore().education[0]
        const edit = (fields: Partial<ReturnType<typeof edu>>) =>
            useJournalStore().updateEducation({ ...edu(), ...fields })
        async function runImport() {
            useJournalStore().education = [
                buildEducation({ id: 'edu', school: 'CU', degree: 'BS' }),
            ]
            await save(
                review(
                    proposal({
                        educationUpdates: [
                            {
                                id: 'edu',
                                label: 'CU',
                                current: savedEducationFields,
                                changes: { gpa: '3.7', description: 'Imported.' },
                            },
                        ],
                    }),
                ),
            )
        }

        it('keeps its edit when the import is undone, and undoes the rest', async () => {
            await runImport()
            await edit({ description: 'Mine.' })
            expect(await undo()).toBe(true)
            expect(edu()).toMatchObject({ gpa: null, description: 'Mine.' })
        })

        it('keeps its edit when the import is redone, and redoes the rest', async () => {
            await runImport()
            await undo()
            await edit({ description: 'Mine.' })
            expect(await redo()).toBe(true)
            expect(edu()).toMatchObject({ gpa: '3.7', description: 'Mine.' })
        })

        it('writes nothing when every field was edited since', async () => {
            await runImport()
            await edit({ gpa: '4.0', description: 'Mine.' })
            const writes = api.updateEducation.mock.calls.length
            expect(await undo()).toBe(true)
            expect(api.updateEducation.mock.calls.length).toBe(writes)
            expect(edu()).toMatchObject({ gpa: '4.0', description: 'Mine.' })
        })
    })

    it('undoes the profile, links and notes with the journal in one press', async () => {
        const r = review(
            proposal({
                profile: {
                    ...proposal().profile,
                    firstName: 'Jane',
                    links: [{ label: 'Site', url: 'jane.dev' }],
                },
                notes: 'Mine.\n\nMore',
                skills: [{ name: 'Go', years: null }],
            }),
            buildUser({ firstName: null, journalNotes: 'Mine.' }),
        )
        await save(r)
        expect(useUserStore().user).toMatchObject({
            firstName: 'Jane',
            links: [{ label: 'Site', url: 'jane.dev' }],
            journalNotes: 'Mine.\n\nMore',
        })
        // An edit after the import to a field it didn't touch stays.
        await useUserStore().updateUser({ lastName: 'Later' })
        expect(await undo()).toBe(true)
        expect(useUserStore().user).toMatchObject({
            firstName: null,
            lastName: 'Later',
            links: [],
            journalNotes: 'Mine.',
        })
        expect(api.deleteSkill).toHaveBeenCalled()
        expect(await undo()).toBe(false)
    })

    describe('a profile field or the notes edited since the import or its undo', () => {
        const imported = () =>
            review(
                proposal({
                    profile: {
                        ...proposal().profile,
                        firstName: 'Jane',
                        links: [{ label: 'Site', url: 'jane.dev' }],
                    },
                    notes: 'Mine.\n\nMore',
                    skills: [{ name: 'Go', years: null }],
                }),
                buildUser({ firstName: null, journalNotes: 'Mine.' }),
            )
        const handLinks = [
            { label: 'Site', url: 'jane.dev' },
            { label: 'Blog', url: 'jane.blog' },
        ]

        it('keeps its edit when the import is undone, and undoes the rest', async () => {
            await save(imported())
            await useUserStore().updateUser({ journalNotes: 'Rewritten.', links: handLinks })
            expect(await undo()).toBe(true)
            expect(useUserStore().user).toMatchObject({
                firstName: null,
                links: handLinks,
                journalNotes: 'Rewritten.',
            })
            expect(api.deleteSkill).toHaveBeenCalled()
        })

        it('keeps its edit when the import is redone, and redoes the rest', async () => {
            api.restoreSkill.mockResolvedValue(true)
            await save(imported())
            await undo()
            await useUserStore().updateUser({ journalNotes: 'Rewritten.' })
            expect(await redo()).toBe(true)
            expect(useUserStore().user).toMatchObject({
                firstName: 'Jane',
                links: [{ label: 'Site', url: 'jane.dev' }],
                journalNotes: 'Rewritten.',
            })
        })
    })

    it('undoes everything with one press', async () => {
        const r = review(
            proposal({
                experiences: [job({ companyName: 'Initech', highlights: [highlight('H')] })],
                education: [education('CU')],
                skills: [{ name: 'Go', years: null }],
                notes: 'Hi',
            }),
        )
        await save(r)
        expect(await undo()).toBe(true)
        expect(api.deleteWorkExperience).toHaveBeenCalledWith('job-2')
        expect(api.deleteJournalEntry).toHaveBeenCalledWith('entry-3')
        expect(api.deleteEducation).toHaveBeenCalled()
        expect(api.deleteSkill).toHaveBeenCalled()
        expect(api.deleteCompany).toHaveBeenCalledWith('company-1', null, true)
        expect(await undo()).toBe(false)
    })
})
