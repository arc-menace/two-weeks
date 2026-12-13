import { nowIso } from '../clock'
import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { jsonCheck } from '../checks'
import { sql } from 'drizzle-orm'
import { companyTable } from './company'
import { companyLocationTable } from './companyLocation'
import { compensationTable } from './compensation'
import { randomUUID } from 'node:crypto'

export const jobListingTable = sqliteTable(
    'jobListing_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        jobTitle: text().notNull(),
        companyId: text().references(() => companyTable.id),
        //for jobs listed through a hiring agency. The user may or may not know the company that is hiring at first
        hirerId: text().references(() => companyTable.id),
        description: text(),
        jobListingUrl: text(),
        datePosted: text(),

        // Position type is two orthogonal axes, not one enum: a job can be a
        // part-time seasonal contract. Both are open text, typed in jobListingModels.ts.
        /** 'fullTime' | 'partTime' | 'perDiem' | null for unknown */
        employmentType: text(),
        /** 'permanent' | 'contract' | 'contractToHire' | 'temporary' | 'seasonal'
         *  | 'internship' | 'apprenticeship' | null for unknown */
        engagementType: text(),
        /** Drives contract-duration totals for engagements that are not open-ended. */
        contractLengthMonths: integer(),

        /** 'onsite' | 'hybrid' | 'remote' | null for unknown */
        workplaceType: text(),
        onsiteDaysPerWeek: integer(),
        /** Free text as the listing writes it; several places are joined with '; '. */
        location: text(),
        //The office the job is at, one of companyId's. Not owned, and cleared when it isn't that company's.
        companyLocationId: text().references(() => companyLocationTable.id),
        /** 0 to 100; a stated range keeps its upper bound. 0 is "no travel", null unknown. */
        travelPercent: integer(),
        //A SENIORITY_LEVELS value or null; open text like the type columns so a new level needs no migration.
        seniority: text(),
        //JSON { name, years }[]. Validated in the handler, parsed in the mapper.
        skills: text().notNull().default('[]'),

        /** The pay the listing states. */
        compensationId: text().references(() => compensationTable.id),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('jobListing_companyId_idx').on(t.companyId),
        index('jobListing_hirerId_idx').on(t.hirerId),
        index('jobListing_companyLocationId_idx').on(t.companyLocationId),

        // The partial index below can't serve the foreign key check a hard delete of a package makes (sc-195).
        index('jobListing_compensationId_idx').on(t.compensationId),
        uniqueIndex('jobListing_compensationId_unq')
            .on(t.compensationId)
            .where(sql`${t.compensationId} is not null and ${t.objectDeleted} is null`),
        jsonCheck('jobListing_skills', t.skills),
    ],
)
