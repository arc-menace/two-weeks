// Backups (sc-141): the copy before a migration, "Back up now", and a restore at the next start.
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { crc32 } from 'node:zlib'
import { createClient } from '@libsql/client'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest'
import { appliedMigrations, closeDb, getDb, initDb, writeTransaction } from '../../../src/db'
import { companyTable } from '../../../src/db/schema'
import { TranscriptFolder } from '../../../src/main/ai/transcriptFolder'
import { SaveBackup } from '../../../src/main/backup/backupFile'
import {
    createBackups,
    installBackups,
    type BackupOptions,
} from '../../../src/main/backup/backupState'
import { MigrationFailedError, migrateWithBackup } from '../../../src/main/backup/migrationBackup'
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
import { makeCompany } from '../helpers/factories'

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

/** What createServices does with the database at a start. */
async function start(next: BackupOptions) {
    await closeDb()
    options = next
    await mkdir(path.dirname(next.dbFile), { recursive: true })
    installBackups(createBackups(next))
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
const backups = () => readdir(options.backupsFolder).catch(() => [])

async function put(file: string, content: string) {
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, content)
}

async function backUp(name = 'backup.zip') {
    const target = path.join(root, name)
    await expect(SaveBackup(() => Promise.resolve(target))).resolves.toBe(true)
    return target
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
    await closeDb()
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
        expect(await backups()).toEqual([])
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

    it('backs up what it replaces, which can be restored in turn', async () => {
        const file = await backUp()
        await makeCompany({ name: 'Newer' })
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

    it.each(['images/../../../escaped.txt', 'images/..\\escaped.txt', 'device.json'])(
        'refuses a zip that names %s',
        async (name) => {
            const good = unzipSync(await readFile(await backUp()))
            const manifest = JSON.parse(strFromU8(good['backup.json']!)) as {
                files: Record<string, number>
            }
            const content = strToU8('x')
            manifest.files[name] = crc32(content)
            const file = path.join(root, 'crafted.zip')
            await writeFile(
                file,
                zipSync({
                    ...good,
                    'backup.json': strToU8(JSON.stringify(manifest)),
                    [name]: content,
                }),
            )
            await expect(OpenBackup(file)).rejects.toThrow("isn't a two weeks backup")
            expect(existsSync(path.join(root, 'first', 'escaped.txt'))).toBe(false)
            expect(existsSync(path.join(root, 'escaped.txt'))).toBe(false)
        },
    )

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
        await closeDb()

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

    it('names the backup of the old data when the undo fails too, and can retry', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        await makeCompany({ name: 'Acme' })
        const file = await backUp()
        await start(install('second'))
        await RestoreBackup((await OpenBackup(file)).token, () => {})
        await closeDb()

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
        // Started before the hold, so the safety copy has it.
        const before = chats.write('before', { updatedAt: '' })
        await RestoreBackup((await OpenBackup(file)).token, () => {})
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
        await closeDb()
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
