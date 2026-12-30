// Which statuses the timeline offers as one-click next events, from where the
// application stands.
import {
    compareStatuses,
    currentStatus,
    isClosed,
    statusPhase,
    type CompletableStatus,
    type Positioned,
    type StatusKind,
} from './applicationStatus'

type Step = CompletableStatus & Positioned & { status: string; kind: StatusKind | null }
type Option = { status: string; kind: StatusKind | null }

/** How many interview statuses to offer after applying, so a long custom list doesn't fill the row. */
const FIRST_INTERVIEWS = 2

/** The interview statuses in list order, one per name: Settings allows a name twice, and a step can't say which it copied. */
function interviewOptions<T extends Option>(options: readonly T[]) {
    const names = new Set<string>()
    return options.filter((o) => {
        const name = o.status.toLowerCase()
        if (o.kind !== 'interview' || names.has(name)) return false
        names.add(name)
        return true
    })
}

/** The step to suggest from. A ghosted step, a follow-up or one of no kind leaves the
 *  application where the step before it did. An upcoming step counts, so what follows
 *  an interview is offered before it happens. */
function latestStep(steps: readonly Step[]) {
    return [...steps]
        .sort(compareStatuses)
        .findLast(
            (s) => s.completed !== false && s.kind !== 'ghosted' && statusPhase(s.kind) !== null,
        )
}

/**
 * The interview status after this one in the user's list, or the same one again when it is the
 * last. Matched by text, since a step copies its option and holds no id; no match reads as the last.
 */
function nextInterview<T extends Option>(interviews: readonly T[], step: Step) {
    const text = step.status.toLowerCase()
    const at = interviews.findIndex((o) => o.status.toLowerCase() === text)
    const last = at === -1 || at === interviews.length - 1
    return { option: last ? interviews.at(-1) : interviews[at + 1], last }
}

/** The options to offer as the next event, in order; empty once the application is over. */
export function nextEventOptions<T extends Option>(
    steps: readonly Step[],
    options: readonly T[],
    autoComplete: boolean,
    now: Date,
): T[] {
    // Checked apart from the latest step: a rejection can come before an interview still on the calendar.
    const current = currentStatus(steps, autoComplete, now)?.kind ?? null
    if (isClosed(current) && current !== 'ghosted') return []

    const first = (kind: StatusKind) => options.find((o) => o.kind === kind)
    const interviews = interviewOptions(options)
    const latest = latestStep(steps)

    const offered = (): (T | undefined)[] => {
        switch (latest?.kind) {
            case undefined:
            case 'saved':
                return [first('applied')]
            case 'applied':
                return [...interviews.slice(0, FIRST_INTERVIEWS), first('rejected')]
            case 'interview': {
                const next = nextInterview(interviews, latest)
                return [next.option, next.last ? first('offer') : undefined, first('rejected')]
            }
            case 'offer':
                return [first('accepted'), first('counter'), first('withdrawn')]
            case 'counter':
                return [first('offer'), first('accepted'), first('rejected'), first('withdrawn')]
            default:
                return []
        }
    }
    return offered().filter((o) => o !== undefined)
}
