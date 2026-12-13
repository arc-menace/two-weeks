import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'

// Plain `npm start` keeps its database in profiles/demo/ (see dbFile()), so a
// relative path here and the running app are the same file. To inspect another
// profile or an installed build, set DB_FILE_NAME — e.g. file:profiles/work/two-weeks.db,
// or on Linux file:$HOME/.config/two-weeks/two-weeks.db.
const DEV_DB = 'file:profiles/demo/two-weeks.db'

export default defineConfig({
    out: './drizzle',
    // The barrel only. A glob over the directory would match both user.ts and
    // index.ts and report every table as a duplicate; pointing at src/db/ would
    // drag in index.ts, which imports electron and cannot be loaded here.
    schema: './src/db/schema/index.ts',
    dialect: 'sqlite',
    dbCredentials: {
        url: process.env.DB_FILE_NAME ?? DEV_DB,
    },
})
