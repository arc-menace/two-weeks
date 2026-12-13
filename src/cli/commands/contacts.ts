// `contacts`: people, where they work and how to reach them.
import {
    contactDraftOf,
    contactFromDraft,
    emptyContactDraft,
    newContactFromDraft,
    type ContactDraft,
} from '../../drafts/contactDraft'
import { CONTACT_METHODS, contactFullName, contactMethodLabel, type Contact } from '../../models'
import { CliError, type Connection } from '../connection'
import { byNameOrId, plural, shortId, table } from '../format'
import { describeTracker } from '../lookup'
import {
    choiceValue,
    flagPair,
    requireYes,
    textValue,
    undoLine,
    usageError,
    YES,
    type Command,
    type Output,
    type Values,
} from '../spec'
import { resolveCompany } from './companies'

/** By full name (any case) when only one has it, else by id. */
export function resolveContact(contacts: Contact[], given: string): Contact {
    return byNameOrId(contacts, given, 'contact', contactFullName)
}

const describeContact = (c: Contact) =>
    `${shortId(c.id)}  ${contactFullName(c)}${c.company ? ` (${c.company.name})` : ''}`

/** The applications and jobs they're linked to, which a delete takes them off. */
async function linksOf(app: Connection, contactId: string) {
    const [trackers, experiences] = await Promise.all([
        app.call('applicationTracker:getAll'),
        app.call('workExperience:getAll'),
    ])
    const applications = trackers.flatMap((t) =>
        t.contacts
            .filter((c) => c.contactId === contactId)
            .map((c) => ({ id: t.id, description: describeTracker(t), role: c.role })),
    )
    const references = experiences.flatMap((e) =>
        e.references
            .filter((r) => r.contact.id === contactId)
            .map((r) => ({
                id: e.id,
                description: `${e.title}${e.company ? ` — ${e.company.name}` : ''}`,
                relationship: r.relationship,
            })),
    )
    return { applications, references }
}

export async function listContacts(app: Connection): Promise<Output> {
    const contacts = (await app.call('contact:getAll')).sort((a, b) =>
        contactFullName(a).localeCompare(contactFullName(b)),
    )
    const text = contacts.length
        ? table(
              ['ID', 'NAME', 'TITLE', 'WORKS AT', 'EMAIL', 'PHONE'],
              contacts.map((c) => [
                  shortId(c.id),
                  contactFullName(c),
                  c.jobTitle ?? '',
                  c.company?.name ?? '',
                  c.email ?? '',
                  c.phone ?? '',
              ]),
          )
        : 'No contacts.'
    return { data: contacts, text }
}

export async function showContact(app: Connection, given: string): Promise<Output> {
    const contact = resolveContact(await app.call('contact:getAll'), given)
    const links = await linksOf(app, contact.id)
    const prefers = contact.preferredContactMethod
    const facts: [string, string | null][] = [
        ['id', contact.id],
        ['title', contact.jobTitle],
        ['works at', contact.company && `${contact.company.name} (${shortId(contact.company.id)})`],
        ['email', contact.email],
        ['phone', contact.phone],
        ['profile', contact.profileUrl],
        ['prefers', prefers && contactMethodLabel(prefers)],
        ['reference', contact.agreedToBeReference ? 'Agreed to be a reference' : null],
    ]
    const lines = [
        contactFullName(contact),
        '',
        ...facts.filter(([, v]) => v).map(([k, v]) => `${k.padEnd(10)}${v}`),
        '',
        'Applications',
        ...(links.applications.length
            ? links.applications.map(
                  (a) => `  ${shortId(a.id)}  ${a.description}${a.role ? `  (${a.role})` : ''}`,
              )
            : ['  None.']),
        '',
        'Reference on',
        ...(links.references.length
            ? links.references.map(
                  (r) =>
                      `  ${shortId(r.id)}  ${r.description}${r.relationship ? `  (${r.relationship})` : ''}`,
              )
            : ['  None.']),
    ]
    if (contact.notes) lines.push('', 'Notes', '', contact.notes)
    return { data: { ...contact, ...links }, text: lines.join('\n') }
}

/** The given flags as modal fields ('' for a cleared one); a flag left out is absent. */
async function draftFlags(app: Connection, values: Values): Promise<Partial<ContactDraft>> {
    const texts = {
        firstName: textValue(values, 'first'),
        lastName: textValue(values, 'last'),
        jobTitle: textValue(values, 'title'),
        email: textValue(values, 'email'),
        phone: textValue(values, 'phone'),
        profileUrl: textValue(values, 'profile'),
        notes: textValue(values, 'notes'),
        preferredContactMethod: choiceValue(values, 'prefers', CONTACT_METHODS),
    }
    const flags: Partial<ContactDraft> = {}
    for (const [key, value] of Object.entries(texts) as [keyof typeof texts, string | null][])
        if (value !== undefined) flags[key] = value ?? ''
    const agreed = flagPair(values, 'reference', 'no-reference')
    if (agreed !== undefined) flags.agreedToBeReference = agreed
    const company = textValue(values, 'company')
    if (company !== undefined)
        flags.companyId = company && resolveCompany(await app.call('company:getAll'), company).id
    return flags
}

// Through the modal's own draft, so trimming, blanks and phone formatting (JRN-REF-12) match.
export async function addContact(app: Connection, values: Values): Promise<Output> {
    const draft = { ...emptyContactDraft(), ...(await draftFlags(app, values)) }
    const id = await app.call('contact:create', newContactFromDraft(draft))
    const contact = await app.call('contact:get', id)
    if (!contact) throw new CliError(`Contact ${id} not found after create`)
    return { data: contact, text: `Added ${describeContact(contact)}` }
}

export async function editContact(app: Connection, given: string, values: Values): Promise<Output> {
    const flags = await draftFlags(app, values)
    if (Object.keys(flags).length === 0)
        usageError(
            'Nothing to change. Give --first, --last, --title, --company, --email, --phone, ' +
                '--profile, --prefers, --reference, --no-reference or --notes.',
        )
    const current = resolveContact(await app.call('contact:getAll'), given)
    const draft = { ...contactDraftOf(current), ...flags }
    const saved = await app.call('contact:update', contactFromDraft(current.id, draft))
    return { data: saved, text: `Updated ${describeContact(saved)}` }
}

export async function deleteContact(
    app: Connection,
    given: string,
    values: Values,
): Promise<Output> {
    const contact = resolveContact(await app.call('contact:getAll'), given)
    const { applications, references } = await linksOf(app, contact.id)
    // Counted as the modal's prompt counts them: jobs once each, applications once each.
    const jobs = new Set(references.map((r) => r.id)).size
    const apps = new Set(applications.map((a) => a.id)).size
    const on = [
        jobs > 0 ? `a reference on ${plural(jobs, 'job')}` : null,
        apps > 0 ? `${plural(apps, 'application')}` : null,
    ].filter(Boolean)
    if (on.length > 0) requireYes(values, `them from ${on.join(' and ')}`)

    if (!(await app.call('contact:delete', contact.id)))
        throw new CliError(`No contact with id ${contact.id}`)
    const undo = undoLine('contact', contact.id)
    return {
        data: { id: contact.id, applications: apps, references: jobs, restore: undo.restore },
        text: `Deleted ${describeContact(contact)}\n${undo.text}`,
    }
}

export async function clearPhoto(app: Connection, given: string): Promise<Output> {
    const contact = resolveContact(await app.call('contact:getAll'), given)
    const saved = await app.call('contact:clearPhoto', contact.id)
    return { data: saved, text: `Removed the photo of ${describeContact(saved)}` }
}

const CONTACT_OPTIONS = {
    first: { type: 'string' },
    last: { type: 'string' },
    title: { type: 'string' },
    company: { type: 'string' },
    email: { type: 'string' },
    phone: { type: 'string' },
    profile: { type: 'string' },
    prefers: { type: 'string' },
    reference: { type: 'boolean' },
    'no-reference': { type: 'boolean' },
    notes: { type: 'string' },
} as const

const CONTACT_HELP =
    '--first <name>  --last <name>  --title <job title>  --company <name|id> (works at)\n' +
    `--email <address>  --phone <number>  --profile <url>  --prefers ${CONTACT_METHODS.join('|')}\n` +
    '--reference | --no-reference (agreed to be a reference)  --notes <text>'

export const commands: Command[] = [
    {
        usage: 'contacts list',
        summary: 'Everyone in the journal and on applications, by name',
        run: (app) => listContacts(app),
    },
    {
        usage: 'contacts show <contact>',
        summary: "One contact (full name or id) and the applications and jobs they're on",
        run: (app, [contact]) => showContact(app, contact!),
    },
    {
        usage: 'contacts add',
        summary: 'Add a contact',
        help: CONTACT_HELP,
        options: CONTACT_OPTIONS,
        run: (app, _args, v) => addContact(app, v),
    },
    {
        usage: 'contacts edit <contact>',
        summary: 'Change a contact; an empty value clears a field',
        help: CONTACT_HELP,
        options: CONTACT_OPTIONS,
        run: (app, [contact], v) => editContact(app, contact!, v),
    },
    {
        usage: 'contacts delete <contact>',
        summary: 'Delete a contact, taking them off applications and references',
        help: "--yes (they're on applications or references)",
        options: YES,
        run: (app, [contact], v) => deleteContact(app, contact!, v),
    },
    {
        usage: 'contacts photo clear <contact>',
        summary: 'Remove the photo (choosing one is in the app)',
        run: (app, [contact]) => clearPhoto(app, contact!),
    },
]
