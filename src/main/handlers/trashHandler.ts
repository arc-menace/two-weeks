import { and, isNotNull, isNull, not, or, sql, type SQL } from 'drizzle-orm'
import { alias, type SQLiteColumn } from 'drizzle-orm/sqlite-core'
import { getDb } from '../../db'
import { parseDate } from '../../db/mappers'
import { OWNERSHIP, type DeletableTable } from '../../db/ownership'
import * as s from '../../db/schema'
import type { PaySlot, TrashEntity, TrashEntry } from '../../models'

const SEP = sql.raw(`' · '`)

// Aliased, since the outer query can be on the same table: unaliased, `id = id` compares a row
// with itself and every label is the first row's (sc-803).
const labelTracker = alias(s.applicationTrackerTable, 'label_tracker')
const labelContact = alias(s.contactTable, 'label_contact')

/** The job title of the application `trackerId` names, with its company. */
function trackerTitle(trackerId: SQLiteColumn | SQL) {
    const tracker = labelTracker
    const listing = s.jobListingTable
    const company = s.companyTable
    return sql<string | null>`(select ${listing.jobTitle} || coalesce(${SEP} || ${company.name}, '')
        from ${s.applicationTrackerTable} as ${tracker} join ${listing} on ${listing.id} = ${tracker.jobListingId}
        left join ${company} on ${company.id} = ${listing.companyId}
        where ${tracker.id} = ${trackerId})`
}

function contactName(contactId: SQLiteColumn) {
    const c = labelContact
    return sql<
        string | null
    >`(select ${c.firstName} || coalesce(' ' || ${c.lastName}, '') from ${s.contactTable} as ${c} where ${c.id} = ${contactId})`
}

const withTracker = (label: SQL | SQLiteColumn, trackerId: SQLiteColumn) =>
    sql`${label} || coalesce(${SEP} || ${trackerTitle(trackerId)}, '')`

const contactLive = (contactId: SQLiteColumn) =>
    sql`exists (select 1 from ${s.contactTable} where ${s.contactTable.id} = ${contactId}
        and ${s.contactTable.objectDeleted} is null)`

const payListing = sql`json_extract(${s.compensationTable.removedFrom}, '$.listingId')`
const payStep = sql`json_extract(${s.compensationTable.removedFrom}, '$.stepId')`
const step = s.applicationTrackerStatusTable
const other = alias(step, 'other')

/** The live step whose key sorts just before the deleted one's: its old slot, as
 *  RestoreApplicationTrackerStatus's `afterId`. Null when it was first. */
const stepBefore = sql<string | null>`(select ${other.id} from ${step} as ${other}
    where ${other.applicationTrackerId} = ${step.applicationTrackerId} and ${other.objectDeleted} is null
    and (${other.position} < ${step.position} or (${other.position} = ${step.position} and ${other.id} < ${step.id}))
    order by ${other.position} desc, ${other.id} desc limit 1)`

type Source = {
    table: DeletableTable
    label: SQL | SQLiteColumn
    /** What else a restore needs to be live. */
    restorable?: SQL
    removedFrom?: SQLiteColumn
    afterStepId?: SQL
}

const SOURCES: { [E in TrashEntity]: Source } = {
    applicationTracker: {
        table: s.applicationTrackerTable,
        label: trackerTitle(s.applicationTrackerTable.id),
    },
    applicationTrackerStatus: {
        table: step,
        label: withTracker(step.status, step.applicationTrackerId),
        afterStepId: stepBefore,
    },
    jobSearch: { table: s.jobSearchTable, label: s.jobSearchTable.name },
    company: { table: s.companyTable, label: s.companyTable.name },
    companyLocation: {
        table: s.companyLocationTable,
        label: sql`coalesce(${s.companyLocationTable.label}, ${s.companyLocationTable.address})`,
    },
    contact: { table: s.contactTable, label: contactName(s.contactTable.id) },
    // A contact's delete takes its links; its restore brings them back.
    applicationContact: {
        table: s.applicationContactTable,
        label: withTracker(
            contactName(s.applicationContactTable.contactId),
            s.applicationContactTable.applicationTrackerId,
        ),
        restorable: contactLive(s.applicationContactTable.contactId),
    },
    applicationProCon: {
        table: s.applicationProConTable,
        label: withTracker(
            s.applicationProConTable.title,
            s.applicationProConTable.applicationTrackerId,
        ),
    },
    applicationQuestion: {
        table: s.applicationQuestionTable,
        label: withTracker(
            s.applicationQuestionTable.question,
            s.applicationQuestionTable.applicationTrackerId,
        ),
    },
    applicationDocument: {
        table: s.applicationDocumentTable,
        label: withTracker(
            sql`coalesce(${s.applicationDocumentTable.fileName}, ${s.applicationDocumentTable.kind})`,
            s.applicationDocumentTable.applicationTrackerId,
        ),
    },
    workExperience: { table: s.workExperienceTable, label: s.workExperienceTable.title },
    journalEntry: { table: s.journalEntryTable, label: s.journalEntryTable.title },
    education: { table: s.educationTable, label: s.educationTable.school },
    certification: { table: s.certificationTable, label: s.certificationTable.name },
    award: { table: s.awardTable, label: s.awardTable.name },
    skill: { table: s.skillTable, label: s.skillTable.name },
    workExperienceReference: {
        table: s.workExperienceReferenceTable,
        label: sql`${contactName(s.workExperienceReferenceTable.contactId)} || coalesce(${SEP} ||
            (select ${s.workExperienceTable.title} from ${s.workExperienceTable}
            where ${s.workExperienceTable.id} = ${s.workExperienceReferenceTable.workExperienceId}), '')`,
        restorable: contactLive(s.workExperienceReferenceTable.contactId),
    },
    applicationStatusOption: {
        table: s.applicationStatusOptionTable,
        label: s.applicationStatusOptionTable.status,
    },
    proConRule: {
        table: s.proConRuleTable,
        label: sql`coalesce(${s.proConRuleTable.title}, ${s.proConRuleTable.condition})`,
    },
    // Only pay a save removed, into a slot still live and empty: a package deleted any other
    // way has no slot, and a slot holding other pay refuses it.
    compensation: {
        table: s.compensationTable,
        removedFrom: s.compensationTable.removedFrom,
        label: sql`coalesce(
            (select ${s.jobListingTable.jobTitle} from ${s.jobListingTable} where ${s.jobListingTable.id} = ${payListing}),
            (select ${withTracker(step.status, step.applicationTrackerId)} from ${step} where ${step.id} = ${payStep}))`,
        restorable: or(
            sql`exists (select 1 from ${s.jobListingTable} where ${s.jobListingTable.id} = ${payListing}
                and ${s.jobListingTable.objectDeleted} is null and ${s.jobListingTable.compensationId} is null)`,
            sql`exists (select 1 from ${step} where ${step.id} = ${payStep}
                and ${step.objectDeleted} is null and ${step.compensationId} is null)`,
        ),
    },
}

/** True when the row has owners and every one is deleted, as `restoreDeleted` refuses. */
function ownersGone(table: DeletableTable): SQL | undefined {
    const edges = OWNERSHIP.filter((e) => e.child === table)
    if (!edges.length) return undefined
    const owners = (deleted: boolean) =>
        or(
            ...edges.map((e) => {
                const join = e.childFk
                    ? sql`${e.parent.id} = ${e.childFk}`
                    : sql`${e.parentFk} = ${table.id}`
                const state = deleted
                    ? isNotNull(e.parent.objectDeleted)
                    : isNull(e.parent.objectDeleted)
                return sql`exists (select 1 from ${e.parent} where ${join} and ${state})`
            }),
        )!
    return and(owners(true), not(owners(false)))
}

/**
 * Every soft-deleted row its restore channel would bring back now, newest first. Rows
 * deleted with an owner that is still deleted are left out: they come back with it,
 * or show here once it is back.
 */
export async function ListTrash(): Promise<TrashEntry[]> {
    const db = getDb()
    const lists = await Promise.all(
        (Object.entries(SOURCES) as [TrashEntity, Source][]).map(async ([entity, src]) => {
            const t = src.table
            const gone = ownersGone(t)
            const rows = await db
                .select({
                    id: t.id,
                    deletedAt: sql<string>`${t.objectDeleted}`,
                    label: sql<string | null>`${src.label}`,
                    removedFrom: sql<string | null>`${src.removedFrom ?? sql`null`}`,
                    afterStepId: sql<string | null>`${src.afterStepId ?? sql`null`}`,
                })
                .from(t)
                .where(and(isNotNull(t.objectDeleted), gone && not(gone), src.restorable))
            return rows.map((r): TrashEntry => ({
                entity,
                id: r.id,
                label: r.label ?? '',
                deletedAt: parseDate(r.deletedAt),
                removedFrom: r.removedFrom ? (JSON.parse(r.removedFrom) as PaySlot) : null,
                afterStepId: r.afterStepId,
            }))
        }),
    )
    return lists
        .flat()
        .sort(
            (a, b) =>
                b.deletedAt.getTime() - a.deletedAt.getTime() ||
                (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
        )
}
