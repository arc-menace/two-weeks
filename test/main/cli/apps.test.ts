// `apps` changes over a real socket and a real migrated database: what an edit
// writes and clears, moving and deleting an application, and the people, pros
// and cons, questions and documents on one. Every delete is undone with the
// restore its output printed.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    addAppContact,
    addProCon,
    addQuestion,
    deleteApp,
    deleteProCon,
    deleteQuestion,
    editApp,
    editAppContact,
    editProCon,
    editQuestion,
    linkDocument,
    moveApp,
    newDocument,
    removeAppContact,
    setDocumentSent,
    showApp,
    unlinkDocument,
} from '../../../src/cli/commands/apps'
import { restore } from '../../../src/cli/commands/restore'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import type { ApplicationTracker } from '../../../src/models'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationContact,
    makeApplicationDocument,
    makeApplicationQuestion,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompanyLocation,
    makeContact,
    makeJobListing,
    makeJobSearch,
    makeUser,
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

/** Runs the restore a delete printed. */
async function undo(output: { data: unknown }) {
    const [, kind, id, ...extra] = (output.data as { restore: string[] }).restore
    expect(extra).toEqual([])
    return restore(app, kind!, id!, {})
}

const read = async (id: string) => (await app.call('applicationTracker:get', id))!
const description = () => app.call('jobListing:getDescription', listingId)

async function textFile(name: string, content: string) {
    const file = path.join(await mkdtemp(path.join(testDir(), 'cli-')), name)
    await writeFile(file, content)
    return file
}

let searchId: string
let tracker: { id: string }
let listingId: string

beforeEach(async () => {
    const search = await makeJobSearch({ name: 'Spring' })
    searchId = search.id
    await makeUser({ activeJobSearchId: search.id })
    const company = await makeCompany({ name: 'Initech' })
    const listing = await makeJobListing({
        jobTitle: 'Engineer',
        companyId: company.id,
        location: 'Austin, TX',
        workplaceType: 'hybrid',
        onsiteDaysPerWeek: 3,
        engagementType: 'contract',
        contractLengthMonths: 6,
        description: 'Ship things.',
    })
    listingId = listing.id
    tracker = await makeApplicationTracker({ jobSearchId: search.id, jobListingId: listing.id })
})

describe('editing an application', () => {
    it('changes only the fields given', async () => {
        const before = (await read(tracker.id)).jobListing
        const output = await editApp(app, tracker.id, { title: 'Staff Engineer', travel: '25' })
        expect(output.text).toBe(`Updated ${tracker.id.slice(0, 8)}  Staff Engineer — Initech`)
        const after = (await read(tracker.id)).jobListing
        expect(after).toMatchObject({ jobTitle: 'Staff Engineer', travelPercent: 25 })
        expect(after.location).toBe(before.location)
        expect(after.onsiteDaysPerWeek).toBe(3)
        expect(after.contractLengthMonths).toBe(6)
        expect(await description()).toBe('Ship things.')
    })

    it('takes a type by value or label, any case, and saves other text as given', async () => {
        await editApp(app, tracker.id, { employment: 'Part-time', seniority: 'SENIOR' })
        expect((await read(tracker.id)).jobListing).toMatchObject({
            employmentType: 'partTime',
            seniority: 'senior',
        })
        await editApp(app, tracker.id, { seniority: 'Staff+' })
        expect((await read(tracker.id)).jobListing.seniority).toBe('Staff+')
    })

    it('reuses a company by name, any case, and creates one it has not seen', async () => {
        await editApp(app, tracker.id, { company: 'INITECH' })
        const companies = await app.call('company:getAll')
        expect(companies.filter((c) => c.name === 'Initech')).toHaveLength(1)

        await editApp(app, tracker.id, { company: 'Globex', 'listed-by': 'Hooli Staffing' })
        const listing = (await read(tracker.id)).jobListing
        expect(listing.company?.name).toBe('Globex')
        expect(listing.hirer?.name).toBe('Hooli Staffing')
    })

    it('leaves no company behind when the listing write fails', async () => {
        const err = await failure(() =>
            editApp(app, tracker.id, { company: 'Globex', 'onsite-days': '9' }),
        )
        expect(err.message).toContain('out of range')
        const names = (await app.call('company:getAll')).map((c) => c.name)
        expect(names).not.toContain('Globex')
        expect((await read(tracker.id)).jobListing.company?.name).toBe('Initech')
    })

    it('picks an office by label, address or id, and a new company clears it', async () => {
        const companyId = (await read(tracker.id)).jobListing.company!.id
        const hq = await makeCompanyLocation({ companyId, label: 'HQ', address: '1 Main St' })
        const annex = await makeCompanyLocation({ companyId, address: '9 Side St' })

        await editApp(app, tracker.id, { office: 'hq' })
        expect((await read(tracker.id)).jobListing.companyLocationId).toBe(hq.id)
        await editApp(app, tracker.id, { office: '9 side st' })
        expect((await read(tracker.id)).jobListing.companyLocationId).toBe(annex.id)
        await editApp(app, tracker.id, { office: hq.id.slice(0, 8) })
        expect((await read(tracker.id)).jobListing.companyLocationId).toBe(hq.id)

        await editApp(app, tracker.id, { company: 'Globex' })
        expect((await read(tracker.id)).jobListing.companyLocationId).toBeNull()
        const err = await failure(() => editApp(app, tracker.id, { office: 'HQ' }))
        expect(err.message).toBe('Globex has no offices.')
        await editApp(app, tracker.id, { company: '' })
        expect((await failure(() => editApp(app, tracker.id, { office: 'HQ' }))).message).toBe(
            'The listing has no company, so it has no offices.',
        )
    })

    it('clears onsite days and the office when the job goes remote, and says so', async () => {
        const companyId = (await read(tracker.id)).jobListing.company!.id
        const hq = await makeCompanyLocation({ companyId, label: 'HQ' })
        await editApp(app, tracker.id, { office: 'HQ' })
        expect((await read(tracker.id)).jobListing.companyLocationId).toBe(hq.id)

        const quiet = await editApp(app, tracker.id, { workplace: 'remote' })
        expect(quiet.text).not.toContain('Not saved')
        expect((await read(tracker.id)).jobListing).toMatchObject({
            workplaceType: 'remote',
            onsiteDaysPerWeek: null,
            companyLocationId: null,
        })

        const noisy = await editApp(app, tracker.id, { 'onsite-days': '2' })
        expect(noisy.text).toContain('Not saved: Onsite days apply only to hybrid jobs.')
        expect((await read(tracker.id)).jobListing.onsiteDaysPerWeek).toBeNull()
    })

    it('clears the contract length when the engagement becomes permanent', async () => {
        await editApp(app, tracker.id, { engagement: 'permanent' })
        expect((await read(tracker.id)).jobListing).toMatchObject({
            engagementType: 'permanent',
            contractLengthMonths: null,
        })
    })

    it('sets the description from a file and clears it with an empty value', async () => {
        const file = await textFile('description.md', '# The job\n\nShip things.\n')
        await editApp(app, tracker.id, { description: file })
        expect(await description()).toBe('# The job\n\nShip things.')
        await editApp(app, tracker.id, { description: '' })
        expect(await description()).toBeNull()
    })

    it('saves notes on the application and leaves the listing alone', async () => {
        const before = await app.call('jobListing:get', listingId)
        await editApp(app, tracker.id, { notes: '  Ask about **on-call**.' })
        expect((await read(tracker.id)).notes).toBe('  Ask about **on-call**.')
        expect((await app.call('jobListing:get', listingId))?.objectUpdated).toEqual(
            before?.objectUpdated,
        )
        await editApp(app, tracker.id, { notes: '   ' })
        expect((await read(tracker.id)).notes).toBeNull()
    })

    it('saves the origin by value or label, else as given, and leaves the notes alone', async () => {
        await editApp(app, tracker.id, { notes: 'Call back' })
        await editApp(app, tracker.id, { origin: 'Online job board' })
        expect(await read(tracker.id)).toMatchObject({ origin: 'jobBoard', notes: 'Call back' })
        await editApp(app, tracker.id, { origin: 'Union hall' })
        expect((await read(tracker.id)).origin).toBe('Union hall')
        await editApp(app, tracker.id, { notes: 'Called' })
        expect((await read(tracker.id)).origin).toBe('Union hall')
        await editApp(app, tracker.id, { origin: '' })
        expect(await read(tracker.id)).toMatchObject({ origin: null, notes: 'Called' })
    })

    it('refuses no flags, and the handler refuses an empty title', async () => {
        const none = await failure(() => editApp(app, tracker.id, {}))
        expect(none.message).toMatch(/^Nothing to change\. Give --title, --company, /)
        expect(none.exitCode).toBe(2)
        expect((await failure(() => editApp(app, tracker.id, { title: '' }))).message).toBe(
            'job title is required',
        )
        expect((await read(tracker.id)).jobListing.jobTitle).toBe('Engineer')
    })

    it('takes skills as name[:years] and clears them with an empty value', async () => {
        await editApp(app, tracker.id, { skills: 'TypeScript:3, Go' })
        expect((await read(tracker.id)).jobListing.skills).toEqual([
            { name: 'TypeScript', years: 3 },
            { name: 'Go', years: null },
        ])
        await editApp(app, tracker.id, { skills: '' })
        expect((await read(tracker.id)).jobListing.skills).toEqual([])
    })

    it('keeps a colon in a skill name and leaves the years range to the app', async () => {
        await editApp(app, tracker.id, { skills: 'ISO 27001:2022 cert, Go:2' })
        expect((await read(tracker.id)).jobListing.skills).toEqual([
            { name: 'ISO 27001:2022 cert', years: null },
            { name: 'Go', years: 2 },
        ])
        const err = await failure(() => editApp(app, tracker.id, { skills: 'Go:99' }))
        expect(err.message).toBe('skills must be a list of names with valid years')
    })
})

describe('moving and deleting an application', () => {
    it('moves to another search, and says when it is there already', async () => {
        const fall = await makeJobSearch({ name: 'Fall' })
        const moved = await moveApp(app, tracker.id, 'fall')
        expect(moved.text).toBe(`Moved ${tracker.id.slice(0, 8)}  Engineer — Initech  to Fall`)
        expect((await read(tracker.id)).jobSearchId).toBe(fall.id)
        const again = await moveApp(app, tracker.id, 'Fall')
        expect(again.text).toBe(`${tracker.id.slice(0, 8)}  Engineer — Initech is already in Fall`)
    })

    it('needs --yes, deletes with the timeline, and the printed restore brings it back', async () => {
        await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id, status: 'Applied' })
        const refused = await failure(() => deleteApp(app, tracker.id, {}))
        expect(refused.message).toBe(
            'This also deletes its job listing and its timeline (1 step). Run again with --yes to delete.',
        )
        expect(await app.call('applicationTracker:get', tracker.id)).not.toBeNull()

        const output = await deleteApp(app, tracker.id, { yes: true })
        expect(output.text).toBe(
            `Deleted ${tracker.id.slice(0, 8)}  Engineer — Initech. Linked files stay where they are.\n` +
                `Undo with: two-weeks restore application ${tracker.id}`,
        )
        expect(await app.call('applicationTracker:get', tracker.id)).toBeNull()
        await undo(output)
        expect((await read(tracker.id)).statuses).toHaveLength(1)
        expect(searchId).toBe((await read(tracker.id)).jobSearchId)
    })
})

describe('people on an application', () => {
    it('adds a contact with a role, and a second add gets the handler error', async () => {
        const contact = await makeContact({ firstName: 'Priya', lastName: 'Shah' })
        const output = await addAppContact(app, tracker.id, contact.id.slice(0, 8), {
            role: 'recruiter',
        })
        expect(output.text).toBe(
            `Added Priya Shah (recruiter) to ${tracker.id.slice(0, 8)}  Engineer — Initech`,
        )
        expect((await read(tracker.id)).contacts).toMatchObject([
            { contactId: contact.id, role: 'recruiter' },
        ])
        const again = await failure(() => addAppContact(app, tracker.id, contact.id, {}))
        expect(again.message).toBe('That person is already on this application')
    })

    it('changes the role, removes the person, and the restore puts them back', async () => {
        const contact = await makeContact({ firstName: 'Sam', lastName: null })
        const link = await makeApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
        })
        const edited = await editAppContact(app, tracker.id, contact.id.slice(0, 6), {
            role: 'hiring manager',
        })
        expect(edited.text).toBe(
            `Updated Sam (hiring manager) on ${tracker.id.slice(0, 8)}  Engineer — Initech`,
        )
        expect((await read(tracker.id)).contacts[0]?.role).toBe('hiring manager')

        const output = await removeAppContact(app, tracker.id, contact.id)
        expect(output.text).toBe(
            `Removed Sam from ${tracker.id.slice(0, 8)}  Engineer — Initech\n` +
                `Undo with: two-weeks restore app-contact ${link.id}`,
        )
        expect((await read(tracker.id)).contacts).toHaveLength(0)
        await undo(output)
        expect((await read(tracker.id)).contacts.map((c) => c.id)).toEqual([link.id])
    })
})

describe('pros and cons', () => {
    it('adds at weight 3 by default and edits the weight', async () => {
        const output = await addProCon(app, tracker.id, 'pro', 'Great team', {})
        const id = (output.data as { id: string }).id
        expect(output.text).toBe(
            `Added ${id.slice(0, 8)}  pro "Great team" (3) to ${tracker.id.slice(0, 8)}  Engineer — Initech`,
        )
        expect((await read(tracker.id)).prosCons).toMatchObject([
            { id, side: 'pro', title: 'Great team', weight: 3 },
        ])
        const edited = await editProCon(app, tracker.id, id.slice(0, 8), { weight: '5' })
        expect(edited.text).toBe(`Updated ${id.slice(0, 8)}  pro "Great team" (5)`)
        expect((await read(tracker.id)).prosCons[0]?.weight).toBe(5)
        const tooHeavy = await failure(() => editProCon(app, tracker.id, id, { weight: '6' }))
        expect(tooHeavy.message).toBe('weight 6 is not 1 to 5')
        const cleared = await failure(() => editProCon(app, tracker.id, id, { weight: '' }))
        expect(cleared.message).toBe('--weight takes a number from 1 to 5')
        expect(cleared.exitCode).toBe(2)
    })

    it('deletes one of yours, and the restore brings it back', async () => {
        const id = (
            (await addProCon(app, tracker.id, 'con', 'Long commute', {})).data as {
                id: string
            }
        ).id
        const output = await deleteProCon(app, tracker.id, id)
        expect(output.text).toBe(
            `Deleted ${id.slice(0, 8)}  con "Long commute" (3)\nUndo with: two-weeks restore procon ${id}`,
        )
        expect((await read(tracker.id)).prosCons).toHaveLength(0)
        await undo(output)
        expect((await read(tracker.id)).prosCons.map((p) => p.id)).toEqual([id])
    })

    it('refuses to change or delete a rule match', async () => {
        const ruleId = await app.call('proConRule:create', {
            side: 'con',
            title: 'Hybrid',
            weight: 2,
            condition: { type: 'workplaceIs', value: 'hybrid' },
        })
        const message =
            '"Hybrid" comes from a pro/con rule in Settings, so it can\'t be changed here. Change the rule instead.'
        expect(
            (await failure(() => editProCon(app, tracker.id, ruleId, { weight: '1' }))).message,
        ).toBe(message)
        expect((await failure(() => deleteProCon(app, tracker.id, ruleId))).message).toBe(message)
    })
})

describe('application questions', () => {
    it('keeps an answer file as written, less its final line break', async () => {
        const file = await textFile('answer.txt', '  Because.\nReally.\n')
        const output = await addQuestion(app, tracker.id, 'Why us?', {
            'answer-file': file,
            limit: '200',
        })
        const id = (output.data as { id: string }).id
        expect(output.text).toBe(
            `Added ${id.slice(0, 8)}  "Why us?" (18 / 200) to ${tracker.id.slice(0, 8)}  Engineer — Initech`,
        )
        expect((await read(tracker.id)).questions).toMatchObject([
            { question: 'Why us?', answer: '  Because.\nReally.', characterLimit: 200 },
        ])
    })

    it('clears the limit and sets blocking', async () => {
        const q = await makeApplicationQuestion({
            applicationTrackerId: tracker.id,
            characterLimit: 100,
        })
        const edited = await editQuestion(app, tracker.id, q.id.slice(0, 8), { limit: '' })
        expect(edited.text).toBe(`Updated ${q.id.slice(0, 8)}  "Why us?" (0)`)
        expect((await read(tracker.id)).questions[0]?.characterLimit).toBeNull()
        await editQuestion(app, tracker.id, q.id, { block: true })
        expect((await read(tracker.id)).questions[0]?.blockOverLimit).toBe(true)
    })

    it('deletes a question, and the restore brings it back', async () => {
        const q = await makeApplicationQuestion({ applicationTrackerId: tracker.id })
        const output = await deleteQuestion(app, tracker.id, q.id)
        expect(output.text).toBe(
            `Deleted ${q.id.slice(0, 8)}  "Why us?" (0)\nUndo with: two-weeks restore question ${q.id}`,
        )
        expect((await read(tracker.id)).questions).toHaveLength(0)
        await undo(output)
        expect((await read(tracker.id)).questions.map((x) => x.id)).toEqual([q.id])
    })
})

describe('linked documents', () => {
    let root: string

    beforeEach(async () => {
        root = path.join(testDir(), 'resumes')
        await rm(root, { recursive: true, force: true })
        initDocumentStore({
            defaultFolder: root,
            startersFolder: path.resolve('typst-templates/starters'),
            trash: (target) => rm(target, { recursive: true }),
        })
        await mkdir(path.join(root, 'letters', 'Initech'), { recursive: true })
        await writeFile(
            path.join(root, 'letters', 'Initech', 'document.md'),
            '---\nid: letter-1\nkind: cover-letter\n---\n\nDear Initech\n',
        )
        await writeFile(path.join(root, 'letters', 'Initech', 'pandoc-template.typ'), '$body$')
    })

    it('links a folder document as its own kind, and unlinks it with a restore', async () => {
        const output = await linkDocument(app, tracker.id, 'letters\\Initech', {})
        const linkId = (output.data as { id: string }).id
        expect(output.text).toBe(
            `Linked ${linkId.slice(0, 8)}  cover-letter letters/Initech to ${tracker.id.slice(0, 8)}  Engineer — Initech`,
        )
        expect((await read(tracker.id)).documents).toMatchObject([
            { id: linkId, kind: 'cover-letter', documentId: 'letter-1' },
        ])

        const unlinked = await unlinkDocument(app, tracker.id, linkId)
        expect(unlinked.text).toBe(
            `Unlinked ${linkId.slice(0, 8)}  Initech from ${tracker.id.slice(0, 8)}  Engineer — Initech. The file stays where it is.\n` +
                `Undo with: two-weeks restore document ${linkId}`,
        )
        expect((await read(tracker.id)).documents).toHaveLength(0)
        await undo(unlinked)
        expect((await read(tracker.id)).documents.map((d) => d.id)).toEqual([linkId])
    })

    it('creates a document from another and links it, saying where it went', async () => {
        const output = await newDocument(app, tracker.id, '  Tailored  ', {
            kind: 'cover-letter',
            from: 'letters/Initech',
        })
        const file = output.data as { path: string }
        expect(file.path).toContain('Tailored')
        expect(output.text).toBe(
            `Created cover-letter ${file.path} for ${tracker.id.slice(0, 8)}  Engineer — Initech`,
        )
        expect((await read(tracker.id)).documents).toMatchObject([{ kind: 'cover-letter' }])
    })

    it('marks a link sent and clears it with --off', async () => {
        const link = await makeApplicationDocument({
            applicationTrackerId: tracker.id,
            fileName: 'resume.pdf',
            fileHash: 'hash',
        })
        const sent = await setDocumentSent(app, tracker.id, link.id, true)
        expect(sent.text).toMatch(/^Sent \w{3} \d{1,2}, \d{4}: \w{8} {2}resume\.pdf$/)
        expect((await read(tracker.id)).documents[0]?.sentAt).toBeInstanceOf(Date)
        const cleared = await setDocumentSent(app, tracker.id, link.id, false)
        expect(cleared.text).toBe(`Not sent: ${link.id.slice(0, 8)}  resume.pdf`)
        expect((await read(tracker.id)).documents[0]?.sentAt).toBeNull()
    })
})

describe('showing what can be edited', () => {
    it('prints the ids of steps, people, pros and cons, questions and documents, and notes', async () => {
        const step = await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            status: 'Applied',
            eventDate: new Date(2026, 9, 3).toISOString(),
            completed: true,
        })
        const contact = await makeContact({ firstName: 'Priya', lastName: 'Shah' })
        await makeApplicationContact({ applicationTrackerId: tracker.id, contactId: contact.id })
        const pro = (
            (await addProCon(app, tracker.id, 'pro', 'Great team', {})).data as { id: string }
        ).id
        const ruleId = await app.call('proConRule:create', {
            side: 'con',
            title: 'Hybrid',
            weight: 2,
            condition: { type: 'workplaceIs', value: 'hybrid' },
        })
        const q = await makeApplicationQuestion({ applicationTrackerId: tracker.id })
        const doc = await makeApplicationDocument({
            applicationTrackerId: tracker.id,
            fileName: 'resume.pdf',
            fileHash: 'hash',
        })
        await editApp(app, tracker.id, { notes: 'Call back Friday' })

        const { text, data } = await showApp(app, tracker.id)
        expect((data as ApplicationTracker).id).toBe(tracker.id)
        // The tracker carries only the search's id; show looks the name up (sc-475).
        expect(text).toMatch(/search +Spring/)
        const short = (id: string) => id.slice(0, 8)
        expect(text).toContain(`  ${short(step.id)}  ✓ 2026-10-03  Applied`)
        expect(text).toContain('Notes\n\nCall back Friday')
        expect(text).toContain(`People\n  ${short(contact.id)}  Priya Shah  (recruiter)`)
        expect(text).toContain(`  ${short(pro)}  pro  3  Great team`)
        expect(text).toContain(`  ${short(ruleId)}  con  2  Hybrid  (auto, from a rule)`)
        expect(text).toContain(`Questions\n  ${short(q.id)}  Why us?  (0)`)
        expect(text).toContain(`Documents\n  ${short(doc.id)}  resume        resume.pdf`)
        expect(text).toContain('onsite     3 days a week')
        expect(text).toContain('contract   6 months')
        // New sections sit between the timeline and the description.
        expect(text.indexOf('Notes')).toBeGreaterThan(text.indexOf('Timeline'))
        expect(text.indexOf('Questions')).toBeLessThan(text.indexOf('Description'))
    })

    it('says when same-named files were attached, before when they were sent (sc-821)', async () => {
        const attach = (fileName: string, day: number, sentAt: string | null = null) =>
            makeApplicationDocument({
                applicationTrackerId: tracker.id,
                fileName,
                fileHash: `${fileName}-${day}`,
                objectCreated: new Date(2026, 9, day).toISOString(),
                sentAt,
            })
        await attach('resume.pdf', 5, new Date(2026, 10, 2).toISOString())
        await attach('resume.pdf', 6)
        await attach('other.pdf', 6)

        const { text } = await showApp(app, tracker.id)
        const lines = text.split('\n').filter((l) => l.includes('.pdf'))
        expect(lines).toHaveLength(3)
        expect(lines.find((l) => l.includes('Oct 5'))).toMatch(
            / {2}Attached Oct 5, 2026 {2}Sent Nov 2, 2026$/,
        )
        expect(lines.find((l) => l.includes('Oct 6'))).toMatch(
            /resume\.pdf.* {2}Attached Oct 6, 2026$/,
        )
        expect(lines.find((l) => l.includes('other.pdf'))).not.toContain('Attached')
    })
})
