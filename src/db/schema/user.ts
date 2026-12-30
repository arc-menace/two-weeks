import { nowIso } from '../clock'
import { sqliteTable, text, integer, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList, jsonCheck } from '../checks'
import { CALENDAR_TARGETS, DEFAULT_CALENDAR_TARGET } from '../../shared/calendar'
import { GOAL_PERIODS } from '../../models/userModels'

/**
 * The app tracks exactly one user. The row is pinned to this id so create can
 * upsert onto it, and the CHECK constraint below makes a second row impossible
 * at the database level rather than by convention. Only what follows the user
 * to another machine lives here; the rest is `deviceSettingsTable`.
 */
export const USER_ID = 'singleton'

export const userTable = sqliteTable(
    'user_table',
    {
        id: text()
            .$defaultFn(() => USER_ID)
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),

        firstName: text(),
        lastName: text(),
        email: text(),
        phone: text(),
        //free text, as a resume header writes it ("Denver, CO")
        location: text(),
        //Street address for commute map links. Kept apart from location so it never reaches a resume.
        homeAddress: text(),
        //JSON list of { label, url }. See shared/profile.ts.
        links: text().notNull().default('[]'),
        //markdown. The journal's general notes, for the AI tools.
        journalNotes: text(),

        acceptedTosTimeStamp: text(), //dateTime
        //Set when onboarding's Finish succeeds. Null sends the user back to onboarding.
        onboardingCompletedAt: text(), //dateTime
        //Set once the statuses that became defaults later were offered to this user's list
        //(AddLaterDefaultStatuses), so one they delete stays gone. Main's own; not on the model.
        laterStatusesAddedAt: text(), //dateTime

        //an application will be automatically marked as "ghosted" if no updates happen for 30 days.
        //null means that applications are never automatically marked
        ghostedAfterDays: integer().default(30),

        //how many applications the user is aiming to send, and the stretch of time
        //that count is measured over. Defaults to 10 per day.
        //null count means the user does not want a goal at all. The period stays
        //non-null either way: it is the unit a goal would use, so turning the goal
        //back on remembers the one they last picked.
        applicationGoalCount: integer().default(10),
        /** 'day' | 'week' | 'month' */
        applicationGoalPeriod: text().notNull().default('day'),

        //The yearly pay the user is after, in hundredths of `currency`. Home's
        //pay spread marks it. Null means no target.
        targetAnnualPay: integer(),
        //ISO 4217. The currency Home's pay spread shows. Null means whichever
        //the most applications state.
        currency: text(),

        //Whether a timeline step with no explicit answer counts as done once
        //its date has passed. Off means a step is only ever completed by
        //clicking it. Either way an explicit click wins — see
        //shared/applicationStatus.ts.
        autoCompleteStatuses: integer({ mode: 'boolean' }).notNull().default(true),

        //Leaving or closing an application with unsaved edits saves them instead
        //of asking. Set from the prompt's "don't ask again".
        saveEditsWithoutAsking: integer({ mode: 'boolean' }).notNull().default(false),

        //Template export packs fonts whose license may not allow sharing them
        //(sc-417). Off by default; the export dialog's checkbox remembers it here.
        exportLicensedFonts: integer({ mode: 'boolean' }).notNull().default(false),

        //JSON list of social networks whose links company pages leave out.
        //See shared/companyProfile.ts.
        hiddenProfileLinks: text().notNull().default('[]'),

        //Where "Add to calendar" sends an event first. See shared/calendar.ts.
        calendarTarget: text().notNull().default(DEFAULT_CALENDAR_TARGET),
        //URL template for the 'custom' target, with shared/calendar.ts's placeholders.
        calendarCustomLink: text(),

        //JSON: which resume checks are off, and their limits. See shared/resumeValidation.ts.
        resumeValidation: text().notNull().default('{}'),

        //JSON: notes on and replacements for each AI task's prompt. See shared/aiPrompts.ts.
        aiPrompts: text().notNull().default('{}'),
    },
    (t) => [
        // sql.raw so the id is a DDL literal; an interpolated value becomes a bind
        // parameter, which a CHECK constraint cannot hold.
        check('user_table_singleton', sql`${t.id} = ${sql.raw(`'${USER_ID}'`)}`),
        check(
            'user_applicationGoalPeriod',
            sql`${t.applicationGoalPeriod} in (${inList(GOAL_PERIODS)})`,
        ),
        check('user_calendarTarget', sql`${t.calendarTarget} in (${inList(CALENDAR_TARGETS)})`),
        jsonCheck('user_links', t.links),
        jsonCheck('user_hiddenProfileLinks', t.hiddenProfileLinks),
        jsonCheck('user_resumeValidation', t.resumeValidation),
        jsonCheck('user_aiPrompts', t.aiPrompts),
    ],
)
