// `contacts` commands over a real socket and database, so writes go through the
// window's handlers and draft conversion. Organized by what a user relies on:
// what add and edit save, what show lists, and that a delete's undo restores links.
import { mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    addContact,
    clearPhoto,
    deleteContact,
    editContact,
    listContacts,
    showContact,
} from '../../../src/cli/commands/contacts'
import { restore } from '../../../src/cli/commands/restore'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import { shortId } from '../../../src/cli/format'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationContact,
    makeApplicationTracker,
    makeCompany,
    makeContact,
    makeUser,
    makeWorkExperience,
    makeWorkExperienceReference,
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
    await makeUser()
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

/** Runs the argv a delete printed, as `two-weeks restore ...` would. */
function runRestore(output: { data: unknown }) {
    const [, kind, id] = (output.data as { restore: string[] }).restore
    return restore(app, kind!, id!, {})
}

const onlyContact = async () => (await app.call('contact:getAll'))[0]

describe('what add and edit save', () => {
    it('formats a North American phone and links the company by name', async () => {
        const company = await makeCompany({ name: 'Acme' })
        const output = await addContact(app, {
            first: 'Jane',
            last: 'Doe',
            phone: '5551234567',
            company: 'acme',
        })
        expect(output.text).toMatch(/^Added \w{8} {2}Jane Doe \(Acme\)$/)
        expect(await onlyContact()).toMatchObject({
            phone: '(555) 123-4567',
            company: { id: company.id },
        })
    })

    it('saves an international number as typed', async () => {
        await addContact(app, { first: 'Ian', phone: '+44 20 7946 0958' })
        expect((await onlyContact())?.phone).toBe('+44 20 7946 0958')
    })

    it("shows the handler's error without a first name, and refuses an unknown method", async () => {
        expect((await failure(() => addContact(app, { last: 'Doe' }))).message).toBe(
            'first name is required',
        )
        expect(
            (await failure(() => addContact(app, { first: 'J', prefers: 'fax' }))).exitCode,
        ).toBe(2)
        expect(await app.call('contact:getAll')).toEqual([])
    })

    it('clears the company and leaves the fields not given alone', async () => {
        const company = await makeCompany()
        const contact = await makeContact({
            companyId: company.id,
            email: 'priya@acme.example',
            jobTitle: 'Recruiter',
        })
        const output = await editContact(app, contact.id, { company: '' })
        expect(output.text).toBe(`Updated ${shortId(contact.id)}  Priya Shah`)
        expect(await app.call('contact:get', contact.id)).toMatchObject({
            company: null,
            email: 'priya@acme.example',
            jobTitle: 'Recruiter',
            firstName: 'Priya',
        })
    })

    it('needs something to change', async () => {
        const contact = await makeContact()
        expect((await failure(() => editContact(app, contact.id, {}))).exitCode).toBe(2)
    })
})

describe('what list prints', () => {
    it('prints a table sorted by name, and says when there are none', async () => {
        expect((await listContacts(app)).text).toBe('No contacts.')
        const company = await makeCompany({ name: 'Acme' })
        const zed = await makeContact({ firstName: 'Zed', lastName: null })
        const priya = await makeContact({
            jobTitle: 'Recruiter',
            companyId: company.id,
            email: 'priya@acme.example',
            phone: '(555) 123-4567',
        })
        const cells = (await listContacts(app)).text.split('\n').map((line) => line.split(/ {2,}/))
        expect(cells).toEqual([
            ['ID', 'NAME', 'TITLE', 'WORKS AT', 'EMAIL', 'PHONE'],
            [
                shortId(priya.id),
                'Priya Shah',
                'Recruiter',
                'Acme',
                'priya@acme.example',
                '(555) 123-4567',
            ],
            [shortId(zed.id), 'Zed'],
        ])
    })
})

describe('what show lists', () => {
    it('prints every fact given, None for no links, and the notes', async () => {
        const company = await makeCompany({ name: 'Acme' })
        const contact = await makeContact({
            jobTitle: 'Recruiter',
            companyId: company.id,
            email: 'priya@acme.example',
            phone: '(555) 123-4567',
            profileUrl: 'https://example.com/priya',
            preferredContactMethod: 'email',
            agreedToBeReference: true,
            notes: 'Met at a meetup',
        })
        expect((await showContact(app, contact.id)).text).toBe(
            [
                'Priya Shah',
                '',
                `id        ${contact.id}`,
                'title     Recruiter',
                `works at  Acme (${shortId(company.id)})`,
                'email     priya@acme.example',
                'phone     (555) 123-4567',
                'profile   https://example.com/priya',
                'prefers   Email',
                'reference Agreed to be a reference',
                '',
                'Applications',
                '  None.',
                '',
                'Reference on',
                '  None.',
                '',
                'Notes',
                '',
                'Met at a meetup',
            ].join('\n'),
        )
    })

    it('lists the applications and jobs they are on, with role and relationship', async () => {
        const contact = await makeContact()
        const tracker = await makeApplicationTracker()
        await makeApplicationContact({ applicationTrackerId: tracker.id, contactId: contact.id })
        const job = await makeWorkExperience({ title: 'Engineer' })
        await makeWorkExperienceReference({ workExperienceId: job.id, contactId: contact.id })

        const { text } = await showContact(app, 'priya shah')
        expect(text).toContain(
            `  ${shortId(tracker.id)}  Software Engineer — no company  (recruiter)`,
        )
        expect(text).toContain(`  ${shortId(job.id)}  Engineer  (manager)`)
    })

    it('lists both when two contacts share the full name', async () => {
        await makeContact()
        await makeContact()
        expect((await failure(() => showContact(app, 'Priya Shah'))).message).toMatch(
            /^Priya Shah matches more than one contact:\n {2}\S+ {2}Priya Shah\n {2}\S+ {2}Priya Shah$/,
        )
    })
})

describe('deleting a contact', () => {
    it('needs --yes when they are on applications or references', async () => {
        const contact = await makeContact()
        await makeApplicationContact({ contactId: contact.id })
        await makeWorkExperienceReference({ contactId: contact.id })
        const err = await failure(() => deleteContact(app, contact.id, {}))
        expect([err.exitCode, err.message]).toEqual([
            2,
            'This also deletes them from a reference on 1 job and 1 application. Run again with --yes to delete.',
        ])
        expect(await app.call('contact:get', contact.id)).not.toBeNull()
    })

    it('takes them off their links, and the undo brings the links back', async () => {
        const contact = await makeContact()
        const link = await makeApplicationContact({ contactId: contact.id })
        const job = await makeWorkExperience()
        await makeWorkExperienceReference({ workExperienceId: job.id, contactId: contact.id })
        const links = async () => {
            const tracker = await app.call('applicationTracker:get', link.applicationTrackerId)
            const experiences = await app.call('workExperience:getAll')
            return [tracker?.contacts.length, experiences[0]?.references.length]
        }

        const output = await deleteContact(app, contact.id, { yes: true })
        expect(await links()).toEqual([0, 0])
        await runRestore(output)
        expect(await app.call('contact:get', contact.id)).not.toBeNull()
        expect(await links()).toEqual([1, 1])
    })

    it('deletes an unlinked contact without --yes, and restores it', async () => {
        const contact = await makeContact()
        const output = await deleteContact(app, contact.id, {})
        expect(output.text).toContain(`Undo with: two-weeks restore contact ${contact.id}`)
        expect(await app.call('contact:get', contact.id)).toBeNull()
        await runRestore(output)
        expect(await app.call('contact:get', contact.id)).not.toBeNull()
    })
})

describe('photos', () => {
    it('clears the photo', async () => {
        const contact = await makeContact({ photoFileName: 'face.png' })
        const output = await clearPhoto(app, contact.id)
        expect(output.text).toBe(`Removed the photo of ${shortId(contact.id)}  Priya Shah`)
        expect((await app.call('contact:get', contact.id))?.photoFileName).toBeNull()
    })
})
