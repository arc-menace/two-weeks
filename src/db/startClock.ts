// Starts the clock from the newest version in the database, which is where its last reading persists (sc-329).
import { getTableColumns, getTableName, is, sql } from 'drizzle-orm'
import { SQLiteTable } from 'drizzle-orm/sqlite-core'
import { createClock, installClock, MAX_DRIFT_MS, parseHlc, type Hlc } from './clock'
import * as schema from './schema'
import { getDb } from './index'

const VERSIONED_TABLES = Object.values(schema)
    .filter((value) => is(value, SQLiteTable))
    .filter((table) => 'version' in getTableColumns(table))
    .map((table) => getTableName(table))

/** The newest stamp any synced row holds; null on an empty database. */
export async function newestVersion(): Promise<Hlc | null> {
    const union = VERSIONED_TABLES.map((name) => `SELECT max(version) AS v FROM "${name}"`).join(
        ' UNION ALL ',
    )
    const rows = await getDb().all<{ v: string | null }>(
        sql.raw(`SELECT max(v) AS v FROM (${union})`),
    )
    const newest = rows[0]?.v
    if (!newest) return null
    const last = parseHlc(newest)
    // Only a row written outside the app gets here; all the clock can do then is start from the wall.
    if (!last) console.warn(`[clock] newest version ${JSON.stringify(newest)} is not a stamp`)
    return last
}

/** Every row write stamps a `version`, so no second store has to keep the last reading in step. */
export async function startClock(deviceId: string, wall?: () => number) {
    const last = await newestVersion()
    const ahead = last ? last.wall - (wall ?? Date.now)() : 0
    if (ahead > MAX_DRIFT_MS) {
        console.warn(`[clock] newest stamp is ${Math.round(ahead / 1000)}s ahead of the wall`)
    }
    installClock(createClock({ deviceId, wall, last }))
}
