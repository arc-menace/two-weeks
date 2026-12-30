// Registering the shipped CLI with browsers, against real files in a temp folder. The registry is a map, but for
// the last suite, which runs reg.exe on a key of its own; no browser's key or folder is touched.
import { execFileSync, spawnSync } from 'node:child_process'
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    changeBrowser,
    readBrowsers,
    refreshBrowsers,
    runBrowserHook,
    type BrowserDeps,
} from '../../../src/main/browsers/browserConnections'
import { hostManifest, manifestInHome, registryKey } from '../../../src/main/browsers/hostManifest'
import {
    BROWSERS,
    CHROMIUM_EXTENSION_ID,
    EDGE_STORE_EXTENSION_ID,
    FIREFOX_EXTENSION_ID,
    type Browser,
} from '../../../src/shared/browserExtension'

const NONE = { chrome: false, edge: false, firefox: false }

let root: string
let registry: Map<string, string>

beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-browsers-'))
    registry = new Map()
    writeFileSync(path.join(root, 'Update.exe'), '')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** What reg.exe prints for the arguments this feature gives it, or null when it fails. As in the real one, a
 *  query with /ve ignores a search. */
function fakeReg([verb, key, ...rest]: string[]): string | null {
    if (verb === 'delete') return registry.delete(key!) ? '' : null
    if (verb === 'add') {
        registry.set(key!, rest[rest.indexOf('/d') + 1]!)
        return ''
    }
    const value = registry.get(key!)
    if (value === undefined) return null
    const searched = rest.includes('/f') && !rest.includes('/ve')
    if (searched && value !== rest[rest.indexOf('/f') + 1]) return null
    return `\r\n${key}\r\n    (Default)    REG_SZ    ${value}\r\n\r\n`
}

function shippedCli(...folder: string[]) {
    const cliExe = path.join(root, ...folder, 'resources', 'cli', 'two-weeks.exe')
    mkdirSync(path.dirname(cliExe), { recursive: true })
    writeFileSync(cliExe, '')
    return cliExe
}

const deps = (platform: NodeJS.Platform, cliExe: string): BrowserDeps => ({
    platform,
    packaged: true,
    cliExe,
    home: path.join(root, 'home'),
    inApplications: () => true,
    reg: (args) => Promise.resolve(fakeReg(args)),
})
const windows = (version = '1.0.0') => deps('win32', shippedCli(`app-${version}`))

/** The manifest a browser finds, as Windows' registry or its own folder leads it there. */
function found(browser: Browser, { platform, home }: BrowserDeps) {
    const file =
        platform === 'win32'
            ? registry.get(registryKey(browser))
            : manifestInHome(browser, home, platform)
    if (!file || !existsSync(file)) return null
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
}

describe('the manifest', () => {
    it("lists each browser's extension under the name it reads", () => {
        const ids = [CHROMIUM_EXTENSION_ID, EDGE_STORE_EXTENSION_ID]
        const origins = { allowed_origins: ids.map((id) => `chrome-extension://${id}/`) }
        expect(JSON.parse(hostManifest('chrome', '/cli'))).toMatchObject(origins)
        expect(JSON.parse(hostManifest('edge', '/cli'))).toMatchObject(origins)
        expect(JSON.parse(hostManifest('firefox', '/cli'))).toMatchObject({
            allowed_extensions: [FIREFOX_EXTENSION_ID],
        })
    })
})

describe.each<NodeJS.Platform>(['win32', 'darwin', 'linux'])('connecting on %s', (platform) => {
    const install = () => (platform === 'win32' ? windows() : deps(platform, shippedCli('app')))

    it.each(BROWSERS)('sends only %s to the shipped CLI, and undoes it', async (browser) => {
        const own = install()
        expect(await readBrowsers(own)).toMatchObject({ kind: 'browsers', connected: NONE })

        const on = await changeBrowser({ browser, on: true }, own)
        expect(on).toMatchObject({ connected: { ...NONE, [browser]: true } })
        expect(found(browser, own)).toMatchObject({ path: own.cliExe })
        for (const other of BROWSERS.filter((b) => b !== browser))
            expect(found(other, own)).toBeNull()

        const off = await changeBrowser({ browser, on: false }, own)
        expect(off).toMatchObject({ connected: NONE })
        expect(found(browser, own)).toBeNull()
        expect(registry.size).toBe(0)
    })
})

describe("another program's registration", () => {
    it('on Windows is replaced by connecting and left alone by the rest', async () => {
        const own = windows()
        await changeBrowser({ browser: 'chrome', on: true }, own)
        registry.set(registryKey('chrome'), 'C:\\checkout\\host.json')
        expect(await readBrowsers(own)).toMatchObject({ connected: NONE })
        await changeBrowser({ browser: 'chrome', on: false }, own)
        refreshBrowsers(own)
        runBrowserHook('--squirrel-uninstall', { ...own, reg: fakeReg })
        expect(registry.get(registryKey('chrome'))).toBe('C:\\checkout\\host.json')

        await changeBrowser({ browser: 'chrome', on: true }, own)
        expect(found('chrome', own)).toMatchObject({ path: own.cliExe })
    })

    it.each([
        ['a source checkout', 'two-weeks-host.sh', false],
        ['a second copy of the app', 'two-weeks.exe', true],
    ])('on Linux, %s keeps its own', async (_, name, exists) => {
        const own = deps('linux', shippedCli('app'))
        const program = path.join(root, name)
        if (exists) writeFileSync(program, '')
        const file = manifestInHome('chrome', own.home, 'linux')
        mkdirSync(path.dirname(file), { recursive: true })
        writeFileSync(file, hostManifest('chrome', program))

        refreshBrowsers(own)
        expect(await changeBrowser({ browser: 'chrome', on: false }, own)).toMatchObject({
            connected: NONE,
        })
        expect(found('chrome', own)).toMatchObject({ path: program })
    })
})

describe('after an update', () => {
    it.each([
        [
            'the installer hook',
            (own: BrowserDeps) => runBrowserHook('--squirrel-updated', { ...own, reg: fakeReg }),
        ],
        ['a start', refreshBrowsers],
    ])('%s sends connected browsers to the new version', async (_, refresh) => {
        await changeBrowser({ browser: 'edge', on: true }, windows('1.0.0'))
        const updated = windows('1.1.0')
        refresh(updated)
        expect(found('edge', updated)).toMatchObject({ path: updated.cliExe })
        expect(await readBrowsers(updated)).toMatchObject({ connected: { ...NONE, edge: true } })
    })

    it('a start finds an app that was moved', async () => {
        const before = deps('darwin', shippedCli('old'))
        await changeBrowser({ browser: 'firefox', on: true }, before)
        rmSync(path.join(root, 'old'), { recursive: true })
        const moved = deps('darwin', shippedCli('new'))
        refreshBrowsers(moved)
        expect(found('firefox', moved)).toMatchObject({ path: moved.cliExe })
    })

    it('a start adds an extension id the old version did not know', () => {
        const own = deps('linux', shippedCli('app'))
        const file = manifestInHome('chrome', own.home, 'linux')
        mkdirSync(path.dirname(file), { recursive: true })
        writeFileSync(file, JSON.stringify({ path: own.cliExe, allowed_origins: [] }))
        refreshBrowsers(own)
        expect(readFileSync(file, 'utf8')).toBe(hostManifest('chrome', own.cliExe))
    })
})

it('a start on Windows repairs a manifest that was cut short', async () => {
    const own = windows()
    await changeBrowser({ browser: 'chrome', on: true }, own)
    writeFileSync(registry.get(registryKey('chrome'))!, '{ "name":')
    refreshBrowsers(own)
    expect(found('chrome', own)).toMatchObject({ path: own.cliExe })
})

describe('the Windows installer', () => {
    it('connects nothing on an install or update', () => {
        for (const event of ['--squirrel-install', '--squirrel-updated'])
            runBrowserHook(event, { ...windows(), reg: fakeReg })
        expect(registry.size).toBe(0)
        expect(readdirSync(root)).not.toContain('browsers')
    })

    it('removes every connection on uninstall', async () => {
        const own = windows()
        for (const browser of BROWSERS) await changeBrowser({ browser, on: true }, own)
        runBrowserHook('--squirrel-uninstall', { ...own, reg: fakeReg })
        expect(registry.size).toBe(0)
        expect(readdirSync(root)).not.toContain('browsers')
    })
})

describe('what Settings is told', () => {
    it("that Edge uses Chrome's connection, on Windows and only without its own", async () => {
        const own = windows()
        const chrome = await changeBrowser({ browser: 'chrome', on: true }, own)
        expect(chrome).toMatchObject({ edgeUsesChrome: true })
        const both = await changeBrowser({ browser: 'edge', on: true }, own)
        expect(both).toMatchObject({ edgeUsesChrome: false })
        registry.set(registryKey('edge'), 'C:\\checkout\\host.json')
        expect(await readBrowsers(own)).toMatchObject({
            connected: { ...NONE, chrome: true },
            edgeUsesChrome: false,
        })
        const mac = deps('darwin', shippedCli('app'))
        expect(await changeBrowser({ browser: 'chrome', on: true }, mac)).toMatchObject({
            edgeUsesChrome: false,
        })
    })

    it('where no browser can be connected, and nothing is written there', async () => {
        const own = windows()
        const loose = shippedCli('loose', 'a', 'b')
        const change = { browser: 'chrome', on: true } as const
        expect(await changeBrowser(change, { ...own, packaged: false })).toEqual({
            kind: 'unsupported',
        })
        expect(await changeBrowser(change, { ...own, cliExe: loose })).toEqual({
            kind: 'unsupported',
        })
        const mac = { ...deps('darwin', shippedCli('dmg')), inApplications: () => false }
        expect(await changeBrowser(change, mac)).toEqual({ kind: 'moveToApplications' })
        expect(registry.size).toBe(0)
        expect(existsSync(mac.home)).toBe(false)
    })

    it('that a registry edit failed, with nothing left behind', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const own = { ...windows(), reg: () => Promise.resolve(null) }
        await expect(changeBrowser({ browser: 'chrome', on: true }, own)).rejects.toThrow(
            "Couldn't change the browser connection.",
        )
        expect(readdirSync(path.join(root, 'browsers'))).toEqual([])
    })
})

// Each test starts a dozen or more processes, which a busy machine is slow to do
describe.runIf(process.platform === 'win32')('the real reg.exe', { timeout: 30_000 }, () => {
    const registryRoot = `HKCU\\Software\\two-weeks-test-${process.pid}`
    const reg = (args: string[]) => {
        const options = { windowsHide: true, encoding: 'utf8' } as const
        const { status, stdout } = spawnSync('reg.exe', args, options)
        return status === 0 ? stdout : null
    }
    afterEach(() => void reg(['delete', registryRoot, '/f']))

    it("connects, reads back and disconnects under a folder the console can't print", async () => {
        const folder = path.join(root, 'Zażółć 日本')
        mkdirSync(folder)
        writeFileSync(path.join(folder, 'Update.exe'), '')
        const own: BrowserDeps = {
            ...deps('win32', path.join(folder, 'app-1', 'resources', 'cli', 'two-weeks.exe')),
            reg: (args) => Promise.resolve(reg(args)),
            registryRoot,
        }
        const on = await changeBrowser({ browser: 'chrome', on: true }, own)
        expect(on).toMatchObject({ connected: { ...NONE, chrome: true } })
        expect(
            execFileSync('reg.exe', ['query', registryKey('chrome', registryRoot), '/ve']),
        ).toBeTruthy()

        await changeBrowser({ browser: 'firefox', on: true }, own)
        const off = await changeBrowser({ browser: 'chrome', on: false }, own)
        expect(off).toMatchObject({ connected: { ...NONE, firefox: true } })
        runBrowserHook('--squirrel-uninstall', { ...own, reg })
        expect(reg(['query', registryKey('firefox', registryRoot)])).toBeNull()
    })

    it.each(['with spaces', 'Zażółć 日本'])(
        'leaves a key whose default value is another path, under "%s"',
        async (name) => {
            const folder = path.join(root, name)
            mkdirSync(folder)
            writeFileSync(path.join(folder, 'Update.exe'), '')
            const own: BrowserDeps = {
                ...deps('win32', path.join(folder, 'app-1', 'resources', 'cli', 'two-weeks.exe')),
                reg: (args) => Promise.resolve(reg(args)),
                registryRoot,
            }
            const key = registryKey('chrome', registryRoot)
            const connected = { ...NONE, chrome: true }
            await changeBrowser({ browser: 'chrome', on: true }, own)
            expect(await readBrowsers(own)).toMatchObject({ connected })

            const file = path.join(folder, 'browsers', 'chrome.json')
            for (const other of [`${file}.old`, 'C:\\checkout\\host.json']) {
                reg(['add', key, '/ve', '/t', 'REG_SZ', '/d', other, '/f'])
                expect(await readBrowsers(own)).toMatchObject({ connected: NONE })
            }
            // Neither is what a browser reads
            reg(['add', key, '/v', 'Named', '/t', 'REG_SZ', '/d', file, '/f'])
            reg(['add', `${key}\\sub`, '/ve', '/t', 'REG_SZ', '/d', file, '/f'])
            expect(await readBrowsers(own)).toMatchObject({ connected: NONE })

            await changeBrowser({ browser: 'chrome', on: false }, own)
            runBrowserHook('--squirrel-uninstall', { ...own, reg })
            expect(reg(['query', key, '/ve'])).toContain('C:\\checkout\\host.json')
        },
    )
})
