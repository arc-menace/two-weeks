import { defineRelations } from 'drizzle-orm'
import * as schema from './schema'

// drizzle v1 takes a relations object instead of the raw schema record.
// Add a second callback arg here as you define relations between tables.
export const relations = defineRelations(schema, (r) => ({
    jobListingTable: {
        company: r.one.companyTable({
            from: r.jobListingTable.companyId,
            to: r.companyTable.id,
        }),
        hirer: r.one.companyTable({
            from: r.jobListingTable.hirerId,
            to: r.companyTable.id,
        }),
        companyLocation: r.one.companyLocationTable({
            from: r.jobListingTable.companyLocationId,
            to: r.companyLocationTable.id,
        }),
        // The listing holds the key, so this is an ordinary forward side like
        // `company`. It is not declared in reverse: nothing in the app asks a
        // package what points at it.
        compensation: r.one.compensationTable({
            from: r.jobListingTable.compensationId,
            to: r.compensationTable.id,
        }),
    },
    applicationTrackerTable: {
        jobSearch: r.one.jobSearchTable({
            from: r.applicationTrackerTable.jobSearchId,
            to: r.jobSearchTable.id,
            optional: false,
        }),
        jobListing: r.one.jobListingTable({
            from: r.applicationTrackerTable.jobListingId,
            to: r.jobListingTable.id,
            optional: false,
        }),
        statuses: r.many.applicationTrackerStatusTable(),
        prosCons: r.many.applicationProConTable(),
        questions: r.many.applicationQuestionTable(),
        documents: r.many.applicationDocumentTable(),
        contacts: r.many.applicationContactTable(),
    },
    applicationDocumentTable: {
        applicationTracker: r.one.applicationTrackerTable({
            from: r.applicationDocumentTable.applicationTrackerId,
            to: r.applicationTrackerTable.id,
            optional: false,
        }),
    },
    applicationContactTable: {
        applicationTracker: r.one.applicationTrackerTable({
            from: r.applicationContactTable.applicationTrackerId,
            to: r.applicationTrackerTable.id,
            optional: false,
        }),
        contact: r.one.contactTable({
            from: r.applicationContactTable.contactId,
            to: r.contactTable.id,
            optional: false,
        }),
    },
    applicationQuestionTable: {
        applicationTracker: r.one.applicationTrackerTable({
            from: r.applicationQuestionTable.applicationTrackerId,
            to: r.applicationTrackerTable.id,
            optional: false,
        }),
    },
    applicationProConTable: {
        applicationTracker: r.one.applicationTrackerTable({
            from: r.applicationProConTable.applicationTrackerId,
            to: r.applicationTrackerTable.id,
            optional: false,
        }),
    },
    applicationTrackerStatusTable: {
        applicationTracker: r.one.applicationTrackerTable({
            from: r.applicationTrackerStatusTable.applicationTrackerId,
            to: r.applicationTrackerTable.id,
            optional: false,
        }),
        compensation: r.one.compensationTable({
            from: r.applicationTrackerStatusTable.compensationId,
            to: r.compensationTable.id,
        }),
    },
    compensationTable: {
        items: r.many.compensationItemTable(),
    },
    compensationItemTable: {
        compensation: r.one.compensationTable({
            from: r.compensationItemTable.compensationId,
            to: r.compensationTable.id,
            optional: false,
        }),
    },
    workExperienceTable: {
        company: r.one.companyTable({
            from: r.workExperienceTable.companyId,
            to: r.companyTable.id,
        }),
        entries: r.many.journalEntryTable(),
        references: r.many.workExperienceReferenceTable(),
        tags: r.many.journalTagTable({
            from: r.workExperienceTable.id,
            to: r.journalTagTable.workExperienceId,
        }),
    },
    journalEntryTable: {
        workExperience: r.one.workExperienceTable({
            from: r.journalEntryTable.workExperienceId,
            to: r.workExperienceTable.id,
        }),
        tags: r.many.journalTagTable({
            from: r.journalEntryTable.id,
            to: r.journalTagTable.journalEntryId,
        }),
    },
    educationTable: {
        tags: r.many.journalTagTable({
            from: r.educationTable.id,
            to: r.journalTagTable.educationId,
        }),
    },
    certificationTable: {
        tags: r.many.journalTagTable({
            from: r.certificationTable.id,
            to: r.journalTagTable.certificationId,
        }),
    },
    awardTable: {
        tags: r.many.journalTagTable({
            from: r.awardTable.id,
            to: r.journalTagTable.awardId,
        }),
    },
    contactTable: {
        company: r.one.companyTable({
            from: r.contactTable.companyId,
            to: r.companyTable.id,
        }),
    },
    workExperienceReferenceTable: {
        workExperience: r.one.workExperienceTable({
            from: r.workExperienceReferenceTable.workExperienceId,
            to: r.workExperienceTable.id,
            optional: false,
        }),
        contact: r.one.contactTable({
            from: r.workExperienceReferenceTable.contactId,
            to: r.contactTable.id,
            optional: false,
        }),
    },
}))
