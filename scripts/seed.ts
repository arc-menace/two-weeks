/**
 * Seeds the dev database from the terminal:
 *
 *     npx tsx scripts/seed.ts            # only if the database is empty
 *     npx tsx scripts/seed.ts --force    # seed regardless, appending a copy
 *     npx tsx scripts/seed.ts --marketing  # the invented set for marketing captures
 *     DB_FILE_NAME=file:/path/to.db npx tsx scripts/seed.ts
 *
 * The app seeds an empty database on its own at startup (see shouldSeed() in
 * src/main.ts). This exists for the case that isn't a startup: re-filling a
 * database you just wiped, or pointing at one that is not the dev file.
 *
 * Same DB_FILE_NAME env var and `file:profiles/demo/two-weeks.db` default as config/drizzle.config.ts,
 * so this and `npm run db:studio` look at the same database unless told
 * otherwise.
 */
import 'dotenv/config'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { closeDb, initDb, runMigrations } from '../src/db'
import { startClock } from '../src/db/startClock'
import { isDatabaseEmpty, seedDemoData } from '../src/db/seed'
import { seedMarketingData } from '../src/db/seed/marketing'

const DEV_DB = 'file:profiles/demo/two-weeks.db'
const MIGRATIONS = fileURLToPath(new URL('../drizzle', import.meta.url))
// The terminal isn't an install with a device file, so its rows read as their own device to sync.
const SEED_DEVICE_ID = '00000000-0000-4000-8000-000000005eed'

async function main() {
    const force = process.argv.includes('--force')
    const url = process.env.DB_FILE_NAME ?? DEV_DB
    // A fresh checkout has no profiles/demo/ until the app first runs, and libsql won't make the folder.
    if (url === DEV_DB) mkdirSync('profiles/demo', { recursive: true })

    initDb(url)
    await runMigrations(MIGRATIONS)
    await startClock(SEED_DEVICE_ID)

    if (!force && !(await isDatabaseEmpty())) {
        console.log(`${url} already has data — nothing written. Pass --force to seed anyway.`)
        return
    }

    await (process.argv.includes('--marketing') ? seedMarketingData() : seedDemoData())
    console.log(`Seeded ${url} with demo data.`)
}

main()
    .catch((err: unknown) => {
        console.error('[seed] failed:', err)
        process.exitCode = 1
    })
    // Without this the libsql handle keeps the process alive after the work is done.
    .finally(() => closeDb())
