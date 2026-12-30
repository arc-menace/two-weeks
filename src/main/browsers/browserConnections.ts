// Settings > "Browser extension": registers the shipped CLI with the user's browsers, keeps that current and undoes
// it. Electron-free; main/app/browserConnections.ts passes what it needs. See docs/extension.md.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
    BROWSERS,
    type Browser,
    type BrowserChange,
    type BrowserConnections,
} from '../../shared/browserExtension'
import { isSquirrelInstall, squirrelRoot } from '../commandLine/windowsCommand'
import { AppError } from '../handlers/shared'
import { foundDefault, hostManifest, manifestInHome, regArgs, registryKey } from './hostManifest'

export type BrowserDeps = {
    platform: NodeJS.Platform
    packaged: boolean
    /** The shipped CLI, in resources/cli/. */
    cliExe: string
    home: string
    /** macOS: whether the app is in an Applications folder. */
    inApplications: () => boolean
    /** Windows: runs reg.exe and answers what it printed; null when it fails, as a search that finds nothing does. */
    reg: (args: string[]) => Promise<string | null>
    /** Another place than HKCU\Software, for tests. */
    registryRoot?: string
}

type Install = Pick<BrowserDeps, 'platform' | 'cliExe' | 'home'>

/** On Windows beside Squirrel's `app-<version>` folders, so the path in the registry outlasts an update. */
const windowsFolder = (cliExe: string) => path.join(squirrelRoot(cliExe), 'browsers')

const manifestFile = (browser: Browser, { platform, cliExe, home }: Install) =>
    platform === 'win32'
        ? path.join(windowsFolder(cliExe), `${browser}.json`)
        : manifestInHome(browser, home, platform)

function programIn(file: string): string | null {
    try {
        const manifest = JSON.parse(readFileSync(file, 'utf8')) as { path?: unknown } | null
        return typeof manifest?.path === 'string' ? manifest.path : null
    } catch {
        return null
    }
}

async function isConnected(browser: Browser, deps: BrowserDeps): Promise<boolean> {
    const file = manifestFile(browser, deps)
    if (deps.platform !== 'win32') return programIn(file) === deps.cliExe
    if (!existsSync(file)) return false
    const key = registryKey(browser, deps.registryRoot)
    const found = await deps.reg(regArgs.find(key, file))
    return found !== null && foundDefault(found, (await deps.reg(regArgs.show(key))) ?? '')
}

/** Why browsers can't be connected, or null when they can. */
function unavailable(deps: Omit<BrowserDeps, 'reg'>): BrowserConnections | null {
    const { platform, packaged, cliExe } = deps
    if (!packaged) return { kind: 'unsupported' }
    if (platform === 'win32' && !isSquirrelInstall(cliExe)) return { kind: 'unsupported' }
    if (platform === 'darwin' && !deps.inApplications()) return { kind: 'moveToApplications' }
    return null
}

export async function readBrowsers(deps: BrowserDeps): Promise<BrowserConnections> {
    const instead = unavailable(deps)
    if (instead) return instead
    const [chrome, edge, firefox] = await Promise.all([
        isConnected('chrome', deps),
        isConnected('edge', deps),
        isConnected('firefox', deps),
    ])
    // Edge reads only the first key it finds, so its own one, whoever wrote it, hides Chrome's
    const edgeUsesChrome =
        deps.platform === 'win32' &&
        chrome &&
        (await deps.reg(regArgs.exists(registryKey('edge', deps.registryRoot)))) === null
    return {
        kind: 'browsers',
        connected: { chrome, edge, firefox },
        edgeUsesChrome,
        mayBeSandboxed: deps.platform === 'linux',
    }
}

function writeManifest(browser: Browser, install: Install) {
    const file = manifestFile(browser, install)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, hostManifest(browser, install.cliExe))
}

export async function changeBrowser(
    { browser, on }: BrowserChange,
    deps: BrowserDeps,
): Promise<BrowserConnections> {
    const instead = unavailable(deps)
    if (instead) return instead
    try {
        if (on) await connect(browser, deps)
        // One that names another program, such as a source checkout's, isn't this app's to remove
        else if (await isConnected(browser, deps)) await disconnect(browser, deps)
    } catch (err) {
        console.error('[browsers] connection not changed:', err)
        throw new AppError('errors.browserExtension.failed')
    }
    return readBrowsers(deps)
}

async function connect(browser: Browser, deps: BrowserDeps) {
    writeManifest(browser, deps)
    if (deps.platform !== 'win32') return
    const file = manifestFile(browser, deps)
    const written = await deps.reg(regArgs.set(registryKey(browser, deps.registryRoot), file))
    if (written !== null) return
    rmSync(file, { force: true })
    throw new Error('registry key not written')
}

async function disconnect(browser: Browser, deps: BrowserDeps) {
    if (deps.platform === 'win32') {
        const removed = await deps.reg(regArgs.remove(registryKey(browser, deps.registryRoot)))
        if (removed === null) throw new Error('registry key not removed')
    }
    rmSync(manifestFile(browser, deps), { force: true })
}

/** Whether this app wrote the manifest that starts `program` (null in a damaged one). On Windows the folder is this
 *  install's alone. Elsewhere the browser's is shared: a CLI that is gone is this app's from before it was moved,
 *  while one that is there is a second copy's, and a source checkout's has another name. */
const isOurs = (program: string | null, { platform, cliExe }: Install) =>
    platform === 'win32' ||
    program === cliExe ||
    (program !== null && path.basename(program) === path.basename(cliExe) && !existsSync(program))

/** Rewrites what an older version wrote, or this one from another folder: the CLI's path and the extensions allowed. */
function rewriteManifests(install: Install) {
    for (const browser of BROWSERS) {
        const file = manifestFile(browser, install)
        if (!existsSync(file) || !isOurs(programIn(file), install)) continue
        if (readFileSync(file, 'utf8') !== hostManifest(browser, install.cliExe))
            writeManifest(browser, install)
    }
}

/** At startup: macOS and Linux have no installer hook, and one on Windows can fail. */
export function refreshBrowsers(deps: Omit<BrowserDeps, 'reg'>) {
    if (!unavailable(deps)) rewriteManifests(deps)
}

/** The Windows installer's hooks. Synchronous, since they must finish before Electron quits. */
export function runBrowserHook(
    event: string,
    deps: Install & { reg: (args: string[]) => string | null; registryRoot?: string },
) {
    if (event === '--squirrel-updated') rewriteManifests(deps)
    if (event !== '--squirrel-uninstall') return
    for (const browser of BROWSERS) {
        const file = manifestFile(browser, deps)
        const key = registryKey(browser, deps.registryRoot)
        if (!existsSync(file)) continue
        const found = deps.reg(regArgs.find(key, file))
        if (found === null || !foundDefault(found, deps.reg(regArgs.show(key)) ?? '')) continue
        if (deps.reg(regArgs.remove(key)) === null)
            console.error('[browsers] connection not removed by the installer:', browser)
    }
    rmSync(windowsFolder(deps.cliExe), { recursive: true, force: true })
}
