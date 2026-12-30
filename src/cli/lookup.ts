// Reads and id lookups more than one command group needs.
import type { ApplicationTracker, DeviceSettings, JobSearch, User } from '../models'
import { currentStatus, lastUpdated } from '../shared/applicationStatus'
import { payHeadline, summaryCompensation } from '../shared/compensation'
import { activeJobSearchIdOf } from '../shared/jobSearch'
import { CliError, type Connection } from './connection'
import { byNameOrId, resolveId } from './format'

export const describeTracker = (t: ApplicationTracker) =>
    `${t.jobListing.jobTitle} — ${t.jobListing.company?.name ?? 'no company'}`

/** By exact name (any case), else by id. */
export function resolveSearch(searches: JobSearch[], given: string): JobSearch {
    return byNameOrId(searches, given, 'job search', (s) => s.name)
}

export function currentUser(app: Connection): Promise<User> {
    return app.call('user:get')
}

export function currentDeviceSettings(app: Connection): Promise<DeviceSettings> {
    return app.call('deviceSettings:get')
}

export async function loadBasics(app: Connection) {
    const [user, device, searches] = await Promise.all([
        app.call('user:get'),
        app.call('deviceSettings:get'),
        app.call('jobSearch:getAll'),
    ])
    return { user, device, searches, autoComplete: user.autoCompleteStatuses }
}

export type Basics = Awaited<ReturnType<typeof loadBasics>>

/** The named search, else the one the app shows. */
export function targetSearch(basics: Basics, given: string | undefined): JobSearch {
    if (given) return resolveSearch(basics.searches, given)
    const id = activeJobSearchIdOf(basics.device, basics.searches)
    const search = basics.searches.find((s) => s.id === id)
    if (!search)
        throw new CliError(
            'There is no job search yet. Start one with `two-weeks searches add <name>`, or in the app.',
        )
    return search
}

/** A tracker carries only its search's id. */
export function searchNameOf(basics: Basics, jobSearchId: string): string | null {
    return basics.searches.find((s) => s.id === jobSearchId)?.name ?? null
}

/** One application by id prefix, read whole. */
export async function resolveTracker(app: Connection, given: string) {
    return resolveId(
        await app.call('applicationTracker:getAll'),
        given,
        'application',
        describeTracker,
    )
}

export function summarize(tracker: ApplicationTracker, autoComplete: boolean, now: Date) {
    const status = currentStatus(tracker.statuses, autoComplete, now)
    const pay = summaryCompensation(tracker, autoComplete, now)
    const headline = pay ? payHeadline(pay.compensation) : null
    return {
        id: tracker.id,
        title: tracker.jobListing.jobTitle,
        company: tracker.jobListing.company?.name ?? null,
        status: status?.status ?? null,
        statusKind: status?.kind ?? null,
        favorite: tracker.favorite,
        pay: headline ? (headline.base ?? headline.total) : null,
        paySource: pay?.source ?? null,
        location: tracker.jobListing.location,
        jobSearchId: tracker.jobSearchId,
        lastUpdated: new Date(lastUpdated(tracker)),
    }
}
