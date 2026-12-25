import { nowIso } from '../clock'
import { sqliteTable, text, integer, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList, jsonCheck } from '../checks'
import { MAX_RATING, MIN_RATING } from '../../shared/companyRating'
import { LOGO_SOURCES } from '../../models/companyModels'
import { randomUUID } from 'node:crypto'

export const companyTable = sqliteTable(
    'company_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        name: text().notNull(),
        url: text(),
        //The employer's own number, printed on the work search report.
        phone: text(),
        description: text(),
        //A review site the user pasted (Glassdoor, Indeed, Blind...) and the rating they copied from it,
        //in tenths of a star. reviewsCheckedAt is written by the handler when the rating changes.
        reviewsUrl: text(),
        reviewsRating: integer(),
        reviewsCheckedAt: text(), //datetime

        //The logo columns are written only by the logo pipeline (main/images + companyHandler), never
        //from a create/update payload. See docs/data.md.

        //Basename of the cached image inside the app's logo directory, not a full
        //path: the directory moves between dev and packaged builds, and a stored
        //absolute path would outlive the location it named.
        logoFileName: text(),
        /** 'site' | 'user' — see LOGO_SOURCES in models/companyModels.ts */
        logoSource: text(),
        logoFetchedAt: text(), //datetime

        //Set when a lookup ran and found nothing. Without it every companies-list
        //render re-attempts the sites that will never resolve; with it a retry is
        //an explicit user action.
        logoLookupFailed: integer({ mode: 'boolean' }).notNull().default(false),
        //Whether that failed lookup was the site refusing us, so the page can say a retry won't
        //help. Read only while logoLookupFailed is set, so the paths that clear it needn't.
        logoLookupBlocked: integer({ mode: 'boolean' }).notNull().default(false),

        //Written only by ResolveCompanyProfile. JSON of shared/companyProfile.ts's CompanyProfile.
        profile: text(),
        profileFetchedAt: text(), //datetime

        //Written only by SaveCompanyResearch: the facts the user accepted from AI research, which
        //override the profile's. JSON of shared/companyResearch.ts's CompanyResearch.
        research: text(),
        researchedAt: text(), //datetime

        //Written only by DeleteCompany with a move-to, read only while deleted: JSON of models'
        //CompanyDeletion, so `trash list` can print a restore that moves the listings back (sc-455).
        deletion: text(),
    },
    (t) => [
        check(
            'company_logoSource',
            sql`${t.logoSource} is null or ${t.logoSource} in (${inList(LOGO_SOURCES)})`,
        ),
        check(
            'company_reviewsRating',
            sql`${t.reviewsRating} between ${sql.raw(String(MIN_RATING))} and ${sql.raw(String(MAX_RATING))}`,
        ),
        jsonCheck('company_profile', t.profile),
        jsonCheck('company_research', t.research),
        jsonCheck('company_deletion', t.deletion),
    ],
)
