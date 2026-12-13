// The `journal` commands over a real socket and a real migrated database, so
// they run through the same handlers and the same form rules the window uses.
// Every delete is undone with the restore its output printed.
import { mkdtemp, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    addReference,
    addSkill,
    addToSection,
    awards,
    certifications,
    deleteFromSection,
    deleteSkill,
    editInSection,
    editNotes,
    editProfile,
    editReference,
    editSkill,
    education,
    exportJournal,
    highlights,
    jobs,
    listHighlights,
    listSection,
    listSkills,
    removeReference,
    showJob,
    showNotes,
    showProfile,
    type Section,
} from '../../../src/cli/commands/journal'
import { restore } from '../../../src/cli/commands/restore'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import { shortId } from '../../../src/cli/format'
import type { Values } from '../../../src/cli/spec'
import type {
    Award,
    Education,
    JournalEntry,
    Skill,
    User,
    WorkExperience,
    WorkExperienceReference,
} from '../../../src/models'
import type { JournalSkill } from '../../../src/shared/skills'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    isoDaysFromNow,
    makeAward,
    makeCertification,
    makeCompany,
    makeContact,
    makeEducation,
    makeJournalEntry,
    makeSkill,
    makeUser,
    setUser,
    makeWorkExperience,
    makeWorkExperienceReference,
    makeJournalTag,
    tagRow,
} from '../helpers/factories'

setupTestDb()

let server: RpcServer
let app: Connection

beforeEach(async () => {
    const userData = await mkdtemp(path.join(testDir(), 'userData-'))
    server = await startRpcServer(userData, {
        status: vi.fn(),
        showWindow: vi.fn(),
        quit: vi.fn(),
        onActivity: vi.fn(),
    })
    vi.stubEnv('TWOWEEKS_USER_DATA', userData)
    app = (await connect('dev', true)).connection
})

afterEach(async () => {
    app.close()
    await server.close()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
})

async function failure(run: () => Promise<unknown>): Promise<CliError> {
    try {
        await run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

/** Runs the restore a delete printed, as a user pasting it would. */
async function undo(output: { data: unknown }) {
    const [, kind, id, ...rest] = (output.data as { restore: string[] }).restore
    expect(rest).toEqual([])
    return restore(app, kind!, id!, {})
}

const add = <Row extends { id: string }, Draft>(
    section: Section<Row, Draft>,
    values: Values,
    args: string[] = [],
) => addToSection(section, app, args, values)

/** A section's commands bound to it, so table rows for different sections share one type. */
const commandsOf = <Row extends { id: string }, Draft>(section: Section<Row, Draft>) => ({
    add: (values: Values) => add(section, values),
    list: () => listSection(section, app),
    edit: (id: string, values: Values) => editInSection(section, app, id, values),
    remove: (id: string) => deleteFromSection(section, app, id, {}),
})

async function addJob(values: Values) {
    return (await add(jobs, values)).data as WorkExperience
}

/** The connection, with one channel refused. */
function refusing(channel: string): Connection {
    const call = app.call.bind(app) as (c: string, ...params: unknown[]) => Promise<unknown>
    return {
        call: (c: string, ...params: unknown[]) =>
            c === channel ? Promise.reject(new CliError('refused')) : call(c, ...params),
    } as unknown as Connection
}

describe('profile', () => {
    it('refuses an email that is not an address and saves nothing', async () => {
        await makeUser({ email: 'old@example.com' })
        const err = await failure(() => editProfile(app, { email: 'nope' }))
        expect(err.message).toBe("That doesn't look like an email.")
        expect((await app.call('user:get')).email).toBe('old@example.com')
    })

    it('formats the phone and saves links with and without a label', async () => {
        await makeUser()
        const out = await editProfile(app, {
            phone: '5551234567',
            link: ['LinkedIn=linkedin.com/in/x', 'x.example'],
        })
        const user = await app.call('user:get')
        expect(user.phone).toBe('(555) 123-4567')
        expect(user.links).toEqual([
            { label: 'LinkedIn', url: 'linkedin.com/in/x' },
            { label: '', url: 'x.example' },
        ])
        expect(out.text).toContain('Updated profile')
        expect(out.text).toContain('LinkedIn  linkedin.com/in/x')
    })

    it('shows the name, contact lines and location it has', async () => {
        await makeUser({ firstName: null, lastName: null, email: null })
        expect((await showProfile(app)).text).toBe('No profile details yet.')
        await setUser({
            firstName: 'Test',
            lastName: 'User',
            email: 'test@example.com',
            location: 'Austin, TX',
        })
        expect((await showProfile(app)).text).toBe('Test User\ntest@example.com\nAustin, TX')
    })

    it('is a usage error with no flags', async () => {
        await makeUser()
        const err = await failure(() => editProfile(app, {}))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe(
            'Nothing to change. Give --first, --last, --email, --phone, --location, --link',
        )
    })
})

describe('notes', () => {
    it('saves a file, reads stdin for -, and clears with an empty value', async () => {
        await makeUser()
        const file = path.join(testDir(), `notes-${Date.now()}.md`)
        await writeFile(file, '# About me\n\nLikes small teams.\n')
        expect((await editNotes(app, { file })).text).toBe('Saved notes')
        expect((await showNotes(app)).text).toBe('# About me\n\nLikes small teams.')

        vi.spyOn(process, 'stdin', 'get').mockReturnValue(
            Readable.from([Buffer.from('From stdin')]) as never,
        )
        await editNotes(app, { file: '-' })
        expect((await app.call('user:get')).journalNotes).toBe('From stdin')

        expect((await editNotes(app, { file: '' })).text).toBe('Cleared notes')
        expect((await showNotes(app)).text).toBe('No notes.')
    })

    it('is a usage error with no --file', async () => {
        await makeUser()
        const err = await failure(() => editNotes(app, {}))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('Nothing to change. Give --file <path|-> (--file "" clears)')
    })
})

describe('jobs', () => {
    it('needs an end month or --current with a start', async () => {
        const err = await failure(() => add(jobs, { title: 'Eng', start: '2020-01' }))
        expect(err.message).toBe('Add an end month, or mark this as your current role.')
        expect(await app.call('workExperience:getAll')).toEqual([])
    })

    it('matches an existing company by name', async () => {
        const acme = await makeCompany({ name: 'Acme, Inc.' })
        const job = await addJob({ title: 'Eng', company: 'acme', start: '2020-01', current: true })
        expect(job.company?.id).toBe(acme.id)
        expect(await app.call('company:getAll')).toHaveLength(1)
    })

    it('creates a company for a new name', async () => {
        const out = await add(jobs, {
            title: 'Eng',
            company: 'Globex',
            start: '2020-01',
            current: true,
        })
        expect(out.text).toMatch(/^Added \w{8} {2}Eng at Globex$/)
        expect((await app.call('company:getAll')).map((c) => c.name)).toEqual(['Globex'])
    })

    it('leaves no company behind when the add fails', async () => {
        const err = await failure(() =>
            addToSection(jobs, refusing('workExperience:create'), [], {
                title: 'Eng',
                company: 'Globex',
            }),
        )
        expect(err.message).toBe('refused')
        expect(await app.call('company:getAll')).toEqual([])
    })

    it('ends a current job with --end, and refuses --current with --end', async () => {
        const job = await addJob({ title: 'Eng', start: '2020-01', current: true })
        expect(job.endMonth).toBeNull()
        await editInSection(jobs, app, job.id, { end: '2023-06' })
        expect((await app.call('workExperience:get', job.id))!.endMonth).toBe('2023-06')

        const err = await failure(() =>
            editInSection(jobs, app, job.id, { current: true, end: '2024-01' }),
        )
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('Give --current or --end, not both')
    })

    it('lists current first with highlight and reference counts', async () => {
        const old = await makeWorkExperience({
            title: 'Old',
            startMonth: '2015-01',
            endMonth: '2018-01',
        })
        await makeWorkExperience({ title: 'Now', startMonth: '2021-01', endMonth: null })
        await makeJournalEntry({ workExperienceId: old.id })
        await makeWorkExperienceReference({ workExperienceId: old.id })
        const out = await listSection(jobs, app)
        expect((out.data as WorkExperience[]).map((j) => j.title)).toEqual(['Now', 'Old'])
        const lines = out.text.split('\n')
        expect(lines[0]).toMatch(/^ID +TITLE +COMPANY +DATES +HIGHLIGHTS +REFS$/)
        expect(lines[1]).toContain('Jan 2021 – Present')
        expect(lines[2]).toMatch(/Old .*Jan 2015 – Jan 2018 +1 +1$/)
    })

    it('shows highlights and references with their short ids', async () => {
        const job = await makeWorkExperience({ title: 'Eng' })
        const entry = await makeJournalEntry({ workExperienceId: job.id, title: 'Billing' })
        const contact = await makeContact({ firstName: 'Jane', lastName: 'Doe' })
        const ref = await makeWorkExperienceReference({
            workExperienceId: job.id,
            contactId: contact.id,
            relationship: 'manager',
        })
        const text = (await showJob(app, job.id)).text
        expect(text).toContain(`  ${entry.id.slice(0, 8)}  project: Billing`)
        expect(text).toContain(`  ${ref.id.slice(0, 8)}  Jane Doe — manager`)
    })

    it('needs --yes to delete a job with highlights and references, and restores with them', async () => {
        const job = await makeWorkExperience({ title: 'Eng' })
        await makeJournalEntry({ workExperienceId: job.id })
        await makeJournalEntry({ workExperienceId: job.id })
        await makeWorkExperienceReference({ workExperienceId: job.id })

        const err = await failure(() => deleteFromSection(jobs, app, job.id, {}))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe(
            'This also deletes its 2 highlights and its 1 reference. Run again with --yes to delete.',
        )
        expect(await app.call('workExperience:get', job.id)).not.toBeNull()

        const out = await deleteFromSection(jobs, app, job.id, { yes: true })
        expect(out.text).toBe(
            `Deleted ${job.id.slice(0, 8)}  Eng\nUndo with: two-weeks restore job ${job.id}`,
        )
        expect(await app.call('workExperience:get', job.id)).toBeNull()

        await undo(out)
        const back = (await app.call('workExperience:get', job.id))!
        expect(back.entries).toHaveLength(2)
        expect(back.references).toHaveLength(1)
    })

    it('deletes a bare job without --yes', async () => {
        const job = await makeWorkExperience()
        const out = await deleteFromSection(jobs, app, job.id, {})
        expect(await app.call('workExperience:get', job.id)).toBeNull()
        await undo(out)
        expect(await app.call('workExperience:get', job.id)).not.toBeNull()
    })
})

describe('highlights', () => {
    it('adds to Outside work as a project with no job, and to a job with one', async () => {
        const job = await makeWorkExperience()
        const outside = (await add(highlights, { title: 'Side' })).data as JournalEntry
        expect(outside).toMatchObject({ workExperienceId: null, type: 'project' })
        const onJob = (await add(highlights, { title: 'Billing' }, [job.id])).data as JournalEntry
        expect(onJob.workExperienceId).toBe(job.id)
    })

    it('lists the presets and used types when the type is blank', async () => {
        await makeJournalEntry({ type: 'talk' })
        const err = await failure(() => add(highlights, { type: '', title: 'x' }))
        expect(err.message).toBe('Pick a type. Types: project, accomplishment, shoutout, talk')
    })

    it('parses metrics, clears them with an empty value, and refuses one with no =', async () => {
        const entry = (
            await add(highlights, { title: 'x', metric: ['40%=faster builds', '3=teams'] })
        ).data as JournalEntry
        expect(entry.keyMetrics).toEqual([
            { value: '40%', label: 'faster builds' },
            { value: '3', label: 'teams' },
        ])
        const cleared = (await editInSection(highlights, app, entry.id, { metric: [''] }))
            .data as JournalEntry
        expect(cleared.keyMetrics).toEqual([])
        const err = await failure(() =>
            editInSection(highlights, app, entry.id, { metric: ['40%'] }),
        )
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('--metric takes value=label, e.g. "40%=faster builds"')
    })

    it('moves a job highlight to Outside work with --job ""', async () => {
        const job = await makeWorkExperience()
        const entry = await makeJournalEntry({ workExperienceId: job.id })
        await editInSection(highlights, app, entry.id, { job: '' })
        expect((await app.call('journalEntry:get', entry.id))!.workExperienceId).toBeNull()
    })

    it('lists Outside work, one job, or everything', async () => {
        expect((await listHighlights(app, undefined, false)).text).toBe(
            'No highlights outside a job.',
        )
        const job = await makeWorkExperience({ title: 'Eng' })
        expect((await listHighlights(app, job.id, false)).text).toBe('No highlights on this job.')
        expect((await listHighlights(app, undefined, true)).text).toBe('No highlights.')

        await makeJournalEntry({ title: 'Side' })
        await makeJournalEntry({ workExperienceId: job.id, title: 'Billing' })
        const titles = (o: { data: unknown }) => (o.data as JournalEntry[]).map((e) => e.title)
        expect(titles(await listHighlights(app, undefined, false))).toEqual(['Side'])
        expect(titles(await listHighlights(app, job.id, false))).toEqual(['Billing'])
        const all = await listHighlights(app, undefined, true)
        expect(titles(all).sort()).toEqual(['Billing', 'Side'])
        expect(all.text).toContain('Outside work')
        expect(all.text).toContain('Eng')
    })

    it('deletes a highlight and restores it', async () => {
        const entry = await makeJournalEntry({ title: 'Side' })
        const out = await deleteFromSection(highlights, app, entry.id, {})
        expect(out.text).toContain(`Undo with: two-weeks restore highlight ${entry.id}`)
        expect(await app.call('journalEntry:get', entry.id)).toBeNull()
        await undo(out)
        expect(await app.call('journalEntry:get', entry.id)).not.toBeNull()
    })
})

describe('education, certifications and awards', () => {
    it('saves --did-not-graduate and refuses an end before the start', async () => {
        const row = (await add(education, { school: 'MIT', 'did-not-graduate': true }))
            .data as Education
        expect(row.graduated).toBe(false)
        const err = await failure(() =>
            add(education, { school: 'MIT', start: '2020-01', end: '2019-01' }),
        )
        expect(err.message).toBe('The end month is before the start month.')
    })

    it('refuses a credential url that is not a web address', async () => {
        const err = await failure(() => add(certifications, { name: 'AWS', url: 'not a url' }))
        expect(err.message).toBe("That url doesn't look right.")
        expect(await app.call('certification:getAll')).toEqual([])
    })

    it('links an award to a job and unlinks it with --job ""', async () => {
        const job = await makeWorkExperience()
        const award = (await add(awards, { name: 'MVP', job: job.id })).data as Award
        expect(award.workExperienceId).toBe(job.id)
        const edited = (await editInSection(awards, app, award.id, { job: '' })).data as Award
        expect(edited.workExperienceId).toBeNull()
    })

    it.each([
        [
            'education',
            commandsOf(education),
            { school: 'MIT', degree: 'BS', field: 'Physics', start: '2010-09', end: '2014-05' },
            ['MIT', 'BS', 'Physics', 'Sep 2010 – May 2014'],
            'No education.',
        ],
        [
            'cert',
            commandsOf(certifications),
            { name: 'AWS', issuer: 'Amazon', issued: '2024-03', expires: '2027-03' },
            ['AWS', 'Amazon', 'Mar 2024', 'Mar 2027'],
            'No certifications.',
        ],
        [
            'award',
            commandsOf(awards),
            { name: 'MVP', 'given-by': 'Acme', received: '2023-05' },
            ['MVP', 'Acme', 'May 2023'],
            'No awards.',
        ],
    ] as const)(
        'lists %s rows under their columns, or says there are none',
        async (_kind, section, values, cells, empty) => {
            expect((await section.list()).text).toBe(empty)
            const { id } = (await section.add({ ...values })).data as { id: string }
            const lines = (await section.list()).text.split('\n')
            expect(lines[1]!.split(/ {2,}/)).toEqual([shortId(id), ...cells])
        },
    )

    it.each([
        ['education', commandsOf(education), { school: 'MIT' }, 'education:get'],
        ['cert', commandsOf(certifications), { name: 'AWS' }, 'certification:get'],
        ['award', commandsOf(awards), { name: 'MVP' }, 'award:get'],
    ] as const)(
        'deletes a %s without --yes and restores it',
        async (kind, section, values, get) => {
            const { id } = (await section.add(values)).data as { id: string }
            const out = await section.remove(id)
            expect(out.text).toContain(`Undo with: two-weeks restore ${kind} ${id}`)
            expect(await app.call(get, id)).toBeNull()
            await undo(out)
            expect(await app.call(get, id)).not.toBeNull()
        },
    )
})

describe('what add and edit print', () => {
    it.each([
        [
            'job',
            commandsOf(jobs),
            { title: 'Eng', company: 'Globex', start: '2020-01', current: true },
            'Eng at Globex',
            { title: 'Staff' },
            'Staff at Globex',
        ],
        [
            'highlight',
            commandsOf(highlights),
            { type: 'Project', title: 'Billing' },
            'Project: Billing',
            { title: 'Invoices' },
            'Project: Invoices',
        ],
        [
            'education',
            commandsOf(education),
            { school: 'MIT', degree: 'BS' },
            'MIT — BS',
            { degree: '' },
            'MIT',
        ],
        [
            'cert',
            commandsOf(certifications),
            { name: 'AWS', issuer: 'Amazon' },
            'AWS — Amazon',
            { issuer: '' },
            'AWS',
        ],
        [
            'award',
            commandsOf(awards),
            { name: 'MVP', 'given-by': 'Acme' },
            'MVP — Acme',
            { name: 'Star' },
            'Star — Acme',
        ],
    ] as const)(
        'names the %s it added and edited',
        async (_kind, section, addValues, added, editValues, edited) => {
            const out = await section.add({ ...addValues })
            const { id } = out.data as { id: string }
            expect(out.text).toBe(`Added ${shortId(id)}  ${added}`)
            const changed = await section.edit(id, { ...editValues })
            expect(changed.text).toBe(`Updated ${shortId(id)}  ${edited}`)
        },
    )
})

describe('skills', () => {
    beforeEach(async () => {
        await makeUser()
    })

    it('merges tags and saved skills ignoring case, with no id for tag-only ones', async () => {
        const job = await makeWorkExperience()
        await tagRow({ workExperienceId: job.id }, 'TypeScript', 'Vue')
        const saved = await makeSkill({ name: 'typescript', yearsOfExperience: 4 })
        const out = await listSkills(app)
        const names = (out.data as JournalSkill[]).map((s) => s.name)
        expect(names).toEqual(['typescript', 'Vue'])
        const lines = out.text.split('\n')
        expect(lines[1]).toMatch(
            new RegExp(`^${saved.id.slice(0, 8)} +typescript +4 yrs +Engineer$`),
        )
        expect(lines[2]).toMatch(/^ +Vue +Engineer$/)
    })

    it('saves a row for a tag-only skill, and drops it once a tagged skill is empty', async () => {
        await makeJournalTag({ name: 'Vue' })
        const out = await editSkill(app, 'vue', { years: '3' })
        expect(out.text).toBe('Updated Vue  3 yrs')
        expect((await app.call('skill:getAll')).map((s) => s.name)).toEqual(['Vue'])

        await editSkill(app, 'Vue', { years: '' })
        expect(await app.call('skill:getAll')).toEqual([])
    })

    it('refuses to delete a tagged skill', async () => {
        const eng = await makeWorkExperience({ title: 'Eng' })
        await makeJournalTag({ workExperienceId: eng.id, name: 'Vue' })
        await makeSkill({ name: 'Vue', yearsOfExperience: 2 })
        const err = await failure(() => deleteSkill(app, 'vue'))
        expect(err.message).toBe(
            '"Vue" is tagged on Eng, so it goes when its tags do. Clear its years and note with journal skills edit.',
        )
        expect(await app.call('skill:getAll')).toHaveLength(1)
    })

    it('deletes an untagged skill and restores it', async () => {
        const added = (await addSkill(app, 'Rust', { years: '3' })).data as Skill
        expect(added.yearsOfExperience).toBe(3)
        const out = await deleteSkill(app, 'rust')
        expect(out.text).toBe(
            `Deleted ${added.id.slice(0, 8)}  Rust\nUndo with: two-weeks restore skill ${added.id}`,
        )
        expect(await app.call('skill:getAll')).toEqual([])
        await undo(out)
        expect((await app.call('skill:getAll')).map((s) => s.name)).toEqual(['Rust'])
    })
})

describe('references', () => {
    it("adds a contact once; a second add gets the app's error", async () => {
        const job = await makeWorkExperience({ title: 'Eng' })
        const contact = await makeContact({ firstName: 'Jane', lastName: 'Doe' })
        const out = await addReference(app, job.id, contact.id, { relationship: 'manager' })
        expect(out.text).toMatch(/^Added \w{8} {2}Jane Doe as a reference on Eng$/)
        expect((out.data as WorkExperienceReference).relationship).toBe('manager')
        const err = await failure(() => addReference(app, job.id, contact.id, {}))
        expect(err.message).toBe('That person is already a reference for this job')
    })

    it('clears the relationship with an empty value', async () => {
        const ref = await makeWorkExperienceReference({ relationship: 'peer' })
        const out = await editReference(app, ref.workExperienceId, ref.id, { relationship: '' })
        expect((out.data as WorkExperienceReference).relationship).toBeNull()
        expect(out.text).toMatch(/— no relationship$/)
    })

    it('removes a reference, leaves the contact, and restores the link', async () => {
        const job = await makeWorkExperience()
        const ref = await makeWorkExperienceReference({ workExperienceId: job.id })
        const out = await removeReference(app, job.id, ref.id)
        expect(out.text).toContain(`Undo with: two-weeks restore reference ${ref.id}`)
        expect((await app.call('workExperience:get', job.id))!.references).toEqual([])
        expect(await app.call('contact:get', ref.contactId)).not.toBeNull()
        await undo(out)
        expect((await app.call('workExperience:get', job.id))!.references).toHaveLength(1)
    })
})

describe('export', () => {
    it('has the profile, references per job, outside work and skills, jobs in journal order', async () => {
        await makeUser({ firstName: 'Alex', journalNotes: 'Notes' })
        await makeWorkExperience({ title: 'Old', startMonth: '2015-01', endMonth: '2018-01' })
        const now = await makeWorkExperience({
            title: 'Now',
            startMonth: '2021-01',
            endMonth: null,
        })
        const contact = await makeContact({ firstName: 'Jane', lastName: 'Doe' })
        await makeWorkExperienceReference({
            workExperienceId: now.id,
            contactId: contact.id,
            relationship: 'manager',
        })
        await makeJournalEntry({ title: 'Side' })
        await makeSkill({ name: 'Rust', yearsOfExperience: 3 })

        const out = await exportJournal(app)
        expect(out.text).toBe(JSON.stringify(out.data, null, 2))
        const data = out.data as {
            profile: Pick<User, 'firstName'>
            experiences: { title: string; references: { name: string; relationship: string }[] }[]
            highlights: { title: string }[]
            notes: string
            skills: { name: string; years: number }[]
        }
        expect(data.profile.firstName).toBe('Alex')
        expect(data.experiences.map((e) => e.title)).toEqual(['Now', 'Old'])
        expect(data.experiences[0]!.references).toEqual([
            expect.objectContaining({ name: 'Jane Doe', relationship: 'manager' }),
        ])
        expect(data.experiences[1]!.references).toEqual([])
        expect(data.highlights.map((h) => h.title)).toEqual(['Side'])
        expect(data.notes).toBe('Notes')
        expect(data.skills).toEqual([{ name: 'Rust', years: 3, note: null }])
        expect(JSON.parse(out.text)).toEqual(data)
    })

    // sc-195: nothing deleted reaches an export, at any level of the journal.
    it('leaves out every deleted row', async () => {
        await makeUser()
        const gone = isoDaysFromNow(-1)
        const job = await makeWorkExperience({ title: 'Kept' })
        await makeWorkExperience({ title: 'GoneJob', objectDeleted: gone })
        await makeJournalEntry({
            workExperienceId: job.id,
            title: 'GoneEntry',
            objectDeleted: gone,
        })
        await makeJournalEntry({ title: 'GoneSide', objectDeleted: gone })
        await makeWorkExperienceReference({
            workExperienceId: job.id,
            contactId: (await makeContact({ firstName: 'GoneLink' })).id,
            objectDeleted: gone,
        })
        await makeEducation({ school: 'GoneSchool', objectDeleted: gone })
        await makeCertification({ name: 'GoneCert', objectDeleted: gone })
        await makeAward({ name: 'GoneAward', objectDeleted: gone })
        await makeSkill({ name: 'GoneSkill', yearsOfExperience: 2, objectDeleted: gone })

        const { text } = await exportJournal(app)

        expect(text).toContain('Kept')
        expect(text).not.toMatch(/Gone/)
    })
})
