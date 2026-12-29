// registerIpc()'s file dialogs (sc-312), with the modules they feed mocked so a pick's path can be checked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IpcContract } from '../../../src/shared/ipcContract'
import { IMPORT_EXTENSIONS } from '../../../src/shared/applicationImport'
import { SIGNATURE_EXTENSIONS } from '../../../src/shared/signature'
import { FONT_FILE_EXTENSIONS } from '../../../src/main/render/fonts'

type Handle = (event: unknown, ...args: unknown[]) => Promise<unknown>

const electron = vi.hoisted(() => ({
    registrations: [] as { channel: string; handler: Handle }[],
    showOpenDialog: vi.fn(),
    showSaveDialog: vi.fn(),
}))

vi.mock('electron', () => ({
    ipcMain: {
        on: vi.fn(),
        handle: (channel: string, handler: Handle) => {
            electron.registrations.push({ channel, handler })
        },
    },
    dialog: { showOpenDialog: electron.showOpenDialog, showSaveDialog: electron.showSaveDialog },
}))

// Reads Forge's build-time globals at import, as in ipc.test.ts.
vi.mock('../../../src/main/app/restartWatch', () => ({
    IsRestartNeeded: () => Promise.resolve(false),
}))
vi.mock('../../../src/main/app/window', () => ({ openLogWindow: vi.fn(), emit: vi.fn() }))

// What each dialog hands its path or PickSavePath to; the rest of each module stays real.
const picked = vi.hoisted(() => ({
    ProposeResumeFolder: vi.fn(),
    LinkApplicationFile: vi.fn(),
    OpenDocumentPackage: vi.fn(),
    ExportDocumentAs: vi.fn(),
    AddFontFile: vi.fn(),
    AddSignatureFile: vi.fn(),
    OpenImportFile: vi.fn(),
    SavePdfAs: vi.fn(),
    OpenCalendarFile: vi.fn(),
    SaveCalendarFile: vi.fn(),
    SaveWorkSearchReport: vi.fn(),
    SaveBugReport: vi.fn(),
    SaveBackup: vi.fn(),
    SaveDataExport: vi.fn(),
    OpenBackup: vi.fn(),
}))

vi.mock('../../../src/main/documents/resumeFolders', async (original) => ({
    ...(await original()),
    ProposeResumeFolder: picked.ProposeResumeFolder,
}))
vi.mock('../../../src/main/handlers/applicationDocumentHandler', async (original) => ({
    ...(await original()),
    LinkApplicationFile: picked.LinkApplicationFile,
}))
vi.mock('../../../src/main/documents/documentPackages', async (original) => ({
    ...(await original()),
    OpenDocumentPackage: picked.OpenDocumentPackage,
    ExportDocumentAs: picked.ExportDocumentAs,
}))
vi.mock('../../../src/main/render/fonts', async (original) => ({
    ...(await original()),
    AddFontFile: picked.AddFontFile,
}))
vi.mock('../../../src/main/documents/signature', async (original) => ({
    ...(await original()),
    AddSignatureFile: picked.AddSignatureFile,
}))
vi.mock('../../../src/main/import/table', async (original) => ({
    ...(await original()),
    OpenImportFile: picked.OpenImportFile,
}))
vi.mock('../../../src/main/documents/pdfExport', async (original) => ({
    ...(await original()),
    SavePdfAs: picked.SavePdfAs,
}))
vi.mock('../../../src/main/handlers/calendarHandler', async (original) => ({
    ...(await original()),
    OpenCalendarFile: picked.OpenCalendarFile,
    SaveCalendarFile: picked.SaveCalendarFile,
}))
vi.mock('../../../src/main/report/workSearchReport', async (original) => ({
    ...(await original()),
    SaveWorkSearchReport: picked.SaveWorkSearchReport,
}))
vi.mock('../../../src/main/bugReport', async (original) => ({
    ...(await original()),
    SaveBugReport: picked.SaveBugReport,
}))

vi.mock('../../../src/main/export/dataExport', async (original) => ({
    ...(await original()),
    SaveDataExport: picked.SaveDataExport,
}))
vi.mock('../../../src/main/backup/backupFile', async (original) => ({
    ...(await original()),
    SaveBackup: picked.SaveBackup,
}))
vi.mock('../../../src/main/backup/restore', async (original) => ({
    ...(await original()),
    OpenBackup: picked.OpenBackup,
}))

import { registerIpc } from '../../../src/main/ipc/ipc'

const RESULT = { from: 'module' }
const PATH = '/picked/thing'
let window: object | null

function invoke<K extends keyof IpcContract>(channel: K, ...args: Parameters<IpcContract[K]>) {
    const found = electron.registrations.find((r) => r.channel === channel)
    if (!found) throw new Error(`no handler registered for ${channel}`)
    return found.handler({ sender: 'fake' }, ...args) as ReturnType<IpcContract[K]>
}

beforeEach(() => {
    window = {}
    electron.registrations.length = 0
    electron.showOpenDialog.mockReset()
    electron.showSaveDialog.mockReset()
    for (const fn of Object.values(picked)) fn.mockReset().mockResolvedValue(RESULT)
    registerIpc(() => window as never)
})

afterEach(() => vi.restoreAllMocks())

const EXPORT = {
    tables: ['contacts' as const],
    format: 'csv' as const,
    jobSearchId: null,
    longText: true,
}

const DOCUMENT_FILTERS = [
    { name: 'Documents', extensions: ['pdf', 'docx', 'doc', 'md', 'odt', 'rtf', 'txt'] },
    { name: 'All files', extensions: ['*'] },
]

// [name, invoke it, its dialog options, the module it feeds, the args that module gets after a pick, what a cancel returns]
const openPicks: [
    string,
    () => Promise<unknown>,
    object,
    ReturnType<typeof vi.fn>,
    unknown[],
    unknown,
][] = [
    [
        'documents:pickFolder primary',
        () => invoke('documents:pickFolder', 'primary'),
        {
            title: 'Choose the primary resume folder',
            properties: ['openDirectory', 'createDirectory'],
        },
        picked.ProposeResumeFolder,
        [PATH, 'primary'],
        { status: 'cancelled' },
    ],
    [
        'documents:pickFolder other',
        () => invoke('documents:pickFolder', 'other'),
        { title: 'Add a resume folder', properties: ['openDirectory', 'createDirectory'] },
        picked.ProposeResumeFolder,
        [PATH, 'other'],
        { status: 'cancelled' },
    ],
    [
        'applicationDocument:linkFile resume',
        () => invoke('applicationDocument:linkFile', 'tracker', 'resume'),
        { title: 'Attach a resume', properties: ['openFile'], filters: DOCUMENT_FILTERS },
        picked.LinkApplicationFile,
        ['tracker', 'resume', PATH],
        null,
    ],
    [
        'applicationDocument:linkFile cover-letter',
        () => invoke('applicationDocument:linkFile', 'tracker', 'cover-letter'),
        { title: 'Attach a cover letter', properties: ['openFile'], filters: DOCUMENT_FILTERS },
        picked.LinkApplicationFile,
        ['tracker', 'cover-letter', PATH],
        null,
    ],
    [
        'documents:openPackage',
        () => invoke('documents:openPackage'),
        {
            title: 'Import a template',
            properties: ['openFile'],
            filters: [{ name: 'Templates', extensions: ['zip'] }],
        },
        picked.OpenDocumentPackage,
        [PATH],
        null,
    ],
    [
        'documents:addFont',
        () => invoke('documents:addFont'),
        {
            title: 'Add a font',
            properties: ['openFile'],
            filters: [{ name: 'Fonts', extensions: [...FONT_FILE_EXTENSIONS] }],
        },
        picked.AddFontFile,
        [PATH],
        null,
    ],
    [
        'documents:pickSignature',
        () => invoke('documents:pickSignature', 'jobs/Acme'),
        {
            title: 'Choose your signature',
            properties: ['openFile'],
            filters: [{ name: 'Images', extensions: [...SIGNATURE_EXTENSIONS] }],
        },
        picked.AddSignatureFile,
        ['jobs/Acme', PATH],
        null,
    ],
    [
        'import:openFile',
        () => invoke('import:openFile'),
        {
            title: 'Import applications',
            properties: ['openFile'],
            filters: [{ name: 'Spreadsheets', extensions: [...IMPORT_EXTENSIONS] }],
        },
        picked.OpenImportFile,
        [PATH],
        null,
    ],
    [
        'backup:openFile',
        () => invoke('backup:openFile'),
        {
            title: 'Choose a backup',
            properties: ['openFile'],
            filters: [{ name: 'Backups', extensions: ['zip', 'db'] }],
        },
        picked.OpenBackup,
        [PATH],
        null,
    ],
]

describe.each(openPicks)('%s', (_name, run, options, module, args, cancelled) => {
    it('opens the dialog on the window with its options', async () => {
        electron.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })
        await run()
        expect(electron.showOpenDialog).toHaveBeenCalledExactlyOnceWith(window, options)
    })

    it('opens a free-floating dialog when there is no window', async () => {
        window = null
        electron.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })
        await run()
        expect(electron.showOpenDialog).toHaveBeenCalledExactlyOnceWith(options)
    })

    it('stops at a cancel without reaching the module', async () => {
        electron.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [PATH] })
        await expect(run()).resolves.toEqual(cancelled)
        expect(module).not.toHaveBeenCalled()
    })

    it('stops when the dialog yields no path', async () => {
        electron.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [] })
        await expect(run()).resolves.toEqual(cancelled)
        expect(module).not.toHaveBeenCalled()
    })

    it('hands the picked path to the module and returns what it returns', async () => {
        electron.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [PATH, '/other'] })
        await expect(run()).resolves.toEqual(RESULT)
        expect(module).toHaveBeenCalledExactlyOnceWith(...args)
    })
})

// [name, invoke it, the module given the PickSavePath, the save dialog's options before defaultPath]
const savePicks: [string, () => Promise<unknown>, ReturnType<typeof vi.fn>, object][] = [
    [
        'documents:savePdfAs',
        () => invoke('documents:savePdfAs', 'resume.md', null),
        picked.SavePdfAs,
        { title: 'Save PDF', filters: [{ name: 'PDF', extensions: ['pdf'] }] },
    ],
    [
        'documents:export',
        () => invoke('documents:export', 'resume.md', true),
        picked.ExportDocumentAs,
        { title: 'Export document', filters: [{ name: 'Templates', extensions: ['zip'] }] },
    ],
    [
        'calendar:openIcs',
        () => invoke('calendar:openIcs', 'status'),
        picked.OpenCalendarFile,
        {
            title: 'Save calendar event',
            filters: [{ name: 'Calendar event', extensions: ['ics'] }],
        },
    ],
    [
        'calendar:saveIcs',
        () => invoke('calendar:saveIcs', ['status']),
        picked.SaveCalendarFile,
        { title: 'Export events', filters: [{ name: 'Calendar file', extensions: ['ics'] }] },
    ],
    [
        'report:saveWorkSearch',
        () => invoke('report:saveWorkSearch', 'search', { from: new Date(0), to: new Date(0) }),
        picked.SaveWorkSearchReport,
        { title: 'Save work search report', filters: [{ name: 'PDF', extensions: ['pdf'] }] },
    ],
    [
        'bugReport:save',
        () => invoke('bugReport:save'),
        picked.SaveBugReport,
        { title: 'Save bug report', filters: [{ name: 'Zip archive', extensions: ['zip'] }] },
    ],
    [
        'export:save',
        () => invoke('export:save', EXPORT),
        picked.SaveDataExport,
        { title: 'Export data', filters: [{ name: 'Excel workbook', extensions: ['xlsx'] }] },
    ],
    [
        'backup:save',
        () => invoke('backup:save'),
        picked.SaveBackup,
        { title: 'Save backup', filters: [{ name: 'Zip archive', extensions: ['zip'] }] },
    ],
]

it('export:save opens a folder dialog where the module asks, for csvs', async () => {
    electron.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [PATH] })
    await invoke('export:save', EXPORT)
    const pickFolder = picked.SaveDataExport.mock.calls[0]![1] as (p: string) => Promise<unknown>
    expect(await pickFolder('/downloads')).toBe(PATH)
    expect(electron.showOpenDialog).toHaveBeenCalledExactlyOnceWith(window, {
        title: 'Choose a folder for the export',
        defaultPath: '/downloads',
        properties: ['openDirectory', 'createDirectory'],
    })
})

describe.each(savePicks)('%s save dialog', (_name, run, module, options) => {
    /** The PickSavePath the handler gave its module, the module's last argument. */
    async function pickSavePath() {
        await run()
        return module.mock.calls[0]?.at(-1) as (defaultPath: string) => Promise<string | null>
    }

    it('opens on the window, starting where the module asks', async () => {
        electron.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' })
        await (
            await pickSavePath()
        )('/downloads/file')
        expect(electron.showSaveDialog).toHaveBeenCalledExactlyOnceWith(window, {
            ...options,
            defaultPath: '/downloads/file',
        })
    })

    it('opens free-floating when there is no window', async () => {
        window = null
        electron.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' })
        await (
            await pickSavePath()
        )('/downloads/file')
        expect(electron.showSaveDialog).toHaveBeenCalledExactlyOnceWith({
            ...options,
            defaultPath: '/downloads/file',
        })
    })

    it('opens nothing until the module asks', async () => {
        await run()
        expect(electron.showSaveDialog).not.toHaveBeenCalled()
    })

    it.each([
        ['a cancel', { canceled: true, filePath: '/chosen' }],
        ['no path', { canceled: false, filePath: '' }],
    ])('gives the module null for %s', async (_case, reply) => {
        electron.showSaveDialog.mockResolvedValue(reply)
        await expect((await pickSavePath())('/downloads/file')).resolves.toBeNull()
    })

    it('gives the module the chosen path', async () => {
        electron.showSaveDialog.mockResolvedValue({ canceled: false, filePath: '/chosen' })
        await expect((await pickSavePath())('/downloads/file')).resolves.toBe('/chosen')
    })
})
