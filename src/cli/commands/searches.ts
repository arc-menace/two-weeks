// `searches`: job searches and which one is current.
import type { JobSearch } from '../../models'
import { tm } from '../../i18n'
import {
    DEFAULT_JOB_SEARCH_ICON,
    LAST_JOB_SEARCH_ERROR,
    activeJobSearchIdOf,
    sortJobSearches,
} from '../../shared/jobSearch'
import { CliError, type Connection } from '../connection'
import { day, shortId, startOfToday, table } from '../format'
import { loadBasics, resolveSearch } from '../lookup'
import {
    YES,
    dayValue,
    requireYes,
    textValue,
    undoLine,
    usageError,
    type Command,
    type Options,
    type Output,
    type Values,
} from '../spec'

export async function listSearches(app: Connection): Promise<Output> {
    const [basics, trackers] = await Promise.all([
        loadBasics(app),
        app.call('applicationTracker:getAll'),
    ])
    const activeId = activeJobSearchIdOf(basics.device, basics.searches)
    const rows = sortJobSearches(basics.searches).map((s) => ({
        id: s.id,
        name: s.name,
        active: s.id === activeId,
        startDate: s.startDate,
        endDate: s.endDate,
        applications: trackers.filter((t) => t.jobSearchId === s.id).length,
    }))
    const text = rows.length
        ? table(
              ['ID', '', 'NAME', 'START', 'END', 'APPS'],
              rows.map((r) => [
                  shortId(r.id),
                  r.active ? '*' : '',
                  r.name,
                  day(r.startDate),
                  day(r.endDate),
                  String(r.applications),
              ]),
          )
        : 'No job searches.'
    return { data: rows, text }
}

/** As the window's switcher: this machine's pick, which every window here follows. */
async function makeCurrent(app: Connection, id: string) {
    await app.call('deviceSettings:update', { activeJobSearchId: id })
}

const dates = (s: JobSearch) =>
    s.endDate ? `${day(s.startDate)} to ${day(s.endDate)}` : `from ${day(s.startDate) || '?'}`

export async function addSearch(app: Connection, name: string, values: Values): Promise<Output> {
    const icon = textValue(values, 'icon')
    // Settings' "New job search" form starts today with the default icon.
    const startDate = dayValue(values, 'start')
    const id = await app.call('jobSearch:create', {
        name: name.trim(),
        icon: icon === undefined ? DEFAULT_JOB_SEARCH_ICON : icon,
        startDate: startDate === undefined ? startOfToday() : startDate,
        endDate: dayValue(values, 'end') ?? null,
    })
    // A new search is where the next applications go, so Settings makes it current.
    await makeCurrent(app, id)
    const search = await app.call('jobSearch:get', id)
    return {
        data: search,
        text: `Added ${shortId(id)}  ${search?.name ?? name.trim()}, now the current search`,
    }
}

export async function editSearch(app: Connection, given: string, values: Values): Promise<Output> {
    const search = resolveSearch(await app.call('jobSearch:getAll'), given)
    const name = textValue(values, 'name')
    const icon = textValue(values, 'icon')
    const startDate = dayValue(values, 'start')
    let endDate = dayValue(values, 'end')
    if (values.finish) {
        if (endDate !== undefined) usageError('Give --end or --finish, not both')
        // What "Finish this job search" writes (TL-22).
        endDate = startOfToday()
    }
    if ([name, icon, startDate, endDate].every((v) => v === undefined))
        usageError('Nothing to change. Give --name, --icon, --start, --end or --finish.')

    const updated = await app.call('jobSearch:update', {
        ...search,
        name: name === undefined ? search.name : (name ?? ''),
        icon: icon === undefined ? search.icon : icon,
        startDate: startDate === undefined ? search.startDate : startDate,
        endDate: endDate === undefined ? search.endDate : endDate,
    })
    return {
        data: updated,
        text: `Updated ${shortId(updated.id)}  ${updated.name} (${dates(updated)})`,
    }
}

export async function useSearch(app: Connection, given: string): Promise<Output> {
    const search = resolveSearch(await app.call('jobSearch:getAll'), given)
    await makeCurrent(app, search.id)
    return {
        data: { id: search.id, name: search.name, active: true },
        text: `Now using ${shortId(search.id)}  ${search.name}`,
    }
}

export async function deleteSearch(
    app: Connection,
    given: string,
    values: Values,
): Promise<Output> {
    const [searches, trackers] = await Promise.all([
        app.call('jobSearch:getAll'),
        app.call('applicationTracker:getAll'),
    ])
    const search = resolveSearch(searches, given)
    const applications = trackers.filter((t) => t.jobSearchId === search.id).length
    const taken = `its ${applications} application${applications === 1 ? '' : 's'}`
    // The handler refuses this too; checked first so it doesn't ask for a pointless --yes.
    if (searches.length === 1) throw new CliError(tm(LAST_JOB_SEARCH_ERROR))
    if (applications) requireYes(values, taken)
    if (!(await app.call('jobSearch:delete', search.id)))
        throw new CliError(`Job search ${shortId(search.id)} was already deleted`)
    const undo = undoLine('search', search.id)
    return {
        data: { id: search.id, deleted: true, applications, restore: undo.restore },
        text: `Deleted "${search.name}"${applications ? ` and ${taken}` : ''}\n${undo.text}`,
    }
}

const FIELDS: Options = {
    icon: { type: 'string' },
    start: { type: 'string' },
    end: { type: 'string' },
}

export const commands: Command[] = [
    {
        usage: 'searches list',
        summary: 'Job searches; * marks the current one',
        run: (app) => listSearches(app),
    },
    {
        usage: 'searches add <name>',
        summary: 'Start a job search and make it current',
        help: '--start yyyy-mm-dd (default today)  --end yyyy-mm-dd  --icon <name> (Font Awesome)',
        options: FIELDS,
        run: (app, [name], v) => addSearch(app, name!, v),
    },
    {
        usage: 'searches edit <name|id>',
        summary: 'Rename, re-date or finish a job search',
        help: '--name <text>  --start yyyy-mm-dd  --end yyyy-mm-dd  --finish (ends it today)  --icon <name>',
        options: { ...FIELDS, name: { type: 'string' }, finish: { type: 'boolean' } },
        run: (app, [given], v) => editSearch(app, given!, v),
    },
    {
        usage: 'searches use <name|id>',
        summary: 'Make a job search the current one',
        run: (app, [given]) => useSearch(app, given!),
    },
    {
        usage: 'searches delete <name|id>',
        summary: 'Delete a job search and its applications (--yes when it has any)',
        options: YES,
        run: (app, [given], v) => deleteSearch(app, given!, v),
    },
]
