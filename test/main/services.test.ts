// createServices() as main.ts runs it, against one temp folder: the whole graph builds
// from paths alone, in an order where each service finds what it needs.
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest'
import { closeDb } from '../../src/db'
import { startClock } from '../../src/db/startClock'
import { writeTranscript, type InterviewTranscript } from '../../src/main/ai/interviewTranscripts'
import { readPrompt } from '../../src/main/ai/prompts'
import { NewerDatabaseError } from '../../src/main/backup/migrationBackup'
import { GetDeviceIdPrefix } from '../../src/main/device'
import { documentStore } from '../../src/main/documents/documentStoreState'
import { stopHistory } from '../../src/main/documents/history'
import { SaveCalendarFile } from '../../src/main/handlers/calendarHandler'
import type { PickSavePath } from '../../src/main/handlers/shared'
import { createSingletonRows, GetUser } from '../../src/main/handlers/userHandler'
import { getImageDir } from '../../src/main/images/imageStore'
import { renderToolPath } from '../../src/main/render/tools'
import { createServices, type ServicePaths } from '../../src/main/services'
import { MIGRATIONS_FOLDER } from './helpers/db'
import { makeApplicationTrackerStatus } from './helpers/factories'

let root: string
let paths: ServicePaths
let services: Awaited<ReturnType<typeof createServices>>

beforeAll(async () => {
    root = await mkdtemp(path.join(inject('testRunDir'), 'services-'))
    const at = (name: string) => path.join(root, name)
    paths = {
        deviceFile: at('device.json'),
        activeMonthFile: at('active-month.json'),
        dbFile: at('two-weeks.db'),
        migrationsFolder: MIGRATIONS_FOLDER,
        imageDir: at('images'),
        cacheDir: at('cache'),
        sourceSwitchFile: null,
        promptsFolder: at('prompts'),
        interviewsDir: at('interviews'),
        chatsDir: at('chats'),
        researchJobsFile: at('research-jobs.json'),
        attachmentsDir: at('attachments'),
        backupsFolder: at('backups'),
        restoreFolder: at('restore'),
        appVersionFile: at('app-version'),
        licenseFile: at('LICENSE'),
        noticesFiles: [at('NOTICES.txt')],
        renderToolsFolder: at('vendor'),
        renderCacheFolder: at('render-cache'),
        typstTemplatesFolder: at('typst-templates'),
        historyFolder: at('history'),
        defaultResumeFolder: at('Documents'),
        dataFolder: root,
        documentImportsFolder: at('template-imports'),
        pdfExportsFolder: at('pdf-exports'),
        pdfExportSettingsFile: at('pdf-export.json'),
        documentsFolder: at('My Documents'),
        downloadsFolder: at('Downloads'),
        calendarFilesFolder: at('calendar'),
        reportsFolder: at('reports'),
    }
    await mkdir(paths.promptsFolder)
    await writeFile(path.join(paths.promptsFolder, 'hello.md'), 'Hello from the prompts folder\n')
    // Left over from a run that quit with a template import waiting.
    await mkdir(paths.documentImportsFolder)
    await writeFile(path.join(paths.documentImportsFolder, 'stale.zip'), 'old')

    services = await createServices(paths, { version: '1.2.3', trash: () => Promise.resolve() })
})

afterAll(async () => {
    await stopHistory()
    await closeDb()
})

describe('createServices', () => {
    it('opens and migrates the database at dbFile', async () => {
        expect(existsSync(paths.dbFile)).toBe(true)
        await expect(GetUser()).rejects.toThrow('user row missing')
        await createSingletonRows()
        await expect(GetUser()).resolves.toMatchObject({ firstName: null })
    })

    it('names the device from deviceFile, writing it when missing', async () => {
        const { id } = JSON.parse(await readFile(paths.deviceFile, 'utf8')) as { id: string }
        await expect(GetDeviceIdPrefix()).resolves.toBe(id.slice(0, 8))
    })

    it('points each store at its own path', async () => {
        expect(getImageDir()).toBe(paths.imageDir)
        await expect(readPrompt('hello.md')).resolves.toBe('Hello from the prompts folder')
        expect(path.dirname(renderToolPath('typst'))).toBe(paths.renderToolsFolder)
    })

    it("builds the interview transcripts it installs, on the profile's folder", async () => {
        const open: InterviewTranscript = {
            version: 3,
            id: '3f0c7a52-9d1e-4b1a-8c55-0a1b2c3d4e5f',
            target: { kind: 'outsideWork', id: null },
            state: 'open',
            draft: null,
            messages: [],
            workingCopy: null,
            startCopy: null,
            usage: null,
            startedAt: '',
            updatedAt: '',
            userEdits: [],
        }
        await writeTranscript(open)
        expect(await services.transcripts.folder.read(open.id)).toMatchObject({ id: open.id })
        expect(existsSync(path.join(paths.interviewsDir, `${open.id}.json`))).toBe(true)
    })

    it('builds the history and document store it installs (sc-683)', () => {
        expect(services.history.options.root).toBe(paths.historyFolder)
        expect(services.documentStore).toBe(documentStore())
        expect(services.documentStore.options).toMatchObject({
            defaultFolder: paths.defaultResumeFolder,
            dataFolder: paths.dataFolder,
            startersFolder: path.join(paths.typstTemplatesFolder, 'starters'),
        })
    })

    it('starts an .ics save in downloadsFolder', async () => {
        const step = await makeApplicationTrackerStatus({ eventDate: '2026-11-17T00:00:00.000Z' })
        const pick = vi.fn<PickSavePath>(() => Promise.resolve(null))
        await SaveCalendarFile([step.id], pick)
        expect(pick).toHaveBeenCalledWith(path.join(paths.downloadsFolder, 'two weeks events.ics'))
    })

    it('empties the template staging folder', () => {
        expect(existsSync(paths.documentImportsFolder)).toBe(false)
    })

    it('stops on a database from a newer version before making anything beside it (sc-788)', async () => {
        const folder = path.join(root, 'newer')
        const at = (name: string) => path.join(folder, name)
        await mkdir(folder)
        const db = new DatabaseSync(at('two-weeks.db'))
        db.exec('CREATE TABLE __drizzle_migrations (name text)')
        db.exec("INSERT INTO __drizzle_migrations VALUES ('20990101000000_newer')")
        db.close()
        const newer = {
            ...paths,
            dbFile: at('two-weeks.db'),
            deviceFile: at('device.json'),
            backupsFolder: at('backups'),
            restoreFolder: at('restore'),
            appVersionFile: at('app-version'),
        }
        await expect(
            createServices(newer, { version: '1.2.3', trash: () => Promise.resolve() }),
        ).rejects.toThrow(NewerDatabaseError)
        expect(await readdir(folder)).toEqual(['two-weeks.db'])
    })

    // Last: it restarts the services, as the next launch after the file was damaged would.
    it('takes the device id back from the newest stamp when deviceFile is damaged', async () => {
        const { id } = JSON.parse(await readFile(paths.deviceFile, 'utf8')) as { id: string }
        // clockSetup swaps in the test device's clock each test; put back the one createServices started.
        await startClock(id)
        await makeApplicationTrackerStatus()
        await stopHistory()
        await closeDb()
        await writeFile(paths.deviceFile, '{ "id": ')
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        await createServices(paths, { version: '1.2.3', trash: () => Promise.resolve() })
        warn.mockRestore()
        expect(JSON.parse(await readFile(paths.deviceFile, 'utf8'))).toEqual({ id })
        await expect(GetDeviceIdPrefix()).resolves.toBe(id.slice(0, 8))
    })
})
