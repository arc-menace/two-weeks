// Backups (sc-141): the copy before a migration, "Back up now", and a restore at the next start.
import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import {
    cp,
    mkdir,
    mkdtemp,
    readdir,
    readFile,
    rename,
    rm,
    stat,
    utimes,
    writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { crc32 } from 'node:zlib'
import { createClient } from '@libsql/client'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest'
import { appliedMigrations, closeDb, getDb, initDb, writeTransaction } from '../../../src/db'
import { writeFileWhenWritable } from '../../../src/db/writeHold'
import { applicationDocumentTable, companyTable } from '../../../src/db/schema'
import { initTranscripts, writeTranscript } from '../../../src/main/ai/interviewTranscripts'
import { TranscriptFolder } from '../../../src/main/ai/transcriptFolder'
import { SaveBackup } from '../../../src/main/backup/backupFile'
import {
    createBackups,
    ExpireBackups,
    installBackups,
    type BackupOptions,
} from '../../../src/main/backup/backupState'
import {
    MigrationFailedError,
    migrateWithBackup,
    NewerDatabaseError,
    refuseNewerDatabase,
} from '../../../src/main/backup/migrationBackup'
import {
    applyPendingRestore,
    cancelRestore,
    DiscardBackup,
    isRestoreReady,
    OpenBackup,
    RestoreBackup,
    RestoreFailedError,
    settleRestore,
} from '../../../src/main/backup/restore'
import {
    createSingletonRows,
    GetDeviceSettings,
    UpdateDeviceSettings,
} from '../../../src/main/handlers/userHandler'
import { MIGRATIONS_FOLDER } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationDocument,
    makeApplicationTracker,
    makeCompany,
    makeContact,
    makeWorkExperience,
} from '../helpers/factories'

// Fails chosen renames, as a file another program holds would.
const renames = vi.hoisted(() => ({
    fail: (_from: string, _to: string): boolean => false,
    count: 0,
}))
vi.mock('../../../src/main/atomicWrite', async (original) => {
    const real = await original<typeof import('../../../src/main/atomicWrite')>()
    return {
        ...real,
        renameOver: (from: string, to: string) =>
            renames.fail(from, to)
                ? Promise.reject(new Error(`EPERM: rename ${to}`))
                : real.renameOver(from, to),
    }
})

// Runs as a file is opened or deleted, so a test can act, or fail, at that moment.
const files = vi.hoisted(() => ({
    before: (_call: 'open' | 'rm', _file: string): void | Promise<void> => {},
    huge: '',
}))
vi.mock('node:fs/promises', async (original) => {
    const real = await original<typeof import('node:fs/promises')>()
    return {
        ...real,
        open: (async (file: string, ...rest: [string?]) => {
            await files.before('open', file)
            return real.open(file, ...rest)
        }) as typeof real.open,
        rm: (async (file: string, ...rest: [object?]) => {
            await files.before('rm', file)
            return real.rm(file, ...rest)
        }) as typeof real.rm,
        stat: (async (file: string) => {
            const info = await real.stat(file)
            return path.basename(file) === files.huge ? { ...info, size: 2 * 1024 ** 3 } : info
        }) as typeof real.stat,
    }
})

let root: string
let options: BackupOptions

/** An install of its own under `root`, as a profile's paths would name it. */
function install(name: string, version = '1.0.0'): BackupOptions {
    const at = (file: string) => path.join(root, name, file)
    return {
        version,
        dbFile: at('two-weeks.db'),
        migrationsFolder: path.join(root, 'drizzle'),
        backupsFolder: at('backups'),
        restoreFolder: at('restore'),
        appVersionFile: at('app-version'),
        folders: {
            images: at('images'),
            attachments: at('attachments'),
            interviews: at('interviews'),
            chats: at('chats'),
        },
        downloadsFolder: at('Downloads'),
    }
}

setFlagsFromString('--expose-gc')
const collectGarbage = runInNewContext('gc') as () => void

/** libsql holds a file until its statements are collected, and Windows won't move or delete it before that. */
async function letGoOfFiles() {
    collectGarbage()
    await new Promise((resolve) => setImmediate(resolve))
}

/** Closes the database and lets go of every file, as the end of the process does. */
async function quit() {
    await closeDb()
    await letGoOfFiles()
}

/** What createServices does with the database at a start. */
async function start(next: BackupOptions) {
    await quit()
    options = next
    await mkdir(path.dirname(next.dbFile), { recursive: true })
    installBackups(createBackups(next))
    refuseNewerDatabase()
    await applyPendingRestore()
    initDb(`file:${next.dbFile}`)
    await migrateWithBackup()
}

async function addMigration(name: string, sql: string) {
    const folder = path.join(root, 'drizzle', name)
    await mkdir(folder)
    await writeFile(path.join(folder, 'migration.sql'), sql)
}

const names = async () => (await getDb().select().from(companyTable)).map((row) => row.name)
/** Finished ones: Windows can keep an emptied snapshot until the process ends. */
const backups = async () =>
    (await readdir(options.backupsFolder).catch(() => [])).filter(
        (name) => !name.endsWith('.partial'),
    )

async function put(file: string, content: string) {
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, content)
}

async function backUp(name = 'backup.zip') {
    const target = path.join(root, name)
    await expect(SaveBackup(() => Promise.resolve(target))).resolves.toBe(true)
    return target
}

/** A backup of what's here with more files in it, as another system or a crafted zip could name them. */
async function backUpWith(extra: Record<string, string>, overrides: object = {}) {
    const good = unzipSync(await readFile(await backUp()))
    const manifest = {
        ...(JSON.parse(strFromU8(good['backup.json']!)) as { files: Record<string, number> }),
        ...overrides,
    }
    const added: Record<string, Uint8Array> = {}
    for (const [name, content] of Object.entries(extra)) {
        added[name] = strToU8(content)
        manifest.files[name] = crc32(added[name])
    }
    const file = path.join(root, 'crafted.zip')
    await writeFile(
        file,
        zipSync({ ...good, 'backup.json': strToU8(JSON.stringify(manifest)), ...added }),
    )
    return file
}

/** A copy of the closed database, as a user might make one. */
async function copyDatabase() {
    await quit()
    const copy = path.join(root, 'copy.db')
    await cp(options.dbFile, copy)
    await start(options)
    return copy
}

/** Picks and confirms, then starts again. */
async function restore(file: string) {
    const restart = vi.fn()
    await RestoreBackup((await OpenBackup(file)).token, restart)
    expect(restart).toHaveBeenCalledOnce()
    await start(options)
}

beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    root = await mkdtemp(path.join(inject('testRunDir'), 'backup-'))
    await cp(MIGRATIONS_FOLDER, path.join(root, 'drizzle'), { recursive: true })
    await start(install('first'))
})

afterEach(async () => {
    vi.restoreAllMocks()
    Object.assign(renames, { fail: () => false, count: 0 })
    Object.assign(files, { before: () => {}, huge: '' })
    await quit()
    await rm(root, { recursive: true, force: true }).catch(() => undefined)
})

describe('a start', () => {
    it('makes no backup for a new database, or with nothing to migrate', async () => {
        expect(await backups()).toEqual([])
        await start(install('first', '1.1.0'))
        expect(await backups()).toEqual([])
    })

    it('backs up first when migrations are pending, named for the version that ran before', async () => {
        await makeCompany({ name: 'Acme' })
        await addMigration('20990101000000_extra', 'CREATE TABLE extra (id text)')
        await start(install('first', '1.1.0'))

        const [backup, ...rest] = await backups()
        expect(rest).toEqual([])
        expect(backup).toMatch(/^two-weeks-1\.0\.0-\d{4}-.*\.db$/)
        const copy = createClient({ url: `file:${path.join(options.backupsFolder, backup!)}` })
        const { rows } = await copy.execute('SELECT name FROM company_table')
        expect(rows.map((row) => row.name)).toEqual(['Acme'])
        expect(await appliedMigrations(copy)).not.toContain('20990101000000_extra')
        copy.close()
        expect(await appliedMigrations()).toContain('20990101000000_extra')
    })

    it('stops on a failed migration, with the backup named and no migration applied', async () => {
        await makeCompany({ name: 'Acme' })
        await addMigration('20990101000000_fine', 'CREATE TABLE extra (id text)')
        await addMigration('20990102000000_broken', 'ALTER TABLE missing ADD COLUMN x text')

        const err = await start(install('first', '1.1.0')).catch((e: unknown) => e)
        expect(err).toBeInstanceOf(MigrationFailedError)
        expect(existsSync((err as MigrationFailedError).backup)).toBe(true)
        expect((await appliedMigrations()).filter((name) => name.startsWith('2099'))).toEqual([])
        expect(await names()).toEqual(['Acme'])
    })

    it('does not say the data is as it was when the failure came after the migrations', async () => {
        await addMigration('20990101000000_drop', 'DROP TABLE award_table')
        const err = await start(install('first', '1.1.0')).catch((e: unknown) => e)
        expect(err).toBeInstanceOf(Error)
        expect(err).not.toBeInstanceOf(MigrationFailedError)
        expect(await appliedMigrations()).toContain('20990101000000_drop')
    })

    it('names no backup when a new database fails to migrate, since there is none', async () => {
        await addMigration('20990101000000_broken', 'ALTER TABLE missing ADD COLUMN x text')
        const err = await start(install('second')).catch((e: unknown) => e)
        expect(err).toBeInstanceOf(Error)
        expect(err).not.toBeInstanceOf(MigrationFailedError)
        expect(await backups()).toEqual([])
    })

    it('names the backup "unknown" after a version that did not record itself', async () => {
        await rm(options.appVersionFile)
        await addMigration('20990101000000_extra', 'CREATE TABLE extra (id text)')
        await start(options)
        expect((await backups())[0]).toMatch(/^two-weeks-unknown-\d{4}-/)
    })

    it('does not migrate when the backup fails', async () => {
        await addMigration('20990101000000_extra', 'CREATE TABLE extra (id text)')
        await writeFile(options.backupsFolder, 'a file where the folder goes')
        await expect(start(install('first', '1.1.0'))).rejects.toThrow()
        expect(await appliedMigrations()).not.toContain('20990101000000_extra')
    })

    it('keeps the newest five, going by date rather than version, and other files', async () => {
        const old = (version: string, day: number) =>
            `two-weeks-${version}-2026-01-0${day}T00-00-00-000Z.db`
        for (let day = 1; day <= 6; day++)
            await put(path.join(options.backupsFolder, old(`${9 - day}.0.0`, day)), '')
        await put(path.join(options.backupsFolder, 'mine.db'), '')
        await addMigration('20990101000000_extra', 'CREATE TABLE extra (id text)')
        await start(install('first', '1.1.0'))

        const left = await backups()
        expect(left).toHaveLength(6)
        expect(left).toContain('mine.db')
        expect(left).not.toContain(old('8.0.0', 1))
        expect(left).not.toContain(old('7.0.0', 2))
        expect(left).toContain(old('3.0.0', 6))
    })
})

describe('a database from another version (sc-788)', () => {
    const NEWER = '20990101000000_newer'
    const updateApp = async () => {
        await addMigration(NEWER, 'CREATE TABLE newer (id text)')
        await start(install('first', '2.0.0'))
    }
    const goBackToOldApp = () => rm(path.join(root, 'drizzle', NEWER), { recursive: true })

    /** Every file of the install with its checksum. */
    async function contents() {
        const folder = path.dirname(options.dbFile)
        const entries = await readdir(folder, { recursive: true, withFileTypes: true })
        const sums: Record<string, number> = {}
        for (const entry of entries.filter((found) => found.isFile())) {
            const file = path.join(entry.parentPath, entry.name)
            sums[path.relative(folder, file)] = crc32(await readFile(file))
        }
        return sums
    }

    it('is refused when newer, with every file left as it was', async () => {
        await updateApp()
        await goBackToOldApp()
        await quit()
        // A start that goes ahead deletes this, and runs the migration.
        await put(path.join(options.backupsFolder, 'half.partial'), 'half a backup')
        await addMigration('20980101000000_ours', 'CREATE TABLE ours (id text)')
        const before = await contents()

        const err = await start(install('first')).catch((e: unknown) => e)
        expect(err).toBeInstanceOf(NewerDatabaseError)
        expect((err as NewerDatabaseError).unknown).toEqual([NEWER])
        expect(await contents()).toEqual(before)
    })

    it('is refused when the newer migration is only in the WAL a crash left', async () => {
        await quit()
        const crashed = install('crashed')
        await mkdir(path.dirname(crashed.dbFile))
        await cp(options.dbFile, crashed.dbFile)
        const client = createClient({ url: `file:${options.dbFile}` })
        await client.execute({
            sql: 'INSERT INTO __drizzle_migrations (hash, created_at, name) VALUES (?, ?, ?)',
            args: ['hash', 0, NEWER],
        })
        await cp(`${options.dbFile}-wal`, `${crashed.dbFile}-wal`)
        client.close()

        installBackups(createBackups(crashed))
        expect(() => refuseNewerDatabase()).toThrow(NewerDatabaseError)
    })

    it('keeps a waiting restore for the newer version', async () => {
        await updateApp()
        await RestoreBackup((await OpenBackup(await backUp())).token, () => {})
        await goBackToOldApp()
        await expect(start(install('first'))).rejects.toThrow(NewerDatabaseError)
        expect(isRestoreReady()).toBe(true)
    })

    it('is refused when a restore cut short puts a newer one in place', async () => {
        await updateApp()
        await goBackToOldApp()
        await quit()
        const made = await backups()
        await put(
            path.join(options.restoreFolder, 'ready'),
            JSON.stringify({ token: 'cut', previous: 'before.zip' }),
        )
        await mkdir(path.join(options.restoreFolder, 'cut'))
        await rename(options.dbFile, path.join(options.restoreFolder, 'cut', 'two-weeks.db'))

        await expect(start(install('first'))).rejects.toThrow(NewerDatabaseError)
        expect(await backups()).toEqual(made)
    })

    it('leaves a file it cannot read to the restore that replaces it', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        await makeCompany({ name: 'Acme' })
        await RestoreBackup((await OpenBackup(await backUp())).token, () => {})
        await quit()
        await writeFile(options.dbFile, 'not a database')
        await start(options)
        expect(await names()).toEqual(['Acme'])
    })

    // Each release had the first few of these, so together they are every version's database.
    const shipped = readdirSync(MIGRATIONS_FOLDER).sort()
    it.each(shipped.map((last, index) => [last, index + 1] as const))(
        'opens and updates when it stopped at %s',
        async (_last, count) => {
            for (const name of shipped.slice(count))
                await rm(path.join(root, 'drizzle', name), { recursive: true })
            await start(install('old', '1.0.0-beta.1'))
            expect(await appliedMigrations()).toEqual(shipped.slice(0, count))
            // A build whose checkout had other line endings recorded another hash.
            const client = createClient({ url: `file:${options.dbFile}` })
            await client.execute("UPDATE __drizzle_migrations SET hash = 'other'")
            client.close()

            await cp(MIGRATIONS_FOLDER, path.join(root, 'drizzle'), { recursive: true })
            await start(install('old'))
            expect(await appliedMigrations()).toEqual(shipped)
            expect(await backups()).toHaveLength(count < shipped.length ? 1 : 0)
        },
    )
})

describe('Back up now', () => {
    it('writes nothing when the dialog is cancelled', async () => {
        const pick = vi.fn(() => Promise.resolve(null))
        await expect(SaveBackup(pick)).resolves.toBe(false)
        expect(pick).toHaveBeenCalledWith(
            expect.stringMatching(/Downloads.two weeks backup \d{4}-\d\d-\d\d\.zip$/),
        )
        expect(await backups()).toEqual([])
    })

    it('leaves the old file and no partial one when it fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        await put(options.folders.images, 'a file where the folder goes')
        const target = path.join(root, 'out', 'backup.zip')
        await put(target, 'last week')
        await expect(SaveBackup(() => Promise.resolve(target))).rejects.toThrow(
            `Couldn't save the backup to ${target}.`,
        )
        expect(await readdir(path.dirname(target))).toEqual(['backup.zip'])
        await expect(readFile(target, 'utf8')).resolves.toBe('last week')
        // Windows can keep the snapshot until the process ends, but with nothing in it.
        for (const name of await readdir(options.backupsFolder))
            expect((await stat(path.join(options.backupsFolder, name))).size).toBe(0)
    })

    it('leaves out what was deleted, with its files', async () => {
        const image = (id: string) => path.join(options.folders.images, `${id}-ab12cd34.png`)
        const kept = await makeContact({ firstName: 'Kept' })
        const gone = await makeContact({
            firstName: 'Gonebridge',
            objectDeleted: isoDaysFromNow(-1),
        })
        await put(image(kept.id), 'png')
        await put(image(gone.id), 'png')
        const tracker = await makeApplicationTracker()
        const link = await makeApplicationDocument({
            applicationTrackerId: tracker.id,
            documentId: null,
            fileName: 'cv.pdf',
            fileHash: 'hash',
            objectDeleted: isoDaysFromNow(-1),
        })
        await put(path.join(options.folders.attachments, link.id, 'cv.pdf'), 'pdf')
        const job = await makeWorkExperience({ objectDeleted: isoDaysFromNow(-1) })
        const transcript = randomUUID()
        initTranscripts(options.folders.interviews)
        await mkdir(options.folders.interviews, { recursive: true })
        await writeTranscript({
            version: 3,
            id: transcript,
            target: { kind: 'job', id: job.id },
            state: 'done',
            draft: null,
            messages: [],
            workingCopy: null,
            startCopy: null,
            usage: null,
            startedAt: '',
            updatedAt: '',
            userEdits: [],
        })

        const zip = unzipSync(await readFile(await backUp()))
        expect(Object.keys(zip).sort()).toEqual([
            'backup.json',
            `images/${path.basename(image(kept.id))}`,
            'two-weeks.db',
        ])
        const database = Buffer.from(zip['two-weeks.db']!)
        expect(database.includes('Kept')).toBe(true)
        expect(database.includes('Gonebridge')).toBe(false)
    })

    it('leaves out files still being written, but not ones only named alike', async () => {
        for (const name of ['.a.json.0123abcd.tmp', '.notes.tmp'])
            await put(path.join(options.folders.chats, name), '{')
        const zip = unzipSync(await readFile(await backUp()))
        expect(Object.keys(zip).sort()).toEqual(['backup.json', 'chats/.notes.tmp', 'two-weeks.db'])
    })

    it('saves nothing over the size a restore can read', async () => {
        files.huge = 'scan.pdf'
        await put(path.join(options.folders.attachments, 'link', 'scan.pdf'), 'pdf')
        const target = path.join(root, 'backup.zip')
        await expect(SaveBackup(() => Promise.resolve(target))).rejects.toThrow('too large')
        expect(existsSync(target)).toBe(false)
    })

    it('goes on without a file deleted while it runs', async () => {
        for (const name of ['a.json', 'b.json'])
            await put(path.join(options.folders.chats, name), '1')
        files.before = (call, file) => {
            if (call === 'open' && path.basename(file) === 'a.json') rmSync(file)
        }
        const zip = unzipSync(await readFile(await backUp()))
        expect(Object.keys(zip).sort()).toEqual(['backup.json', 'chats/b.json', 'two-weeks.db'])
    })
})

describe('Old automatic backups', () => {
    it('go even when one of them cannot be deleted', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const old = [1, 2].map((day) => `before-restore-2020-01-0${day}T00-00-00-000Z.zip`)
        for (const name of old) await put(path.join(options.backupsFolder, name), '')
        files.before = (_call, file) => {
            if (path.basename(file) === old[0]) throw new Error('EPERM')
        }
        await expect(ExpireBackups()).resolves.toBe(1)
        expect(await backups()).toEqual([old[0]])
        expect(warn).toHaveBeenCalledOnce()
    })

    it('leave nothing of one a crash cut short', async () => {
        for (const name of ['x.partial', 'x.partial-journal'])
            await put(path.join(options.backupsFolder, name), 'deleted text')
        await start(options)
        expect(await readdir(options.backupsFolder)).toEqual([])
    })

    it('go once a deleted row in them would have been purged', async () => {
        const at = (days: number) => isoDaysFromNow(days).replace(/[:.]/g, '-')
        const old = [`two-weeks-1.0.0-${at(-31)}.db`, `before-restore-${at(-31)}.zip`]
        const recent = [`two-weeks-1.0.0-${at(-29)}.db`, `before-restore-${at(-29)}.zip`]
        for (const name of [...old, ...recent, 'mine.db'])
            await put(path.join(options.backupsFolder, name), '')
        await expect(ExpireBackups()).resolves.toBe(2)
        expect((await backups()).sort()).toEqual([...recent, 'mine.db'].sort())
    })
})

describe('Restore from file', () => {
    // A zip inside the zip, with the signature a streaming reader would take for the entry's end.
    const DOCX = 'PK\x03\x04 docx PK\x07\x08 more PK\x01\x02'

    it('reproduces the data and files in a fresh install', async () => {
        await makeCompany({ name: 'Acme' })
        await put(path.join(options.folders.images, 'logo.png'), 'png')
        await put(path.join(options.folders.attachments, 'link', 'Résumé.docx'), DOCX)
        await put(path.join(options.folders.interviews, 'a.json'), '{"a":1}')
        await put(path.join(options.folders.chats, 'b.json'), '{"b":1}')
        const file = await backUp()

        await start(install('second'))
        await makeCompany({ name: 'Replaced' })
        await put(path.join(options.folders.images, 'replaced.png'), 'old')
        await restore(file)

        expect(await names()).toEqual(['Acme'])
        const { images, attachments, interviews, chats } = options.folders
        expect(await readdir(images)).toEqual(['logo.png'])
        expect(await readFile(path.join(attachments, 'link', 'Résumé.docx'), 'utf8')).toBe(DOCX)
        expect(await readFile(path.join(interviews, 'a.json'), 'utf8')).toBe('{"a":1}')
        expect(await readFile(path.join(chats, 'b.json'), 'utf8')).toBe('{"b":1}')
        expect(isRestoreReady()).toBe(false)
        expect(existsSync(options.restoreFolder)).toBe(false)
    })

    it('keeps an attached file whose name starts with a dot', async () => {
        const file = path.join(options.folders.attachments, randomUUID(), '.cv.pdf')
        await put(file, 'pdf')
        await restore(await backUp())
        await expect(readFile(file, 'utf8')).resolves.toBe('pdf')
    })

    it.each([
        ['CV\\final.pdf', 'CV_final.pdf'],
        ['Why us?.pdf', 'Why us_.pdf'],
        ['Cover: letter.pdf', 'Cover_ letter.pdf'],
        ['aux.pdf', '_aux.pdf'],
        ['cv.', 'cv_'],
    ])('takes an attached file another system named "%s"', async (fileName, stored) => {
        const tracker = await makeApplicationTracker()
        const { id } = await makeApplicationDocument({
            applicationTrackerId: tracker.id,
            documentId: null,
            fileName,
            fileHash: 'hash',
        })
        await restore(await backUpWith({ [`attachments/${id}/${fileName}`]: 'pdf' }))
        const [row] = await getDb().select().from(applicationDocumentTable)
        expect(row!.fileName).toBe(stored)
        expect(await readdir(path.join(options.folders.attachments, id))).toEqual([stored])
    })

    it('finds a file an earlier restore renamed from a copy of the database made before it', async () => {
        const { id } = await makeApplicationDocument({ fileName: 'Why us?.pdf', fileHash: 'hash' })
        await put(path.join(options.folders.attachments, id, 'Why us_.pdf'), 'pdf')
        await restore(await copyDatabase())
        const [row] = await getDb().select().from(applicationDocumentTable)
        expect(row!.fileName).toBe('Why us_.pdf')
    })

    it('leaves the names in a copy of the database alone when no restore renamed their files', async () => {
        await makeApplicationDocument({ fileName: 'Why us?.pdf', fileHash: 'hash' })
        await restore(await copyDatabase())
        const [row] = await getDb().select().from(applicationDocumentTable)
        expect(row!.fileName).toBe('Why us?.pdf')
    })

    it.each([
        ['newer', 0, 3600],
        ['a little older, as a checkpoint leaves it', 5, 0],
    ])('takes the changes a crash left beside a database in a WAL %s', async (_age, db, wal) => {
        const at = (seconds: number) => new Date(Date.UTC(2021, 0) + seconds * 1000)
        const copy = path.join(root, 'crashed.db')
        await makeCompany({ name: 'Acme' })
        // Open, so nothing has moved the WAL into the database yet.
        await cp(options.dbFile, copy)
        await cp(`${options.dbFile}-wal`, `${copy}-wal`)
        await utimes(copy, at(db), at(db))
        await utimes(`${copy}-wal`, at(wal), at(wal))
        await start(install('second'))

        const { createdAt } = await OpenBackup(copy)
        expect(createdAt).toEqual(at(Math.max(db, wal)))
        await restore(copy)
        expect(await names()).toEqual(['Acme'])
    })

    it('ignores the WAL of an earlier copy, which would take the database back to it', async () => {
        await makeCompany({ name: 'Old' })
        const wal = path.join(root, 'copy.db-wal')
        await cp(`${options.dbFile}-wal`, wal)
        await utimes(wal, new Date(2021, 0), new Date(2021, 0))
        await makeCompany({ name: 'New' })
        await restore(await copyDatabase())
        expect((await names()).sort()).toEqual(['New', 'Old'])
    })

    it.each(['DROP TABLE award_table', 'ALTER TABLE company_table DROP COLUMN description'])(
        'refuses a database the app could not start on, after %s',
        async (sql) => {
            const copy = await copyDatabase()
            const client = createClient({ url: `file:${copy}` })
            await client.executeMultiple(`PRAGMA foreign_keys = OFF; ${sql}`)
            client.close()
            await letGoOfFiles()
            await expect(OpenBackup(copy)).rejects.toThrow("isn't a two weeks backup")
        },
    )

    it('refuses a damaged database', async () => {
        await makeCompany({ name: 'Acme Damaged' })
        const copy = await copyDatabase()
        const good = await readFile(copy)

        const page = Math.floor(good.indexOf('Acme Damaged') / 4096) * 4096
        expect(page).toBeGreaterThan(0)
        await writeFile(copy, Buffer.from(good).fill(0xff, page, page + 4096))
        await expect(OpenBackup(copy)).rejects.toThrow("isn't a two weeks backup")

        // The count of unused pages, which only the check itself notices is wrong.
        const miscounted = Buffer.from(good)
        miscounted.writeUInt32BE(good.readUInt32BE(36) + 7, 36)
        await writeFile(copy, miscounted)
        await expect(OpenBackup(copy)).rejects.toThrow("isn't a two weeks backup")
    })

    it('says when the file cannot be read', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        await expect(OpenBackup(path.join(root, 'gone.zip'))).rejects.toThrow(
            "Couldn't read that file",
        )
    })

    it.each([{ version: undefined }, { createdAt: undefined }, { createdAt: 'x' }, { files: {} }])(
        'refuses a manifest with %o',
        async (overrides) => {
            const file = await backUpWith({}, overrides)
            await expect(OpenBackup(file)).rejects.toThrow("isn't a two weeks backup")
        },
    )

    it('lets writes through again when the current data cannot be saved', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const file = await backUp()
        const { token } = await OpenBackup(file)
        renames.fail = (_from, to) => path.basename(to).startsWith('before-restore-')
        const restart = vi.fn()
        const restoring = RestoreBackup(token, restart)
        const write = writeTransaction((tx) => tx.insert(companyTable).values({ name: 'Late' }))
        await expect(restoring).rejects.toThrow("Couldn't save the backup")
        await write
        expect(await names()).toEqual(['Late'])
        expect(restart).not.toHaveBeenCalled()
        expect(isRestoreReady()).toBe(false)

        renames.fail = () => false
        await restore(file)
        expect(await names()).toEqual([])
    })

    it('is not taken for ready by a marker an earlier start could not delete', async () => {
        const { token } = await OpenBackup(await backUp())
        await put(path.join(options.restoreFolder, 'ready'), '{"token":"old","previous":"old.zip"}')
        const restoring = RestoreBackup(token, () => {})
        expect(settleRestore()).toBe(false)
        await expect(restoring).rejects.toThrow('called off')
    })

    it('backs up what it replaces, which can be restored in turn, deleted rows too', async () => {
        const file = await backUp()
        await makeCompany({ name: 'Newer', objectDeleted: isoDaysFromNow(-1) })
        await restore(file)
        expect(await names()).toEqual([])

        const [before] = await backups()
        expect(before).toMatch(/^before-restore-.*\.zip$/)
        await restore(path.join(options.backupsFolder, before!))
        expect(await names()).toEqual(['Newer'])
    })

    it('takes a copy from before an update, leaving images alone, and migrates it', async () => {
        await makeCompany({ name: 'Acme' })
        await put(path.join(options.folders.images, 'logo.png'), 'png')
        await addMigration('20990101000000_extra', 'CREATE TABLE extra (id text)')
        await start(install('first', '1.1.0'))
        await makeCompany({ name: 'Newer' })
        const copy = path.join(options.backupsFolder, (await backups())[0]!)

        await expect(OpenBackup(copy)).resolves.toMatchObject({ databaseOnly: true })
        await restore(copy)
        expect(await names()).toEqual(['Acme'])
        expect(await appliedMigrations()).toContain('20990101000000_extra')
        expect(await readdir(options.folders.images)).toEqual(['logo.png'])
    })

    it('changes nothing until the restart, and nothing at all when the quit is called off', async () => {
        const file = await backUp()
        await makeCompany({ name: 'Newer' })
        await RestoreBackup((await OpenBackup(file)).token, () => {})
        expect(await names()).toEqual(['Newer'])
        expect(isRestoreReady()).toBe(true)

        cancelRestore()
        expect(isRestoreReady()).toBe(false)
        await start(options)
        expect(await names()).toEqual(['Newer'])
        expect(existsSync(options.restoreFolder)).toBe(false)
    })

    it('carries on at the next start when one was cut short', async () => {
        await makeCompany({ name: 'Acme' })
        await put(path.join(options.folders.images, 'logo.png'), 'png')
        const file = await backUp()
        await start(install('second'))
        const { token } = await OpenBackup(file)
        await RestoreBackup(token, () => {})
        // As a crash after the first folder's move leaves it.
        await rm(options.folders.images, { recursive: true, force: true })
        await cp(path.join(options.restoreFolder, token, 'images'), options.folders.images, {
            recursive: true,
        })
        await rm(path.join(options.restoreFolder, token, 'images'), { recursive: true })

        await start(options)
        expect(await names()).toEqual(['Acme'])
        expect(await readdir(options.folders.images)).toEqual(['logo.png'])
    })

    it('refuses a token that is not the last backup opened', async () => {
        const file = await backUp()
        const { token } = await OpenBackup(file)
        await OpenBackup(file)
        const restart = vi.fn()
        await expect(RestoreBackup(token, restart)).rejects.toThrow('no longer open')
        expect(restart).not.toHaveBeenCalled()
    })

    it('refuses a backup from a newer version', async () => {
        await addMigration('20990101000000_extra', 'CREATE TABLE extra (id text)')
        await start(install('first', '2.0.0'))
        const file = await backUp()
        await rm(path.join(root, 'drizzle', '20990101000000_extra'), { recursive: true })
        await expect(OpenBackup(file)).rejects.toThrow('from a newer version')
    })

    it('refuses files that are not a backup', async () => {
        const manifest = strToU8(
            '{"version":"1.0.0","createdAt":"2026-01-01T00:00:00.000Z","files":{"two-weeks.db":1}}',
        )
        const files: Record<string, Uint8Array> = {
            'text.zip': strToU8('not a zip'),
            'other.zip': zipSync({ 'readme.txt': strToU8('hi') }),
            'bad-db.zip': zipSync({ 'backup.json': manifest, 'two-weeks.db': strToU8('nope') }),
            'bad-manifest.zip': zipSync({ 'backup.json': strToU8('{'), 'two-weeks.db': manifest }),
        }
        for (const [name, bytes] of Object.entries(files)) {
            const file = path.join(root, name)
            await writeFile(file, bytes)
            await expect(OpenBackup(file), name).rejects.toThrow("isn't a two weeks backup")
        }
        const other = path.join(root, 'other.db')
        const client = createClient({ url: `file:${other}` })
        await client.execute('CREATE TABLE notes (id text)')
        client.close()
        await expect(OpenBackup(other)).rejects.toThrow("isn't a two weeks backup")
    })

    it.each([
        'images/../../../escaped.txt',
        'images/..\\escaped.txt',
        'images/a/b\\c.png',
        'attachments/a\\b',
        'images/./a.png',
        'images//a.png',
        'images',
        'documents/cv.md',
        'device.json',
    ])('refuses a zip that names %s', async (name) => {
        const file = await backUpWith({ [name]: 'x' })
        await expect(OpenBackup(file)).rejects.toThrow("isn't a two weeks backup")
        expect(existsSync(path.join(root, 'first', 'escaped.txt'))).toBe(false)
        expect(existsSync(path.join(root, 'escaped.txt'))).toBe(false)
    })

    it('refuses a backup with one damaged file', async () => {
        await put(path.join(options.folders.images, 'logo.png'), 'the logo bytes')
        const file = await backUp()
        const bytes = await readFile(file)
        const at = bytes.indexOf('the logo bytes')
        expect(at).toBeGreaterThan(0)
        bytes[at] = 0
        await writeFile(file, bytes)
        await expect(OpenBackup(file)).rejects.toThrow("isn't a two weeks backup")
    })

    it('refuses a backup its migrations fail on, before anything is replaced', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const file = await backUp()
        await addMigration('20990101000000_broken', 'ALTER TABLE missing ADD COLUMN x text')
        await expect(OpenBackup(file)).rejects.toThrow("couldn't be updated")
    })

    it('holds writes from the safety copy until the quit is called off, so none is lost', async () => {
        const file = await backUp()
        await RestoreBackup((await OpenBackup(file)).token, () => {})
        let saved = false
        const write = writeTransaction((tx) =>
            tx.insert(companyTable).values({ name: 'Late' }),
        ).then(() => (saved = true))
        // A read goes through the same driver, so the write has had its turn by the time it answers.
        expect(await names()).toEqual([])
        expect(saved).toBe(false)

        cancelRestore()
        await write
        expect(await names()).toEqual(['Late'])
    })

    it("keeps this install's own choice on sharing usage data", async () => {
        await createSingletonRows()
        await UpdateDeviceSettings({ telemetryEnabled: true })
        const file = await backUp()
        await UpdateDeviceSettings({ telemetryEnabled: false })
        await restore(file)
        await expect(GetDeviceSettings()).resolves.toMatchObject({ telemetryEnabled: false })
    })

    it('undoes a restore that fails halfway, so the app opens on the data it had', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        await makeCompany({ name: 'Acme' })
        await put(path.join(options.folders.images, 'new.png'), 'new')
        await put(path.join(options.folders.chats, 'new.json'), '{}')
        const file = await backUp()
        await start(install('second'))
        await makeCompany({ name: 'Mine' })
        await put(path.join(options.folders.images, 'mine.png'), 'mine')
        await RestoreBackup((await OpenBackup(file)).token, () => {})
        await quit()

        // The database goes last, so the folders have moved by then.
        renames.fail = (_from, to) => to === options.dbFile && renames.count++ === 0
        await expect(applyPendingRestore()).resolves.toMatchObject({
            message: expect.stringContaining('EPERM') as string,
        })
        renames.fail = () => false
        await start(options)
        expect(await names()).toEqual(['Mine'])
        expect(await readdir(options.folders.images)).toEqual(['mine.png'])
        // This install had no chats folder.
        expect(await readdir(options.folders.chats)).toEqual([])
        expect(existsSync(options.restoreFolder)).toBe(false)
    })

    it('does not start after an undone restore whose marker stays, or the next start would redo it', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const file = await backUp()
        await makeCompany({ name: 'Mine' })
        await RestoreBackup((await OpenBackup(file)).token, () => {})
        await quit()
        renames.fail = (_from, to) => to === options.dbFile && renames.count++ === 0
        files.before = (call, name) => {
            if (call === 'rm' && path.basename(name) === 'ready')
                throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' })
        }
        await expect(applyPendingRestore()).rejects.toThrow('EBUSY')
    })

    it('names the backup of the old data when the undo fails too, and can retry', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        await makeCompany({ name: 'Acme' })
        const file = await backUp()
        await start(install('second'))
        await RestoreBackup((await OpenBackup(file)).token, () => {})
        await quit()

        renames.fail = (_from, to) => to === options.dbFile
        const err = await applyPendingRestore().catch((e: unknown) => e)
        expect(err).toBeInstanceOf(RestoreFailedError)
        expect(existsSync((err as RestoreFailedError).previous)).toBe(true)

        renames.fail = () => false
        await start(options)
        expect(await names()).toEqual(['Acme'])
    })

    it.each(['', '{', 'null', '{}'])(
        'starts on the current data when the marker reads "%s"',
        async (text) => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
            await makeCompany({ name: 'Mine' })
            await put(path.join(options.restoreFolder, 'ready'), text)
            await start(options)
            expect(await names()).toEqual(['Mine'])
            expect(isRestoreReady()).toBe(false)
            expect(warn).toHaveBeenCalledOnce()
        },
    )

    /** A start cut short once the current database was set aside, before the new one took its place. */
    async function cutShort() {
        const file = await backUp()
        await makeCompany({ name: 'Mine' })
        const { token } = await OpenBackup(file)
        await RestoreBackup(token, () => {})
        await quit()
        const replaced = path.join(options.restoreFolder, `${token}-replaced`)
        await mkdir(replaced)
        await rename(options.dbFile, path.join(replaced, 'two-weeks.db'))
        return { ready: path.join(options.restoreFolder, 'ready'), replaced }
    }

    it('puts back what a cut short restore set aside when the marker is damaged', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const { ready } = await cutShort()
        await writeFile(ready, '{')
        await start(options)
        expect(await names()).toEqual(['Mine'])
    })

    it('does not start, or delete what was set aside, when the marker cannot be read', async () => {
        const { ready, replaced } = await cutShort()
        await rm(ready)
        // Reading a folder fails with something other than "not there".
        await mkdir(ready)
        await expect(applyPendingRestore()).rejects.toThrow()
        expect(await readdir(replaced)).toEqual(['two-weeks.db'])
    })

    it('starts on the restored data when the marker cannot be deleted', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        await makeCompany({ name: 'Acme' })
        const file = await backUp()
        await makeCompany({ name: 'Newer' })
        files.before = (call, name) => {
            if (call === 'rm' && path.basename(name) === 'ready')
                throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' })
        }
        await restore(file)
        expect(await names()).toEqual(['Acme'])
        expect(warn).toHaveBeenCalledWith('[backup] restore marker not deleted:', expect.anything())
    })

    it('fails a held write at the quit, since it would go into the replaced data', async () => {
        const file = await backUp()
        await RestoreBackup((await OpenBackup(file)).token, () => {})
        const add = (name: string) =>
            writeTransaction((tx) => tx.insert(companyTable).values({ name }))
        const held = add('Held')
        expect(settleRestore()).toBe(true)
        await expect(held).rejects.toThrow("wasn't saved")
        await expect(add('Later')).rejects.toThrow("wasn't saved")

        await start(options)
        expect(await names()).toEqual([])
        await add('After')
        expect(await names()).toEqual(['After'])
    })

    it.each([
        ['the quit is called off', cancelRestore],
        ['the app quits', settleRestore],
    ])('does not restore when %s during the safety copy', async (_when, stop) => {
        files.before = letGoOfFiles
        const file = await backUp()
        const { token } = await OpenBackup(file)
        const restart = vi.fn()
        const restoring = RestoreBackup(token, restart)
        const write = writeTransaction((tx) => tx.insert(companyTable).values({ name: 'Late' }))
        stop()
        await expect(restoring).rejects.toThrow('called off')
        await write
        expect(restart).not.toHaveBeenCalled()
        expect(isRestoreReady()).toBe(false)
        expect(await readdir(options.restoreFolder)).toEqual([])

        await start(options)
        expect(await names()).toEqual(['Late'])
    })

    it('holds AI transcripts too, which have no row', async () => {
        const chats = new TranscriptFolder(
            'chats',
            () => true,
            (raw) => raw as { updatedAt: string },
        )
        chats.init(options.folders.chats)
        const file = await backUp()
        const { token } = await OpenBackup(file)
        const partials = async () =>
            (await readdir(options.backupsFolder)).filter((name) => name.endsWith('.partial'))
        const left = (await partials()).length
        // Started before the hold and still going once the database is copied, so the safety copy waits for it.
        const before = writeFileWhenWritable(async () => {
            await vi.waitFor(
                async () => expect((await partials()).length).toBeGreaterThan(left),
                4000,
            )
            // Time for a safety copy that doesn't wait to have listed the folder.
            for (let i = 0; i < 100; i++) await readdir(root)
            await put(
                path.join(options.folders.chats, 'before.json'),
                '{"updatedAt":"2026-01-01T00:00:00.000Z"}',
            )
        })
        await RestoreBackup(token, () => {})
        await before
        const [zip] = await backups()
        const saved = unzipSync(await readFile(path.join(options.backupsFolder, zip!)))
        expect(Object.keys(saved)).toContain('chats/before.json')

        const purged = chats.purge(-1)
        // Time for the purge to reach its delete.
        for (let i = 0; i < 50; i++) await readdir(options.folders.chats)
        const during = chats.write('during', { updatedAt: '' })
        expect(await names()).toEqual([])
        expect(await readdir(options.folders.chats)).toEqual(['before.json'])
        cancelRestore()
        await expect(purged).resolves.toBe(1)
        await during
    })

    it('keeps the usage data choice over a copy of a live database, which is in WAL mode', async () => {
        await createSingletonRows()
        await UpdateDeviceSettings({ telemetryEnabled: true })
        await quit()
        const live = path.join(root, 'live.db')
        await cp(options.dbFile, live)
        const client = createClient({ url: `file:${live}` })
        const { rows } = await client.execute('PRAGMA journal_mode')
        client.close()
        expect(rows[0]?.journal_mode).toBe('wal')

        await start(options)
        await UpdateDeviceSettings({ telemetryEnabled: false })
        const { token } = await OpenBackup(live)
        await RestoreBackup(token, () => {})
        // Nothing beside the database that the restore would leave behind.
        expect(await readdir(path.join(options.restoreFolder, token))).toEqual(['two-weeks.db'])
        await start(options)
        await expect(GetDeviceSettings()).resolves.toMatchObject({ telemetryEnabled: false })
    })

    it('leaves no unpacked copy of a backup passed over', async () => {
        files.before = letGoOfFiles
        const file = await backUp()
        await OpenBackup(file)
        const { token } = await OpenBackup(file)
        expect(await readdir(options.restoreFolder)).toEqual([token])
        await DiscardBackup()
        expect(await readdir(options.restoreFolder)).toEqual([])
        await expect(RestoreBackup(token, () => {})).rejects.toThrow('no longer open')
    })

    it('unpacks files past one batch, empty ones included', async () => {
        const big = 'x'.repeat(20 * 1024 ** 2)
        for (const name of ['a.png', 'b.png'])
            await put(path.join(options.folders.images, name), big)
        await put(path.join(options.folders.images, 'c.png'), '')
        const { token } = await OpenBackup(await backUp())
        const images = path.join(options.restoreFolder, token, 'images')
        const sizes = await Promise.all(
            ['a.png', 'b.png', 'c.png'].map(
                async (name) => (await stat(path.join(images, name))).size,
            ),
        )
        expect(sizes).toEqual([big.length, big.length, 0])
    })

    it('keeps the newest three backups of replaced data, the new one whatever its date', async () => {
        const old = (year: number) => `before-restore-${year}-01-01T00-00-00-000Z.zip`
        for (const year of [2001, 2002, 2098, 2099])
            await put(path.join(options.backupsFolder, old(year)), '')
        await restore(await backUp())
        const left = await backups()
        expect(left).toHaveLength(3)
        expect(left).toEqual(expect.arrayContaining([old(2098), old(2099)]))
    })
})
