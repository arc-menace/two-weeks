// `trash`: deleted rows still in the database, each with the command that brings it back.
import type { TrashEntry } from '../../models'
import { CliError, type Connection } from '../connection'
import { dayTime } from '../format'
import {
    choiceValue,
    dayValue,
    restoreCommand,
    type Command,
    type Output,
    type Values,
} from '../spec'
import { KIND_OF_TABLE, RESTORE_KINDS, type RestoreKind } from './restore'

const KINDS = Object.keys(RESTORE_KINDS) as RestoreKind[]

function kindOf(entry: TrashEntry): RestoreKind {
    const kind = KIND_OF_TABLE[entry.entity]
    if (!kind) throw new CliError(`The app listed a deleted ${entry.entity} this CLI can't restore`)
    return kind
}

/** What the restore needs besides the id; a company's move-to is stored main-side.
 *  A step with no `--after` goes first, which is right when nothing sorts before it. */
function extraOf(entry: TrashEntry): string[] {
    if (entry.afterStepId) return ['--after', entry.afterStepId]
    const slot = entry.removedFrom
    if (!slot) return []
    return 'listingId' in slot ? ['--listing', slot.listingId] : ['--step', slot.stepId]
}

export async function listTrash(app: Connection, values: Values): Promise<Output> {
    const kind = choiceValue(values, 'kind', KINDS)
    const since = dayValue(values, 'since')
    const rows = (await app.call('trash:list'))
        .map((entry) => ({ entry, kind: kindOf(entry) }))
        .filter((r) => !kind || r.kind === kind)
        .filter((r) => !since || r.entry.deletedAt >= since)
        .map(({ entry, kind }) => {
            const command = restoreCommand(kind, entry.id, extraOf(entry))
            return { kind, entry, command }
        })
    const text = rows.length
        ? rows
              .map(
                  (r) =>
                      `${dayTime(r.entry.deletedAt)}  ${r.kind}  ${r.entry.label}\n  ${r.command.text}`,
              )
              .join('\n')
        : 'Nothing deleted to restore.'
    const data = rows.map((r) => ({
        kind: r.kind,
        id: r.entry.id,
        label: r.entry.label,
        deletedAt: r.entry.deletedAt,
        restore: r.command.argv,
    }))
    return { data, text }
}

export const commands: Command[] = [
    {
        usage: 'trash list',
        summary: 'Deleted rows that can still be restored, newest first, with the command for each',
        help: `--kind <kind>  --since <yyyy-mm-dd>\nkinds: ${KINDS.join(', ')}`,
        options: { kind: { type: 'string' }, since: { type: 'string' } },
        run: (app, _args, v) => listTrash(app, v),
    },
]
