// `apps pros`: the pros and cons the user wrote on an application.
import type { ApplicationProCon, ApplicationTracker } from '../../../models'
import {
    DEFAULT_WEIGHT,
    PRO_CON_SIDES,
    prosConsFor,
    type ProConEntry,
} from '../../../shared/prosCons'
import { payCurrency, payCurrencyLabel } from '../../../shared/compensation'
import { CliError, type Connection } from '../../connection'
import { resolveId, shortId } from '../../format'
import { describeTracker, loadBasics, resolveTracker } from '../../lookup'
import {
    intValue,
    textValue,
    undoLine,
    usageError,
    type Command,
    type Output,
    type Values,
} from '../../spec'

/** The user's own pros and cons plus the rules this application matches, as the pane lists them. */
export async function prosConsOf(
    app: Connection,
    tracker: ApplicationTracker,
    autoComplete: boolean,
) {
    const [rules, companies, user, trackers] = await Promise.all([
        app.call('proConRule:getAll'),
        app.call('company:getAll'),
        app.call('user:get'),
        app.call('applicationTracker:getAll'),
    ])
    const companyId = tracker.jobListing.company?.id
    // The tracker's copy of the company can be stale, as in the store's prosConsOf.
    const company = companies.find((c) => c.id === companyId) ?? null
    // Pay currency is picked per job search, as the app does for the active one.
    const search = trackers.filter((t) => t.jobSearchId === tracker.jobSearchId)
    const now = new Date()
    const currency = payCurrency(search, user?.currency ?? null, autoComplete, now)
    const labelCurrency = payCurrencyLabel(search, user?.currency ?? null, autoComplete, now)
    const subject = { tracker, company, autoComplete, currency, labelCurrency, now }
    return prosConsFor(tracker.prosCons, rules, subject)
}

/** Rule matches carry `rule:<ruleId>`; the rule id is what the CLI prints for them. */
export const entryId = (entry: ProConEntry) => entry.item?.id ?? entry.key.replace(/^rule:/, '')

/** One of the user's own; a rule's match is refused, since only its rule can change it. */
async function resolveOwnProCon(app: Connection, id: string, given: string) {
    const [tracker, basics] = await Promise.all([resolveTracker(app, id), loadBasics(app)])
    const entries = (await prosConsOf(app, tracker, basics.autoComplete)).map((e) => ({
        id: entryId(e),
        entry: e,
    }))
    const { entry } = resolveId(entries, given, 'pro or con', (e) => e.entry.title)
    if (!entry.item)
        throw new CliError(
            `"${entry.title}" comes from a pro/con rule in Settings, so it can't be changed here. Change the rule instead.`,
        )
    return { tracker, item: entry.item }
}

/** A weight can't be cleared, so an empty value is refused rather than read as the default. */
function weightValue(values: Values): number | undefined {
    const weight = intValue(values, 'weight')
    if (weight === null) usageError('--weight takes a number from 1 to 5')
    return weight
}

const proConLabel = (item: Pick<ApplicationProCon, 'side' | 'title' | 'weight'>) =>
    `${item.side} "${item.title}" (${item.weight})`

export async function addProCon(
    app: Connection,
    id: string,
    sideGiven: string,
    title: string,
    values: Values,
): Promise<Output> {
    const side = PRO_CON_SIDES.find((s) => s === sideGiven.trim().toLowerCase())
    if (!side) usageError(`The side must be one of: ${PRO_CON_SIDES.join(', ')}`)
    const weight = weightValue(values) ?? DEFAULT_WEIGHT
    const notes = textValue(values, 'notes') ?? null
    const tracker = await resolveTracker(app, id)
    const fields = { side, title: title.trim(), notes, weight }
    const newId = await app.call('applicationProCon:create', {
        applicationTrackerId: tracker.id,
        ...fields,
    })
    return {
        data: { id: newId, applicationTrackerId: tracker.id, ...fields },
        text: `Added ${shortId(newId)}  ${proConLabel(fields)} to ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

export async function editProCon(
    app: Connection,
    id: string,
    given: string,
    values: Values,
): Promise<Output> {
    const title = textValue(values, 'title')
    const notes = textValue(values, 'notes')
    const weight = weightValue(values)
    if (title === undefined && notes === undefined && weight === undefined)
        usageError('Nothing to change. Give --title, --notes, --weight')
    const { item } = await resolveOwnProCon(app, id, given)
    const updated = await app.call('applicationProCon:update', {
        ...item,
        // An empty title goes to the handler, which says why it can't be saved.
        title: title === undefined ? item.title : (title ?? ''),
        notes: notes === undefined ? item.notes : notes,
        weight: weight ?? item.weight,
    })
    return { data: updated, text: `Updated ${shortId(item.id)}  ${proConLabel(updated)}` }
}

export async function deleteProCon(app: Connection, id: string, given: string): Promise<Output> {
    const { item } = await resolveOwnProCon(app, id, given)
    const deleted = await app.call('applicationProCon:delete', item.id)
    const undo = undoLine('procon', item.id)
    return {
        data: { id: item.id, deleted, restore: undo.restore },
        text: `Deleted ${shortId(item.id)}  ${proConLabel(item)}\n${undo.text}`,
    }
}

export const commands: Command[] = [
    {
        usage: 'apps pros add <id> <side> <title>',
        summary: 'Add a pro or con (side: pro or con)',
        help: `--weight 1-5 (default ${DEFAULT_WEIGHT})  --notes <text>`,
        options: { weight: { type: 'string' }, notes: { type: 'string' } },
        run: (app, [id, side, title], v) => addProCon(app, id!, side!, title!, v),
    },
    {
        usage: 'apps pros edit <id> <proId>',
        summary: 'Change one of your pros or cons (not a rule match)',
        help: '--title <text>  --notes <text>  --weight 1-5',
        options: {
            title: { type: 'string' },
            notes: { type: 'string' },
            weight: { type: 'string' },
        },
        run: (app, [id, pro], v) => editProCon(app, id!, pro!, v),
    },
    {
        usage: 'apps pros delete <id> <proId>',
        summary: 'Delete one of your pros or cons',
        run: (app, [id, pro]) => deleteProCon(app, id!, pro!),
    },
]
