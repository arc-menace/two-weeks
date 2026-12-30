// Takes the full id, as the delete or `trash list` printed it: no channel resolves a deleted row's prefix.
import type { CompanyDeletion } from '../../models'
import type { DataChannel } from '../../main/ipc/channels'
import { CliError, type Connection } from '../connection'
import { shortId } from '../format'
import { textValue, usageError, type Command, type Values } from '../spec'

type RestoreChannel = Extract<DataChannel, `${string}:restore` | `${string}:restoreInto`>

/** Kind names as deletes print them, to the channel that undoes each. */
export const RESTORE_KINDS = {
    application: 'applicationTracker:restore',
    step: 'applicationTrackerStatus:restore',
    search: 'jobSearch:restore',
    company: 'company:restore',
    location: 'companyLocation:restore',
    contact: 'contact:restore',
    'app-contact': 'applicationContact:restore',
    procon: 'applicationProCon:restore',
    question: 'applicationQuestion:restore',
    document: 'applicationDocument:restore',
    job: 'workExperience:restore',
    highlight: 'journalEntry:restore',
    education: 'education:restore',
    cert: 'certification:restore',
    award: 'award:restore',
    skill: 'skill:restore',
    reference: 'workExperienceReference:restore',
    status: 'applicationStatusOption:restore',
    rule: 'proConRule:restore',
    pay: 'compensation:restoreInto',
} as const satisfies Record<string, RestoreChannel>

export type RestoreKind = keyof typeof RESTORE_KINDS

/** Each kind by the table its channel restores, which is how `trash:list` names a row. */
export const KIND_OF_TABLE: Readonly<Record<string, RestoreKind>> = Object.fromEntries(
    Object.entries(RESTORE_KINDS).map(
        ([kind, channel]) => [channel.split(':')[0]!, kind as RestoreKind] as const,
    ),
)

const isKind = (kind: string): kind is RestoreKind => Object.hasOwn(RESTORE_KINDS, kind)

function companyDeletion(values: Values): CompanyDeletion | null {
    const json = textValue(values, 'deletion')
    if (!json) return null
    try {
        return JSON.parse(json) as CompanyDeletion
    } catch {
        usageError('--deletion must be the JSON the delete printed')
    }
}

/** Which slot a restored package goes back into. */
function payOwner(values: Values) {
    const listing = textValue(values, 'listing')
    const step = textValue(values, 'step')
    if (!!listing === !!step)
        usageError('Give --listing <id> or --step <id>, as the delete printed')
    return listing ? ({ listingId: listing } as const) : ({ stepId: step! } as const)
}

export async function restore(
    app: Connection,
    kind: string,
    id: string,
    values: Values,
): Promise<{ data: unknown; text: string }> {
    if (!isKind(kind))
        usageError(`Can't restore "${kind}". Kinds: ${Object.keys(RESTORE_KINDS).join(', ')}`)
    let restored: boolean
    if (kind === 'step') {
        const after = textValue(values, 'after')
        restored = await app.call('applicationTrackerStatus:restore', id, after ?? null)
    } else if (kind === 'company') {
        restored = await app.call('company:restore', id, companyDeletion(values))
    } else if (kind === 'pay') {
        restored = await app.call('compensation:restoreInto', payOwner(values), id)
    } else {
        restored = await app.call(RESTORE_KINDS[kind], id)
    }
    if (!restored) throw new CliError(`Nothing to restore: no deleted ${kind} with id ${id}`)
    const twin = kind === 'status' ? await statusNamedAs(app, id) : null
    const text = `Restored ${kind} ${shortId(id)}`
    return {
        data: { kind, id, restored, ...(twin && { duplicateOf: twin.id }) },
        text: twin
            ? `${text}\nThere is another status named "${twin.status}". To remove it: two-weeks statuses delete ${shortId(twin.id)}`
            : text,
    }
}

/** Another status with the restored one's name, as after `statuses reset`. */
async function statusNamedAs(app: Connection, id: string) {
    const all = await app.call('applicationStatusOption:getAll')
    const name = all.find((o) => o.id === id)?.status.toLowerCase()
    return all.find((o) => o.id !== id && o.status.toLowerCase() === name) ?? null
}

export const commands: Command[] = [
    {
        usage: 'restore <kind> <id>',
        summary: 'Undo a delete, as the delete printed it (the full id)',
        help:
            `kinds: ${Object.keys(RESTORE_KINDS).join(', ')}\n` +
            '--after <stepId> (step)  --deletion <json> (company)  --listing <id> | --step <id> (pay)',
        options: {
            after: { type: 'string' },
            deletion: { type: 'string' },
            listing: { type: 'string' },
            step: { type: 'string' },
        },
        run: (app, [kind, id], v) => restore(app, kind!, id!, v),
    },
]
