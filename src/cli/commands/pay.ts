// Stated pay on a listing and offer or counter packages on a step.
import type { Compensation, CompensationCategory, PaySaved, PaySlot } from '../../models'
import { statusUpdateOf } from '../../shared/applicationStatus'
import { PAY_PERIODS, payHeadline, priorPackage } from '../../shared/compensation'
import { jobListingUpdateOf } from '../../shared/jobListing'
import {
    compensationCopyDraftOf,
    compensationDraftOf,
    compensationDraftProblem,
    compensationFromDraft,
    newItemDraft,
    type CompensationDraft,
    type CompensationFromDraft,
} from '../../drafts/compensationDraft'
import { CliError, type Connection } from '../connection'
import { shortId } from '../format'
import { describeTracker, resolveTracker } from '../lookup'
import {
    choiceValue,
    flagPair,
    textFileValue,
    textValue,
    undoLine,
    usageError,
    type Command,
    type Options,
    type Output,
    type Values,
} from '../spec'
import { describeStep, resolveStep } from './steps'

/** Through the owner's own save, as the window does, so a refused owner leaves the pay alone.
 *  `fromCompany` left out keeps a step's offer-or-counter flag as it is. */
async function savePay(
    app: Connection,
    owner: PaySlot,
    pay: CompensationFromDraft | null,
    fromCompany?: boolean,
): Promise<PaySaved<{ compensation: Compensation | null }>> {
    if ('listingId' in owner) {
        const listing = await app.call('jobListing:get', owner.listingId)
        if (!listing) throw new CliError(`No listing with id ${owner.listingId}`)
        return app.call('jobListing:saveWithPay', jobListingUpdateOf(listing), pay)
    }
    const step = await app.call('applicationTrackerStatus:get', owner.stepId)
    if (!step) throw new CliError(`No step with id ${owner.stepId}`)
    const update = {
        ...statusUpdateOf(step),
        compensationFromCompany: fromCompany ?? step.compensationFromCompany,
    }
    return app.call('applicationTrackerStatus:saveWithPay', update, pay)
}

async function writePackage(
    app: Connection,
    owner: PaySlot,
    pay: CompensationFromDraft,
    fromCompany?: boolean,
): Promise<Compensation> {
    const { compensation } = (await savePay(app, owner, pay, fromCompany)).owner
    if (!compensation) throw new CliError('The pay was not saved.')
    return compensation
}

/** The line that restores it, naming the package this save deleted. */
async function removePackage(app: Connection, owner: PaySlot) {
    const removed = (await savePay(app, owner, null)).removedCompensationId
    // Gone meanwhile (another window or command), so there is nothing here to restore.
    if (!removed) throw new CliError('That pay was already removed.')
    const extra = 'listingId' in owner ? ['--listing', owner.listingId] : ['--step', owner.stepId]
    return { id: removed, ...undoLine('pay', removed, extra) }
}

const FIGURE_FLAGS = ['base', 'bonus', 'sign-on', 'equity'] as const
const FIELD_FLAGS = ['currency', 'hours', 'notes', 'yearly', 'period', ...FIGURE_FLAGS] as const
const FLAG_LIST =
    '--base, --bonus, --sign-on, --equity, --period, --currency, --hours, --notes, --yearly, --package or --clear'

/** "120k-150k" as its two ends; a lone figure is the low end, as typed in the form. */
function splitRange(text: string): [string, string] {
    const match = /^(.+?)\s*(?:–|\.\.|-|\bto\b)\s*(.+)$/.exec(text)
    return match ? [match[1]!.trim(), match[2]!.trim()] : [text, '']
}

/** Sets the first item of `kind` from a typed figure, or removes them all for null.
 *  A trailing % makes it a percent (of base, unless the item says otherwise). */
function setFigure(
    draft: CompensationDraft,
    category: CompensationCategory,
    kind: string,
    text: string | null | undefined,
) {
    if (text === undefined) return
    if (text === null) {
        draft.items = draft.items.filter((i) => i.kind !== kind)
        return
    }
    let item = draft.items.find((i) => i.kind === kind)
    if (!item) {
        item = newItemDraft(category, kind)
        draft.items.push(item)
    }
    item.measure = text.endsWith('%') ? 'percent' : 'amount'
    ;[item.min, item.max] = splitRange(text)
}

const PERIODS = PAY_PERIODS.map((p) => p.value)

/** The package with the flags applied, through the pay form's own draft and checks.
 *  Null when nothing is left to save. */
async function payFromFlags(
    start: CompensationDraft,
    values: Values,
): Promise<CompensationFromDraft | null> {
    const json = await textFileValue(values, 'package')
    if (json !== undefined) {
        if (json === null) usageError('--package takes a file path, or - for stdin')
        let parsed: unknown
        try {
            parsed = JSON.parse(json)
        } catch {
            usageError('--package must be a compensation package as JSON')
        }
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
            usageError('--package must be a compensation package as JSON')
        // The handler checks the package, as it does for the window.
        return parsed as CompensationFromDraft
    }

    const draft = start
    const currency = textValue(values, 'currency')
    if (currency !== undefined) draft.currency = currency ?? ''
    const hours = textValue(values, 'hours')
    if (hours !== undefined) draft.hoursPerWeek = hours ?? ''
    const notes = textValue(values, 'notes')
    if (notes !== undefined) draft.notes = notes ?? ''
    const yearly = textValue(values, 'yearly')
    if (yearly !== undefined)
        [draft.overrideMin, draft.overrideMax] = yearly ? splitRange(yearly) : ['', '']

    setFigure(draft, 'pay', 'base', textValue(values, 'base'))
    setFigure(draft, 'pay', 'bonus', textValue(values, 'bonus'))
    setFigure(draft, 'pay', 'signOn', textValue(values, 'sign-on'))
    setFigure(draft, 'pay', 'equity', textValue(values, 'equity'))

    const period = choiceValue(values, 'period', PERIODS)
    if (period === null) usageError(`--period must be one of: ${PERIODS.join(', ')}`)
    if (period) {
        const base = draft.items.find((i) => i.kind === 'base')
        if (!base) usageError("--period is the base pay's; give --base too")
        base.period = period
    }

    // The form's save check (COMP-11), so a bad figure says so rather than saving as blank.
    const problem = compensationDraftProblem(draft)
    if (problem) throw new CliError(problem)
    return compensationFromDraft(draft)
}

function headlineOf(pkg: Compensation): string {
    const { base, total } = payHeadline(pkg)
    return [base, total].filter(Boolean).join(' · ') || 'no pay figures'
}

/** Flags a pay command was given beyond the owner's own. */
function checkGiven(values: Values, extra: readonly string[] = []) {
    const given = [...FIELD_FLAGS, 'package', ...extra].filter((f) => values[f] !== undefined)
    if (values.clear && given.length) usageError('Give --clear alone')
    if (!values.clear && !given.length) usageError(`Nothing to change. Give ${FLAG_LIST}.`)
    // Before connecting or reading the file, so a mixed command reads no stdin.
    if (values.package !== undefined && FIELD_FLAGS.some((f) => values[f] !== undefined))
        usageError('--package is the whole package; leave out the other pay flags')
}

export async function setListingPay(app: Connection, id: string, values: Values): Promise<Output> {
    checkGiven(values)
    const tracker = await resolveTracker(app, id)
    const listing = tracker.jobListing
    const owner: PaySlot = { listingId: listing.id }
    const saved = listing.compensation
    const name = `${shortId(tracker.id)}  ${describeTracker(tracker)}`

    const pay = values.clear ? null : await payFromFlags(compensationDraftOf(saved), values)
    if (!pay) {
        if (!saved) throw new CliError(`There is no pay to remove on ${name}`)
        const undo = await removePackage(app, owner)
        return {
            data: { id: undo.id, restore: undo.restore },
            text: `Removed the pay on ${name}\n${undo.text}`,
        }
    }
    const written = await writePackage(app, owner, pay)
    return { data: written, text: `Pay set on ${name}: ${headlineOf(written)}` }
}

export async function setStepPay(app: Connection, id: string, values: Values): Promise<Output> {
    checkGiven(values, ['counter', 'not-counter'])
    const counterFlag = flagPair(values, 'counter', 'not-counter')
    const ref = await resolveStep(app, id)
    const { step, tracker } = ref
    const owner: PaySlot = { stepId: step.id }
    const saved = step.compensation
    const name = `${shortId(step.id)}  ${describeStep(ref)}`

    if (values.clear) {
        if (!saved) throw new CliError(`There is no pay to remove on ${name}`)
        const undo = await removePackage(app, owner)
        return {
            data: { id: undo.id, restore: undo.restore },
            text: `Removed the pay on ${name}\n${undo.text}`,
        }
    }

    // New pay starts from a copy of the closest earlier package (TL-16).
    let startedFrom: string | null = null
    let start: CompensationDraft
    if (saved) {
        start = compensationDraftOf(saved)
    } else {
        const prior = priorPackage(tracker.statuses, step.id, tracker.jobListing.compensation)
        const from = prior && tracker.statuses.find((s) => s.compensation?.id === prior.id)
        startedFrom = !prior ? null : from ? `“${from.title ?? from.status}”` : 'the listing'
        start = compensationCopyDraftOf(prior)
    }
    // A counter step's first pay is the user's ask (TL-25).
    const counter = counterFlag ?? (saved ? !step.compensationFromCompany : step.kind === 'counter')
    const pay = await payFromFlags(start, values)
    if (!pay) {
        if (!saved) usageError(`There is no pay to save. Give ${FLAG_LIST}.`)
        const undo = await removePackage(app, owner)
        return {
            data: { id: undo.id, restore: undo.restore },
            text: `Removed the pay on ${name}\n${undo.text}`,
        }
    }
    const written = await writePackage(app, owner, pay, !counter)
    const lines = [
        `${counter ? 'Counter' : 'Pay'} set on ${name}: ${headlineOf(written)}`,
        ...(startedFrom ? [`Started from ${startedFrom}.`] : []),
    ]
    return { data: written, text: lines.join('\n') }
}

const PAY_OPTIONS: Options = {
    base: { type: 'string' },
    period: { type: 'string' },
    bonus: { type: 'string' },
    'sign-on': { type: 'string' },
    equity: { type: 'string' },
    currency: { type: 'string' },
    hours: { type: 'string' },
    notes: { type: 'string' },
    yearly: { type: 'string' },
    package: { type: 'string' },
    clear: { type: 'boolean' },
}

const PAY_HELP =
    "--base <amount|low-high>  --period hour|day|week|month|year|oneTime (the base's)\n" +
    '--bonus <amount|percent%>  --sign-on <amount>  --equity <amount a year>\n' +
    '--currency USD  --hours <a week>  --notes <text>  --yearly <low-high> (your yearly estimate)\n' +
    '--package <path|-> (the whole package, as JSON)  --clear (remove it)\n' +
    'Figures read as in the form: 150k, 1.2m, 120k-150k. An empty value removes that one.'

export const commands: Command[] = [
    {
        usage: 'apps pay <id>',
        summary: "Set or remove the listing's stated pay",
        help: PAY_HELP,
        options: PAY_OPTIONS,
        run: (app, [id], v) => setListingPay(app, id!, v),
    },
    {
        usage: 'steps pay <stepId>',
        summary: 'Set or remove the offer or counter on a step',
        help: `${PAY_HELP}\n--counter | --not-counter ("This is my counter")`,
        options: {
            ...PAY_OPTIONS,
            counter: { type: 'boolean' },
            'not-counter': { type: 'boolean' },
        },
        run: (app, [id], v) => setStepPay(app, id!, v),
    },
]
