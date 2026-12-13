// Timeline steps: `apps step` adds one, `steps ...` changes them.
import type {
    ApplicationStatusOption,
    ApplicationTracker,
    ApplicationTrackerStatus,
    NewApplicationTrackerStatus,
} from '../../models'
import { compareStatuses, slotKeepsDateOrder, statusUpdateOf } from '../../shared/applicationStatus'
import { DEFAULT_EVENT_MINUTES } from '../../shared/calendar'
import { CliError, type Connection } from '../connection'
import { day, parseDay, resolveId, shortId, startOfToday } from '../format'
import { describeTracker } from '../lookup'
import {
    dayValue,
    intValue,
    textValue,
    undoLine,
    usageError,
    type Command,
    type Output,
    type Values,
} from '../spec'

/** A step with the application it is on, which the step row doesn't carry. */
export type StepRef = { id: string; step: ApplicationTrackerStatus; tracker: ApplicationTracker }

export function describeStep({ step, tracker }: Pick<StepRef, 'step' | 'tracker'>): string {
    const when = step.eventDate ? ` on ${day(step.eventDate)}` : ', no date'
    return `${step.status}${when} — ${tracker.jobListing.jobTitle}`
}

/** Every application's steps, since a step id alone doesn't say which application. */
export async function loadSteps(app: Connection): Promise<StepRef[]> {
    const trackers = await app.call('applicationTracker:getAll')
    return trackers.flatMap((tracker) =>
        tracker.statuses.map((step) => ({ id: step.id, step, tracker })),
    )
}

export const findStep = (refs: StepRef[], given: string) =>
    resolveId(refs, given, 'step', describeStep)

export async function resolveStep(app: Connection, given: string): Promise<StepRef> {
    return findStep(await loadSteps(app), given)
}

function findStatusOption(options: ApplicationStatusOption[], name: string) {
    const key = name.trim().toLowerCase()
    const option = options.find((o) => o.status.trim().toLowerCase() === key)
    if (!option) {
        const names = options.map((o) => o.status).join(', ')
        throw new CliError(`No status named "${name}". The statuses are: ${names}`)
    }
    return option
}

/** `HH:MM` (or `H:MM`), 24-hour; null for an empty value. */
function timeValue(values: Values, name: string): [number, number] | null | undefined {
    const text = textValue(values, name)
    if (text == null) return text
    const match = /^(\d{1,2}):(\d{2})$/.exec(text)
    const hours = Number(match?.[1])
    const minutes = Number(match?.[2])
    if (!match || hours > 23 || minutes > 59) usageError(`--${name} must be HH:MM, like 14:30`)
    return [hours, minutes]
}

const midnightOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

function at(dayDate: Date, time: [number, number] | null): Date {
    const date = new Date(dayDate)
    if (time) date.setHours(time[0], time[1])
    return date
}

export type StepTimeOptions = {
    time?: [number, number] | null
    duration?: number | null
    location?: string | null
}

export async function addStep(
    app: Connection,
    id: string,
    statusName: string,
    options: { date?: string; title?: string; done?: boolean; notDone?: boolean } & StepTimeOptions,
): Promise<Output> {
    if (options.done && options.notDone)
        throw new CliError('Give --done or --not-done, not both', 2, 'usage')
    const [trackers, statusOptions] = await Promise.all([
        app.call('applicationTracker:getAll'),
        app.call('applicationStatusOption:getAll'),
    ])
    const tracker = resolveId(trackers, id, 'application', describeTracker)
    const option = findStatusOption(statusOptions, statusName)

    const time = options.time ?? null
    // A duration without a time goes to the handler, which says why it can't save.
    const duration =
        options.duration !== undefined ? options.duration : time ? DEFAULT_EVENT_MINUTES : null
    // A picked status copies its preset, as in the timeline editor.
    const step: NewApplicationTrackerStatus = {
        applicationTrackerId: tracker.id,
        status: option.status,
        title: options.title?.trim() || null,
        eventDate: at(options.date ? parseDay(options.date) : startOfToday(), time),
        eventHasTime: time !== null,
        durationMinutes: duration,
        location: options.location?.trim() || null,
        contactMethod: null,
        completed: options.done ? true : options.notDone ? false : null,
        icon: option.icon,
        color: option.color,
        kind: option.kind,
        compensationId: null,
    }
    const stepId = await app.call('applicationTrackerStatus:create', step)
    const created = await app.call('applicationTrackerStatus:get', stepId)
    return {
        data: created,
        text: `${option.status} on ${day(step.eventDate)} added to ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

const EDIT_FLAGS = [
    'status',
    'title',
    'date',
    'time',
    'duration',
    'location',
    'done',
    'not-done',
    'auto',
] as const

/** --done, --not-done or --auto as the step's `completed`; undefined when none is given. */
function completedValue(values: Values): boolean | null | undefined {
    const given = (['done', 'not-done', 'auto'] as const).filter((f) => values[f])
    if (given.length > 1) usageError('Give only one of --done, --not-done or --auto')
    if (values.done) return true
    if (values['not-done']) return false
    return values.auto ? null : undefined
}

export async function editStep(app: Connection, id: string, values: Values): Promise<Output> {
    if (!EDIT_FLAGS.some((f) => values[f] !== undefined))
        usageError(
            'Nothing to change. Give --status, --title, --date, --time, --duration, --location, --done, --not-done or --auto.',
        )
    const completed = completedValue(values)
    const date = dayValue(values, 'date')
    const time = timeValue(values, 'time')
    const duration = intValue(values, 'duration')
    const title = textValue(values, 'title')
    const location = textValue(values, 'location')
    const statusName = textValue(values, 'status')
    if (statusName === null) usageError('--status takes a status name')

    const ref = await resolveStep(app, id)
    const current = ref.step
    const next: ApplicationTrackerStatus = { ...current }

    if (statusName !== undefined) {
        const options = await app.call('applicationStatusOption:getAll')
        const option = findStatusOption(options, statusName)
        // As the timeline editor does: the kind always, the look unless the user changed it.
        const previous = options.find(
            (o) => o.status.trim().toLowerCase() === current.status.trim().toLowerCase(),
        )
        const untouched =
            current.icon === (previous?.icon ?? null) && current.color === (previous?.color ?? null)
        next.status = option.status
        next.kind = option.kind
        if (untouched) {
            next.icon = option.icon
            next.color = option.color
        }
    }
    if (title !== undefined) next.title = title
    if (location !== undefined) next.location = location
    if (completed !== undefined) next.completed = completed

    if (date !== undefined || time !== undefined || duration !== undefined) {
        const dayDate =
            date !== undefined ? date : current.eventDate && midnightOf(current.eventDate)
        const currentTime: [number, number] | null =
            current.eventDate && current.eventHasTime
                ? [current.eventDate.getHours(), current.eventDate.getMinutes()]
                : null
        // Clearing the date drops its time, as the editor does, unless a time was asked for.
        const nextTime = time !== undefined ? time : dayDate ? currentTime : null
        next.eventDate = dayDate ? at(dayDate, nextTime) : null
        next.eventHasTime = nextTime !== null
        next.durationMinutes =
            duration !== undefined
                ? duration
                : !next.eventHasTime
                  ? null
                  : current.eventHasTime
                    ? current.durationMinutes
                    : DEFAULT_EVENT_MINUTES
    }

    const updated = await app.call('applicationTrackerStatus:update', statusUpdateOf(next))
    return {
        data: updated,
        text: `Updated ${shortId(updated.id)}  ${describeStep({ step: updated, tracker: ref.tracker })}`,
    }
}

/** Home's "Did this happen?" in bulk; --not-done marks them not happened instead. */
export async function markSteps(
    app: Connection,
    ids: string[],
    options: { notDone?: boolean },
): Promise<Output> {
    const refs = await loadSteps(app)
    const picked = [...new Map(ids.map((id) => findStep(refs, id)).map((r) => [r.id, r])).values()]
    const updated = await app.call(
        'applicationTrackerStatus:markComplete',
        picked.map((r) => r.id),
        !options.notDone,
    )
    const noun = picked.length === 1 ? 'step' : 'steps'
    const state = options.notDone ? 'not happened' : 'happened'
    const lines = picked.map((r) => `  ${shortId(r.id)}  ${describeStep(r)}`)
    return {
        data: updated,
        text: [`Marked ${picked.length} ${noun} ${state}:`, ...lines].join('\n'),
    }
}

/** The steps of `ref`'s timeline in drawn order, leaving `ref` out. */
function othersOn(ref: StepRef) {
    return [...ref.tracker.statuses].sort(compareStatuses).filter((s) => s.id !== ref.id)
}

export async function moveStep(
    app: Connection,
    id: string,
    options: { before?: string; last?: boolean; clearDate?: boolean },
): Promise<Output> {
    if (!!options.before === !!options.last) usageError('Give --before <stepId> or --last')
    const refs = await loadSteps(app)
    const moving = findStep(refs, id)
    const before = options.before ? findStep(refs, options.before) : null
    const others = othersOn(moving)
    const slot = before ? others.findIndex((s) => s.id === before.id) : others.length
    // The window asks before a move clears a date; --clear-date is that yes.
    const clears = slot !== -1 && !slotKeepsDateOrder(others, moving.step, slot)
    if (clears && !options.clearDate)
        usageError(
            `${moving.step.status} is dated ${day(moving.step.eventDate)}. Moving it there puts it out of date order, so its date will be cleared. Run again with --clear-date to move it.`,
        )
    const moved = await app.call(
        'applicationTrackerStatus:move',
        moving.id,
        before?.id ?? null,
        clears,
    )
    const where = before ? `before ${shortId(before.id)}` : 'to the end'
    return {
        data: moved,
        text: `Moved ${shortId(moved.id)}  ${describeStep({ step: moved, tracker: moving.tracker })} ${where}${clears ? ', date cleared' : ''}`,
    }
}

export async function deleteStep(app: Connection, id: string): Promise<Output> {
    const ref = await resolveStep(app, id)
    // The step drawn before it, so a restore puts it back there, as the window's undo does.
    const ordered = [...ref.tracker.statuses].sort(compareStatuses)
    const after = ordered[ordered.findIndex((s) => s.id === ref.id) - 1]?.id ?? null
    if (!(await app.call('applicationTrackerStatus:delete', ref.id)))
        throw new CliError(`No step with id ${id}`)
    const undo = undoLine('step', ref.id, after ? ['--after', after] : [])
    return {
        data: { id: ref.id, restore: undo.restore },
        text: `Deleted ${shortId(ref.id)}  ${describeStep(ref)}\n${undo.text}`,
    }
}

const TIME_HELP = '--time HH:MM  --duration <minutes>  --location <text>'

const addStepCommand: Command = {
    usage: 'apps step <id> <status>',
    summary: 'Add a timeline step from a status in Settings',
    help: `--date yyyy-mm-dd (default today)  --title <text>  --done | --not-done\n${TIME_HELP}`,
    options: {
        date: { type: 'string' },
        title: { type: 'string' },
        done: { type: 'boolean' },
        'not-done': { type: 'boolean' },
        time: { type: 'string' },
        duration: { type: 'string' },
        location: { type: 'string' },
    },
    run: (app, [id, status], v) =>
        addStep(app, id!, status!, {
            date: v.date as string | undefined,
            title: v.title as string | undefined,
            done: v.done as boolean | undefined,
            notDone: v['not-done'] as boolean | undefined,
            time: timeValue(v, 'time'),
            duration: intValue(v, 'duration'),
            location: textValue(v, 'location'),
        }),
}

export const commands: Command[] = [
    addStepCommand,
    // Under steps too, so every step verb is in one group's help.
    { ...addStepCommand, usage: 'steps add <id> <status>' },
    {
        usage: 'steps edit <stepId>',
        summary: 'Change a timeline step; an empty value clears a field',
        help:
            '--status <name>  --title <text>  --date yyyy-mm-dd  ' +
            `${TIME_HELP}\n--done | --not-done | --auto (happened by date)`,
        options: {
            status: { type: 'string' },
            title: { type: 'string' },
            date: { type: 'string' },
            time: { type: 'string' },
            duration: { type: 'string' },
            location: { type: 'string' },
            done: { type: 'boolean' },
            'not-done': { type: 'boolean' },
            auto: { type: 'boolean' },
        },
        run: (app, [id], v) => editStep(app, id!, v),
    },
    {
        usage: 'steps done <stepIds...>',
        summary: 'Mark steps happened, all or none',
        help: '--not-done marks them not happened instead',
        options: { 'not-done': { type: 'boolean' } },
        run: (app, ids, v) =>
            markSteps(app, ids, { notDone: v['not-done'] as boolean | undefined }),
    },
    {
        usage: 'steps move <stepId>',
        summary: 'Move a step along its timeline',
        help: '--before <stepId> | --last  --clear-date (when the move puts it out of date order)',
        options: {
            before: { type: 'string' },
            last: { type: 'boolean' },
            'clear-date': { type: 'boolean' },
        },
        run: (app, [id], v) =>
            moveStep(app, id!, {
                before: textValue(v, 'before') ?? undefined,
                last: v.last as boolean | undefined,
                clearDate: v['clear-date'] as boolean | undefined,
            }),
    },
    {
        usage: 'steps delete <stepId>',
        summary: 'Delete a timeline step and the pay on it',
        run: (app, [id]) => deleteStep(app, id!),
    },
]
