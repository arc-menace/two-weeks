// The ownership graph, as data.
//
// docs/data.md says deletes cascade by ownership and not by reference. This
// file is that sentence in a form the code can execute: every owning
// relationship in the schema is one edge here, and `cascadeSoftDelete` in
// main/handlers/shared.ts walks it. Nothing else encodes the policy, so the cascades
// cannot drift apart from each other the way five hand-written walks did.
//
// A non-cascade is the *absence* of an edge, expressed by the same mechanism as
// a cascade rather than by a comment: a company does not own the listings that
// reference it, because application history has to outlive what it points at.
//
// The graph must stay a forest — `cascadeSoftDelete` recurses on it. Both that
// and its completeness against the real foreign keys are asserted in
// test/main/db/ownership.test.ts. A table may have several parentFk owners
// (a package hangs off listings and timeline events) as long as each row has
// one; `assertCompensationUnclaimed` is what keeps that true.
import type { ColumnBaseConfig, ColumnDataType } from 'drizzle-orm'
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core'
import * as schema from './schema'

/**
 * Every `id` in the schema is `text().primaryKey()`. Pinning `data`/`notNull`
 * rather than leaving the column as a bare `SQLiteColumn` is what lets
 * `.returning({ id })` infer `string[]` — the wide type infers `unknown`, then
 * `string | null`, and the walker's recursion stops type-checking.
 */
export type IdColumn = SQLiteColumn<
    ColumnBaseConfig<ColumnDataType> & { data: string; notNull: true }
>

export type DeletableTable = SQLiteTable & { id: IdColumn; objectDeleted: SQLiteColumn }

/**
 * An owning relationship, in whichever direction the foreign key runs.
 *
 * `childFk` is the ordinary case: many children each carry their parent's id.
 * `parentFk` is the one-of case, where the parent carries the child's id
 * instead — a listing naming its compensation. Both are ownership; only the
 * join differs, and `cascadeSoftDelete` is the one place that has to care
 * which.
 */
export type OwnershipEdge = {
    parent: DeletableTable
    child: DeletableTable
} & (
    | {
          /** The column on `child` holding the parent's id. */
          childFk: SQLiteColumn
          parentFk?: never
      }
    | {
          /** The column on `parent` holding the child's id. */
          parentFk: SQLiteColumn
          childFk?: never
      }
)

export const OWNERSHIP: readonly OwnershipEdge[] = [
    {
        parent: schema.jobSearchTable,
        child: schema.applicationTrackerTable,
        childFk: schema.applicationTrackerTable.jobSearchId,
    },
    // A search's navigator folders go with it (sc-375); other documents' have no search.
    {
        parent: schema.jobSearchTable,
        child: schema.navigatorFolderTable,
        childFk: schema.navigatorFolderTable.jobSearchId,
    },
    // Activities that belong to no application (sc-499) go with their search.
    {
        parent: schema.jobSearchTable,
        child: schema.jobSearchActivityTable,
        childFk: schema.jobSearchActivityTable.jobSearchId,
    },
    {
        parent: schema.applicationTrackerTable,
        child: schema.applicationTrackerStatusTable,
        childFk: schema.applicationTrackerStatusTable.applicationTrackerId,
    },
    {
        parent: schema.applicationTrackerTable,
        child: schema.applicationProConTable,
        childFk: schema.applicationProConTable.applicationTrackerId,
    },
    {
        parent: schema.applicationTrackerTable,
        child: schema.applicationQuestionTable,
        childFk: schema.applicationQuestionTable.applicationTrackerId,
    },
    // Only the link; the file itself is never deleted with it.
    {
        parent: schema.applicationTrackerTable,
        child: schema.applicationDocumentTable,
        childFk: schema.applicationDocumentTable.applicationTrackerId,
    },
    // Like reference links: DeleteContact stamps these itself.
    {
        parent: schema.applicationTrackerTable,
        child: schema.applicationContactTable,
        childFk: schema.applicationContactTable.applicationTrackerId,
    },
    // A listing only exists as the thing an application applies to; they are
    // created together and go together.
    {
        parent: schema.applicationTrackerTable,
        child: schema.jobListingTable,
        parentFk: schema.applicationTrackerTable.jobListingId,
    },
    // A listing owns the package that advertises it. The key is on the listing,
    // so this is a parentFk edge: a package nothing points at is matched by no
    // edge and survives every listing delete, which is what will let a saved
    // goal package outlive the listings it is compared against.
    {
        parent: schema.jobListingTable,
        child: schema.compensationTable,
        parentFk: schema.jobListingTable.compensationId,
    },
    // An offer or counter belongs to the event it was made at.
    {
        parent: schema.applicationTrackerStatusTable,
        child: schema.compensationTable,
        parentFk: schema.applicationTrackerStatusTable.compensationId,
    },
    {
        parent: schema.compensationTable,
        child: schema.compensationItemTable,
        childFk: schema.compensationItemTable.compensationId,
    },
    // An office is only a company's; it goes with the company and comes back with it.
    {
        parent: schema.companyTable,
        child: schema.companyLocationTable,
        childFk: schema.companyLocationTable.companyId,
    },
    {
        parent: schema.workExperienceTable,
        child: schema.journalEntryTable,
        childFk: schema.journalEntryTable.workExperienceId,
    },
    // The experience owns its reference links. The contact cannot also own
    // them — that would give a link two parents and break the forest — so
    // DeleteContact stamps them itself. See NON_OWNING below.
    {
        parent: schema.workExperienceTable,
        child: schema.workExperienceReferenceTable,
        childFk: schema.workExperienceReferenceTable.workExperienceId,
    },
    // A tag has one owner column per kind of journal row; its CHECK keeps exactly one set,
    // so each row still has one parent.
    {
        parent: schema.workExperienceTable,
        child: schema.journalTagTable,
        childFk: schema.journalTagTable.workExperienceId,
    },
    {
        parent: schema.journalEntryTable,
        child: schema.journalTagTable,
        childFk: schema.journalTagTable.journalEntryId,
    },
    {
        parent: schema.educationTable,
        child: schema.journalTagTable,
        childFk: schema.journalTagTable.educationId,
    },
    {
        parent: schema.certificationTable,
        child: schema.journalTagTable,
        childFk: schema.journalTagTable.certificationId,
    },
    {
        parent: schema.awardTable,
        child: schema.journalTagTable,
        childFk: schema.journalTagTable.awardId,
    },
]

/**
 * Foreign keys that deliberately do *not* own
 */
export const NON_OWNING: readonly string[] = [
    // Deleting a company leaves its listings; the company reads back as null.
    'jobListing_table.companyId',
    'jobListing_table.hirerId',
    // Deleting an office leaves the listings at it; the location reads back as none.
    'jobListing_table.companyLocationId',
    // A pointer, not a parent. The store falls back when it names a deleted search.
    'deviceSettings_table.activeJobSearchId',
    // Deleting a company leaves past jobs and the people who work there.
    'workExperience_table.companyId',
    // Deleting a job leaves its awards; the link reads back as none.
    'award_table.workExperienceId',
    'contact_table.companyId',
    // Not a cascade edge, but not left dangling either: DeleteContact stamps
    // these links in its own transaction.
    'workExperienceReference_table.contactId',
    'applicationContact_table.contactId',
    // Deleting a folder moves what it holds up a level (DeleteNavigatorFolder), so neither owns.
    'navigatorFolder_table.parentId',
    'applicationTracker_table.folderId',
]
