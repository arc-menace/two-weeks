// The application store's tables (sc-357): one flat map per table, keyed by id,
// joined back into the hydrated trackers the pages read. A company or search is
// read from its own store, so an edit to one shows on every tracker with no re-read.
import type {
    ApplicationContact,
    ApplicationDocument,
    ApplicationProCon,
    ApplicationQuestion,
    ApplicationTracker,
    ApplicationTrackerStatus,
    Company,
    Compensation,
    JobListing,
    JobSearch,
    TrackerPartKind,
    TrackerParts,
} from '../models'
import { sameValue } from '../shared/sameValue'
import { reconcile } from './reconcile'

/** The tracker's own columns; its children are listed by id in display order. */
export type TrackerRow = Omit<
    ApplicationTracker,
    'jobListing' | 'statuses' | 'prosCons' | 'questions' | 'documents' | 'contacts'
> & {
    jobListingId: string
    stepIds: string[]
    proConIds: string[]
    questionIds: string[]
    documentIds: string[]
    contactIds: string[]
}

export type ListingRow = Omit<JobListing, 'company' | 'hirer' | 'compensation'> & {
    companyId: string | null
    hirerId: string | null
    compensationId: string | null
}

export type StepRow = Omit<ApplicationTrackerStatus, 'compensation'> & {
    compensationId: string | null
}

export interface ApplicationTables {
    trackers: Record<string, TrackerRow>
    listings: Record<string, ListingRow>
    /** Every package a listing or step holds; each has exactly one owner. */
    pay: Record<string, Compensation>
    steps: Record<string, StepRow>
    prosCons: Record<string, ApplicationProCon>
    questions: Record<string, ApplicationQuestion>
    documents: Record<string, ApplicationDocument>
    contacts: Record<string, ApplicationContact>
}

export type TableName = keyof ApplicationTables

export const TABLE_NAMES = [
    'trackers',
    'listings',
    'pay',
    'steps',
    'prosCons',
    'questions',
    'documents',
    'contacts',
] as const satisfies readonly TableName[]

export const emptyTables = (): ApplicationTables => ({
    trackers: {},
    listings: {},
    pay: {},
    steps: {},
    prosCons: {},
    questions: {},
    documents: {},
    contacts: {},
})

const ids = (rows: { id: string }[]) => rows.map((r) => r.id)

function listingRowOf(listing: JobListing): { row: ListingRow; pay: Compensation | null } {
    const { company, hirer, compensation, ...rest } = listing
    return {
        row: {
            ...rest,
            companyId: company?.id ?? null,
            hirerId: hirer?.id ?? null,
            compensationId: compensation?.id ?? null,
        },
        pay: compensation,
    }
}

function stepRowOf(step: ApplicationTrackerStatus): {
    row: StepRow
    pay: Compensation | null
} {
    const { compensation, ...rest } = step
    return { row: { ...rest, compensationId: compensation?.id ?? null }, pay: compensation }
}

/** Adds one read tracker's rows to `into`. */
export function splitTracker(tracker: ApplicationTracker, into: ApplicationTables) {
    const { jobListing, statuses, prosCons, questions, documents, contacts, ...rest } = tracker
    into.trackers[tracker.id] = {
        ...rest,
        jobListingId: jobListing.id,
        stepIds: ids(statuses),
        proConIds: ids(prosCons),
        questionIds: ids(questions),
        documentIds: ids(documents),
        contactIds: ids(contacts),
    }
    const listing = listingRowOf(jobListing)
    into.listings[jobListing.id] = listing.row
    if (listing.pay) into.pay[listing.pay.id] = listing.pay
    for (const status of statuses) {
        const step = stepRowOf(status)
        into.steps[status.id] = step.row
        if (step.pay) into.pay[step.pay.id] = step.pay
    }
    for (const p of prosCons) into.prosCons[p.id] = p
    for (const q of questions) into.questions[q.id] = q
    for (const d of documents) into.documents[d.id] = d
    for (const c of contacts) into.contacts[c.id] = c
}

export function tablesOf(trackers: ApplicationTracker[]): ApplicationTables {
    const tables = emptyTables()
    for (const tracker of trackers) splitTracker(tracker, tables)
    return tables
}

const CHILD_TABLE = {
    stepIds: 'steps',
    proConIds: 'prosCons',
    questionIds: 'questions',
    documentIds: 'documents',
    contactIds: 'contacts',
} as const satisfies Record<string, TableName>

type ChildKey = keyof typeof CHILD_TABLE

const CHILD_KEYS = Object.keys(CHILD_TABLE) as ChildKey[]

type RowRef = [table: TableName, id: string]

/** Every row a tracker owns, so a re-read can drop those it no longer returns. */
function ownedRows(tables: ApplicationTables, row: TrackerRow): RowRef[] {
    const owned: RowRef[] = [
        ['trackers', row.id],
        ['listings', row.jobListingId],
    ]
    const listingPay = tables.listings[row.jobListingId]?.compensationId
    if (listingPay) owned.push(['pay', listingPay])
    for (const key of CHILD_KEYS) for (const id of row[key]) owned.push([CHILD_TABLE[key], id])
    for (const id of row.stepIds) {
        const payId = tables.steps[id]?.compensationId
        if (payId) owned.push(['pay', payId])
    }
    return owned
}

/** Swaps a re-read tracker's rows in, keeping matches; null drops all it owns. */
export function placeTracker(
    tables: ApplicationTables,
    id: string,
    fresh: ApplicationTracker | null,
) {
    const held = tables.trackers[id]
    const stale = held ? ownedRows(tables, held) : []
    const incoming = emptyTables()
    if (fresh) splitTracker(fresh, incoming)
    for (const [table, rowId] of stale) if (!(rowId in incoming[table])) delete tables[table][rowId]
    // Each table gets rows of its own kind; TS can't follow that through the loop's union.
    for (const table of TABLE_NAMES) putRows<unknown>(tables[table], incoming[table])
}

/** Replaces a whole table, keeping each row that matches and the api's order. */
export function replaceTable<K extends TableName>(
    tables: ApplicationTables,
    key: K,
    fresh: ApplicationTables,
) {
    const held = tables[key]
    const merged = reconcile(held, fresh[key])
    const order = Object.keys(fresh[key])
    // reconcile hands back the held map when only the order differs.
    const inOrder = Object.keys(merged).every((k, i) => k === order[i])
    tables[key] = inOrder
        ? merged
        : (Object.fromEntries(order.map((k) => [k, merged[k]])) as ApplicationTables[K])
}

/** Writes a child row back from an update, when the tracker lists it. */
export function putChild<K extends Exclude<ChildKey, 'stepIds'>>(
    tables: ApplicationTables,
    trackerId: string,
    key: K,
    row: ApplicationTables[(typeof CHILD_TABLE)[K]][string],
) {
    if (!tables.trackers[trackerId]?.[key].includes(row.id)) return
    putRows<unknown>(tables[CHILD_TABLE[key]], { [row.id]: row })
}

/** Drops a deleted child row and its id from the tracker that lists it. */
export function dropChild(tables: ApplicationTables, trackerId: string, key: ChildKey, id: string) {
    delete tables[CHILD_TABLE[key]][id]
    const row = tables.trackers[trackerId]
    if (row?.[key].includes(id))
        tables.trackers[trackerId] = { ...row, [key]: row[key].filter((i) => i !== id) }
}

/** Writes each of `rows` into `table`, keeping a held row's identity when it matches. */
export function putRows<T>(table: Record<string, T>, rows: Record<string, T>) {
    for (const [rowId, row] of Object.entries(rows)) {
        const held = table[rowId]
        table[rowId] = held === undefined ? row : reconcile(held, row)
    }
}

/** Swaps in an owner's package, dropping its old one: nothing else reads a package. */
function putPay(
    tables: ApplicationTables,
    oldPayId: string | null | undefined,
    pay: Compensation | null,
) {
    if (oldPayId && oldPayId !== pay?.id) delete tables.pay[oldPayId]
    if (pay) putRows(tables.pay, { [pay.id]: pay })
}

/** Writes a listing or step back from an update, when its tracker is held. */
function putPayOwner<R extends { id: string; compensationId: string | null }>(
    tables: ApplicationTables,
    table: Record<string, R>,
    split: { row: R; pay: Compensation | null },
) {
    const held = table[split.row.id]
    if (!held) return
    putPay(tables, held.compensationId, split.pay)
    putRows(table, { [split.row.id]: split.row })
}

export const putListing = (tables: ApplicationTables, listing: JobListing) =>
    putPayOwner(tables, tables.listings, listingRowOf(listing))

export const putStep = (tables: ApplicationTables, step: ApplicationTrackerStatus) =>
    putPayOwner(tables, tables.steps, stepRowOf(step))

const PART_KEY = {
    statuses: 'stepIds',
    prosCons: 'proConIds',
    questions: 'questionIds',
    documents: 'documentIds',
    contacts: 'contactIds',
} as const satisfies Record<TrackerPartKind, ChildKey>

function placePart(tables: ApplicationTables, kind: TrackerPartKind, row: { id: string }) {
    if (kind === 'statuses') {
        // Not putStep: that skips a step not yet held, and a re-read can bring a new one.
        const step = stepRowOf(row as ApplicationTrackerStatus)
        putPay(tables, tables.steps[row.id]?.compensationId, step.pay)
        putRows(tables.steps, { [row.id]: step.row })
        return
    }
    putRows<unknown>(tables[CHILD_TABLE[PART_KEY[kind]]], { [row.id]: row })
}

function dropPart(tables: ApplicationTables, key: ChildKey, id: string) {
    // A step's package has no other owner, so it goes with the step.
    const payId = key === 'stepIds' ? tables.steps[id]?.compensationId : null
    if (payId) delete tables.pay[payId]
    delete tables[CHILD_TABLE[key]][id]
}

/** Swaps re-read parts into the trackers held (sc-451): each list takes the api's
 *  ids, rows it lost go and the rows read replace their copies, so the tracker row
 *  (unless its `stepsUpdated` moved) and its other lists keep their identity. `skip`
 *  names trackers re-read whole. */
export function placeTrackerParts(
    tables: ApplicationTables,
    parts: TrackerParts,
    skip: ReadonlySet<string> = new Set(),
) {
    const freshRows = new Map<string, { id: string }>()
    for (const rows of Object.values(parts.rows)) for (const r of rows) freshRows.set(r.id, r)
    for (const [trackerId, lists] of Object.entries(parts.lists)) {
        const row = tables.trackers[trackerId]
        if (!row || skip.has(trackerId)) continue
        let next = row
        for (const kind of Object.keys(lists) as TrackerPartKind[]) {
            const key = PART_KEY[kind]
            const fresh = lists[kind] ?? []
            const kept = new Set(fresh)
            for (const id of row[key]) if (!kept.has(id)) dropPart(tables, key, id)
            for (const id of fresh) {
                const part = freshRows.get(id)
                if (part) placePart(tables, kind, part)
            }
            if (!sameValue(row[key], fresh)) next = { ...next, [key]: fresh }
        }
        const stepsUpdated = parts.stepsUpdated[trackerId] ?? null
        if (!sameValue(row.stepsUpdated, stepsUpdated)) next = { ...next, stepsUpdated }
        if (next !== row) tables.trackers[trackerId] = next
    }
}

// The join. Each view is cached on the row it is built from and rebuilt only
// when a part it reads has a new identity, so an unchanged tracker keeps its
// object and nothing watching it fires. Views are frozen: they are shared and
// cached, so a write into one would never reach the tables and would outlive them.

type Cache<V> = WeakMap<object, { deps: unknown[]; value: V }>

function cached<V>(cache: Cache<V>, key: object, deps: unknown[], build: () => V): V {
    const hit = cache.get(key)
    if (hit && hit.deps.length === deps.length && hit.deps.every((d, i) => d === deps[i]))
        return hit.value
    const value = Object.freeze(build()) as V
    cache.set(key, { deps, value })
    return value
}

const listingViews: Cache<JobListing> = new WeakMap()
const stepViews: Cache<ApplicationTrackerStatus> = new WeakMap()
const trackerViews: Cache<ApplicationTracker> = new WeakMap()
const childLists = Object.fromEntries(CHILD_KEYS.map((k) => [k, new WeakMap()])) as Record<
    ChildKey,
    Cache<unknown[]>
>

export interface JoinSources {
    companies: Map<string, Company>
    searches: Map<string, JobSearch>
}

function listingView(tables: ApplicationTables, row: ListingRow, sources: JoinSources) {
    const company = (row.companyId && sources.companies.get(row.companyId)) || null
    const hirer = (row.hirerId && sources.companies.get(row.hirerId)) || null
    const pay = (row.compensationId && tables.pay[row.compensationId]) || null
    return cached(listingViews, row, [company, hirer, pay], () => {
        const { companyId: _c, hirerId: _h, compensationId: _p, ...rest } = row
        return { ...rest, company, hirer, compensation: pay }
    })
}

/** A held step, hydrated, whether or not its tracker is shown. */
export function stepOf(tables: ApplicationTables, id: string) {
    const row = tables.steps[id]
    return row && stepView(tables, row)
}

function stepView(tables: ApplicationTables, row: StepRow) {
    const pay = (row.compensationId && tables.pay[row.compensationId]) || null
    return cached(stepViews, row, [pay], () => {
        const { compensationId: _p, ...rest } = row
        return { ...rest, compensation: pay }
    })
}

/** The children `row` lists, in its order, skipping any not held. */
function children<T>(row: TrackerRow, key: ChildKey, view: (id: string) => T | undefined): T[] {
    const items = row[key].map(view).filter((v): v is T => v !== undefined)
    // Keyed on the id list, not the row, so a write to the tracker's own columns keeps its lists.
    return cached(childLists[key] as Cache<T[]>, row[key], items, () => items)
}

/** The hydrated tracker, or null while its search or listing isn't held. */
export function joinTracker(
    tables: ApplicationTables,
    row: TrackerRow,
    sources: JoinSources,
): ApplicationTracker | null {
    const listing = tables.listings[row.jobListingId]
    // The tracker holds only the id, so a search edit leaves its identity alone.
    if (!sources.searches.has(row.jobSearchId) || !listing) return null
    const jobListing = listingView(tables, listing, sources)
    const statuses = children(row, 'stepIds', (id) => {
        const step = tables.steps[id]
        return step && stepView(tables, step)
    })
    const prosCons = children(row, 'proConIds', (id) => tables.prosCons[id])
    const questions = children(row, 'questionIds', (id) => tables.questions[id])
    const documents = children(row, 'documentIds', (id) => tables.documents[id])
    const contacts = children(row, 'contactIds', (id) => tables.contacts[id])
    return cached(
        trackerViews,
        row,
        [jobListing, statuses, prosCons, questions, documents, contacts],
        () => {
            const {
                jobListingId: _l,
                stepIds: _st,
                proConIds: _p,
                questionIds: _q,
                documentIds: _d,
                contactIds: _c,
                ...rest
            } = row
            return {
                ...rest,
                jobListing,
                statuses,
                prosCons,
                questions,
                documents,
                contacts,
            }
        },
    )
}
