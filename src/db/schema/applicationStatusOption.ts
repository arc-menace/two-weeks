import { nowIso } from '../clock'
import { check, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { inList } from '../checks'
import { versionColumn } from '../version'
import { randomUUID } from 'node:crypto'
import { STATUS_KINDS } from '../../shared/applicationStatus'

/**
 * The user's own list of application statuses — the presets the timeline's
 * "Add event" popup offers. A row here is a *choice*, not an event: picking one
 * copies its text, icon and color onto a new applicationTrackerStatus, so
 * renaming a preset later does not rewrite history.
 *
 * Belongs to the single user and so carries no foreign key; it is app
 * configuration, the same way the user row's settings are.
 */
export const applicationStatusOptionTable = sqliteTable(
    'applicationStatusOption_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        status: text().notNull(),

        //Basename of an SVG under src/assets/icons, with no extension. Null falls
        //back to the timeline's plain dot.
        icon: text(),
        //'#rrggbb'. Null means the step uses the timeline's default accent.
        //Validated in the handler rather than by a CHECK.
        color: text(),
        //A StatusKind (shared/applicationStatus.ts), or null for none.
        kind: text(),

        //Where the option sits in the picker, a fractional key (shared/orderKey.ts), so a move is
        //one update and not a rewrite of the list.
        sortOrder: text().notNull().default('a0'),
    },
    (t) => [
        check(
            'applicationStatusOption_kind',
            sql`${t.kind} is null or ${t.kind} in (${inList(STATUS_KINDS)})`,
        ),
    ],
)
