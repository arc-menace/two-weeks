// `journal refs`: links from a job to a contact; removing one leaves the contact.
import type { WorkExperience } from '../../../models'
import { experienceLabel } from '../../../shared/journal'
import type { Connection } from '../../connection'
import { resolveId, shortId } from '../../format'
import { textValue, undoLine, usageError, type Command, type Output, type Values } from '../../spec'
import { contactName, resolveJob } from './shared'

function resolveReference(job: WorkExperience, given: string) {
    return resolveId(job.references, given, 'reference', (r) => contactName(r.contact))
}

export async function addReference(
    app: Connection,
    jobId: string,
    contactId: string,
    values: Values,
): Promise<Output> {
    const relationship = textValue(values, 'relationship')
    const [job, contacts] = await Promise.all([resolveJob(app, jobId), app.call('contact:getAll')])
    const contact = resolveId(contacts, contactId, 'contact', contactName)
    const id = await app.call('workExperienceReference:create', {
        workExperienceId: job.id,
        contactId: contact.id,
        relationship: relationship ?? null,
    })
    const reference = (await app.call('workExperience:get', job.id))?.references.find(
        (r) => r.id === id,
    )
    return {
        data: reference ?? { id },
        text: `Added ${shortId(id)}  ${contactName(contact)} as a reference on ${experienceLabel(job)}`,
    }
}

export async function editReference(
    app: Connection,
    jobId: string,
    referenceId: string,
    values: Values,
): Promise<Output> {
    const relationship = textValue(values, 'relationship')
    if (relationship === undefined) usageError('Nothing to change. Give --relationship')
    const reference = resolveReference(await resolveJob(app, jobId), referenceId)
    const updated = await app.call('workExperienceReference:update', {
        id: reference.id,
        relationship,
    })
    return {
        data: updated,
        text: `Updated ${shortId(reference.id)}  ${contactName(updated.contact)} — ${updated.relationship ?? 'no relationship'}`,
    }
}

export async function removeReference(
    app: Connection,
    jobId: string,
    referenceId: string,
): Promise<Output> {
    const job = await resolveJob(app, jobId)
    const reference = resolveReference(job, referenceId)
    const deleted = await app.call('workExperienceReference:delete', reference.id)
    const undo = undoLine('reference', reference.id)
    return {
        data: { id: reference.id, deleted, restore: undo.restore },
        text: `Removed ${contactName(reference.contact)} from ${experienceLabel(job)}\n${undo.text}`,
    }
}

export const commands: Command[] = [
    {
        usage: 'journal refs add <jobId> <contactId>',
        summary: 'Add a contact as a reference on a job',
        help: '--relationship <text> (manager, peer, direct report, client, mentor or your own)',
        options: { relationship: { type: 'string' } },
        run: (app, [job, contact], v) => addReference(app, job!, contact!, v),
    },
    {
        usage: 'journal refs edit <jobId> <refId>',
        summary: "Change a reference's relationship",
        help: '--relationship <text>',
        options: { relationship: { type: 'string' } },
        run: (app, [job, ref], v) => editReference(app, job!, ref!, v),
    },
    {
        usage: 'journal refs remove <jobId> <refId>',
        summary: 'Remove a reference from a job (the contact stays)',
        run: (app, [job, ref]) => removeReference(app, job!, ref!),
    },
]
