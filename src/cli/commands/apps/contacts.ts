// `apps contacts`: the people on an application.
import { contactFullName } from '../../../models'
import type { Connection } from '../../connection'
import { resolveId, shortId } from '../../format'
import { describeTracker, resolveTracker } from '../../lookup'
import { textValue, undoLine, usageError, type Command, type Output, type Values } from '../../spec'

/** A person on the application, by their contact id. */
async function resolveLink(app: Connection, id: string, contactGiven: string) {
    const [tracker, contacts] = await Promise.all([
        resolveTracker(app, id),
        app.call('contact:getAll'),
    ])
    const linked = tracker.contacts.flatMap((link) => {
        const contact = contacts.find((c) => c.id === link.contactId)
        return contact ? [{ id: contact.id, link, contact }] : []
    })
    const found = resolveId(linked, contactGiven, 'person on this application', (l) =>
        contactFullName(l.contact),
    )
    return { tracker, ...found }
}

export async function addAppContact(
    app: Connection,
    id: string,
    contactGiven: string,
    values: Values,
): Promise<Output> {
    const role = textValue(values, 'role') ?? null
    const [tracker, contacts] = await Promise.all([
        resolveTracker(app, id),
        app.call('contact:getAll'),
    ])
    const contact = resolveId(contacts, contactGiven, 'contact', contactFullName)
    const linkId = await app.call('applicationContact:create', {
        applicationTrackerId: tracker.id,
        contactId: contact.id,
        role,
    })
    return {
        data: { id: linkId, applicationTrackerId: tracker.id, contactId: contact.id, role },
        text: `Added ${contactFullName(contact)}${role ? ` (${role})` : ''} to ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

export async function editAppContact(
    app: Connection,
    id: string,
    contactGiven: string,
    values: Values,
): Promise<Output> {
    const role = textValue(values, 'role')
    if (role === undefined) usageError('Nothing to change. Give --role')
    const { tracker, link, contact } = await resolveLink(app, id, contactGiven)
    const updated = await app.call('applicationContact:update', { id: link.id, role })
    return {
        data: updated,
        text: `Updated ${contactFullName(contact)}${role ? ` (${role})` : ''} on ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

export async function removeAppContact(
    app: Connection,
    id: string,
    contactGiven: string,
): Promise<Output> {
    const { tracker, link, contact } = await resolveLink(app, id, contactGiven)
    const deleted = await app.call('applicationContact:delete', link.id)
    const undo = undoLine('app-contact', link.id)
    return {
        data: { id: link.id, deleted, restore: undo.restore },
        text: `Removed ${contactFullName(contact)} from ${shortId(tracker.id)}  ${describeTracker(tracker)}\n${undo.text}`,
    }
}

export const commands: Command[] = [
    {
        usage: 'apps contacts add <id> <contactId>',
        summary: 'Put a contact on an application',
        help: '--role <text> (recruiter, hiring manager...)',
        options: { role: { type: 'string' } },
        run: (app, [id, contact], v) => addAppContact(app, id!, contact!, v),
    },
    {
        usage: 'apps contacts edit <id> <contactId>',
        summary: "Change a person's role on an application",
        help: '--role <text> ("" clears it)',
        options: { role: { type: 'string' } },
        run: (app, [id, contact], v) => editAppContact(app, id!, contact!, v),
    },
    {
        usage: 'apps contacts remove <id> <contactId>',
        summary: 'Take a person off an application (the contact stays)',
        run: (app, [id, contact]) => removeAppContact(app, id!, contact!),
    },
]
