// Clicks the extension's toolbar button in a real Chrome and Edge and reads the popup, against this
// checkout's dev app: `npm run extension:check` (`-- chrome` or `-- edge` for one). Run
// `npm run extension:chrome` first. See docs/extension.md.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import type { Readable, Writable } from 'node:stream'
import {
    BROWSER_NAMES,
    CHROMIUM_EXTENSION_ID,
    NATIVE_HOST_NAME,
} from '../src/shared/browserExtension'
import { REPO } from './native-host-command'
import { CHROMIUM_HOST_FOLDER, isRegistered, manifestPath } from './register-native-host'

type Name = 'chrome' | 'edge'

const env = (name: string) => process.env[name] ?? ''

/** Where each browser installs, by platform. Linux's and Edge's on macOS haven't been run. */
const PROGRAMS: Record<Name, Partial<Record<NodeJS.Platform, string[]>>> = {
    chrome: {
        win32: ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].map((folder) =>
            path.join(env(folder), 'Google/Chrome/Application/chrome.exe'),
        ),
        darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
        linux: ['/usr/bin/google-chrome'],
    },
    edge: {
        win32: ['ProgramFiles(x86)', 'ProgramFiles'].map((folder) =>
            path.join(env(folder), 'Microsoft/Edge/Application/msedge.exe'),
        ),
        darwin: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
        linux: ['/usr/bin/microsoft-edge'],
    },
}

/** The store each browser keeps extensions out of. */
const STORE: Record<Name, string> = {
    chrome: 'https://chromewebstore.google.com/',
    edge: 'https://microsoftedge.microsoft.com/addons/',
}

/** Marks what a run saves, so it can be found and deleted afterwards. */
const COMPANY = 'two weeks extension check'
const TYPED = 'TYPED-INTO-THE-PAGE'
const BODY = 'Listing text the page shows.'
const CHECKING = 'Checking two weeks…'
const SAVING = 'Saving…'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const fields = `<form><input value="${TYPED}"><textarea>${TYPED}</textarea>
<select><option selected>${TYPED}</option></select><div contenteditable="true">${TYPED}</div></form>`

function listing(title: string, structured: boolean) {
    const data = {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title,
        description: `<p>${BODY}</p>`,
        hiringOrganization: { '@type': 'Organization', name: COMPANY },
    }
    const head = structured
        ? `<script type="application/ld+json">${JSON.stringify(data)}</script>`
        : `<meta property="og:site_name" content="${COMPANY}">`
    return `<!doctype html><html><head><title>${title}</title>${head}</head>
<body><main><h1>${title}</h1><p>${BODY}</p>${fields}</main></body></html>`
}

const PAGES: Record<string, string> = {
    one: listing('Extension Check One', true),
    two: listing('Extension Check Two', true),
    three: listing('Extension Check Three', true),
    plain: listing('Extension Check Plain', false),
}

/** Stands in for job sites at `/jobs/<page>/<run>`: a run's urls are new, so nothing reads as saved. */
function serveListings(): Promise<http.Server> {
    const server = http.createServer((request, response) => {
        const [, , name] = new URL(request.url ?? '/', 'http://localhost').pathname.split('/')
        const body = PAGES[name ?? '']
        response.writeHead(body ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' })
        response.end(body ?? 'not found')
    })
    return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

type Target = { targetId: string; type: string; url: string; title: string }
type Popup = { tabId: string; targetId: string; sessionId: string }
type PopupState = {
    page: string | null
    status: string
    error: boolean
    actions: boolean
    open: boolean
    save: string
    disabled: boolean
    firstButton: string | null
}

/** A browser on a profile of its own, spoken to over the DevTools pipe, which is what may load an extension. */
function startBrowser(program: string, profile: string) {
    const child = spawn(
        program,
        [
            '--remote-debugging-pipe',
            '--enable-unsafe-extension-debugging',
            `--user-data-dir=${profile}`,
            '--no-first-run',
            '--no-default-browser-check',
            // Edge's offer to sync opens over the window a few seconds in.
            '--disable-sync',
            '--disable-features=msImplicitSignin',
            'about:blank',
        ],
        { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
    )
    const toBrowser = child.stdio[3] as Writable
    const fromBrowser = child.stdio[4] as Readable
    const waiting = new Map<
        number,
        { method: string; resolve: (result: unknown) => void; reject: (err: Error) => void }
    >()
    let nextId = 1
    let buffered = Buffer.alloc(0)
    fromBrowser.on('data', (chunk: Buffer) => {
        buffered = Buffer.concat([buffered, chunk])
        for (let end = buffered.indexOf(0); end !== -1; end = buffered.indexOf(0)) {
            const message = JSON.parse(buffered.subarray(0, end).toString('utf8')) as {
                id?: number
                result?: unknown
                error?: { message: string }
            }
            buffered = buffered.subarray(end + 1)
            const asked = waiting.get(message.id ?? 0)
            if (!asked) continue
            waiting.delete(message.id ?? 0)
            if (message.error) asked.reject(new Error(`${asked.method}: ${message.error.message}`))
            else asked.resolve(message.result)
        }
    })
    const exited = new Promise<void>((resolve) =>
        child.once('exit', () => {
            // Or what was asked of a browser that crashed or was closed would wait for good.
            for (const asked of waiting.values()) asked.reject(new Error('The browser closed.'))
            waiting.clear()
            resolve()
        }),
    )
    // Ctrl+C would otherwise leave the browser open on its profile.
    const stop = () => child.kill()
    process.once('SIGINT', stop)
    void exited.then(() => process.off('SIGINT', stop))

    /** Asks the browser to close, and stops one that doesn't. */
    async function close() {
        send('Browser.close').catch(() => undefined)
        const stuck = setTimeout(stop, 10_000)
        await exited
        clearTimeout(stuck)
    }

    function send<T>(method: string, params: object = {}, sessionId?: string): Promise<T> {
        const id = nextId++
        toBrowser.write(`${JSON.stringify({ id, method, params, sessionId })}\0`)
        return new Promise<T>((resolve, reject) =>
            waiting.set(id, { method, resolve: resolve as (result: unknown) => void, reject }),
        )
    }

    return { send, close }
}

type Send = ReturnType<typeof startBrowser>['send']

/** Polls, since the pipe only answers: nothing says when a tab or the popup is ready. */
async function until<T>(what: string, read: () => Promise<T | null | undefined | false>) {
    for (const deadline = Date.now() + 150_000; Date.now() < deadline; await sleep(100)) {
        const found = await read()
        if (found) return found
    }
    throw new Error(`Timed out waiting for ${what}`)
}

function driver(send: Send, extensionId: string) {
    const targets = async () =>
        (await send<{ targetInfos: Target[] }>('Target.getTargets')).targetInfos

    /** A new tab, in front as the popup's own tab query needs, once its page has loaded. */
    async function openTab(url: string) {
        // triggerAction takes a tab target, not the page inside it.
        const { targetId } = await send<{ targetId: string }>('Target.createTarget', {
            url,
            forTab: true,
        })
        await until(`${url} to load`, async () => {
            // By prefix: a store's front page sends the tab on to another.
            const page = (await targets()).find((t) => t.type === 'page' && t.url.startsWith(url))
            if (!page) return false
            const { sessionId } = await send<{ sessionId: string }>('Target.attachToTarget', {
                targetId: page.targetId,
                flatten: true,
            })
            const { result } = await send<{ result: { value: string } }>(
                'Runtime.evaluate',
                { expression: 'document.readyState + " " + location.href', returnByValue: true },
                sessionId,
            )
            await send('Target.detachFromTarget', { sessionId })
            // The tab starts on a blank page that is complete too.
            return result.value.startsWith(`complete ${url}`)
        })
        return targetId
    }

    /** What a click on the toolbar button does. */
    async function openPopup(tabId: string): Promise<Popup> {
        await send('Extensions.triggerAction', { id: extensionId, targetId: tabId })
        const popup = await until('the popup', async () =>
            (await targets()).find((t) =>
                t.url.startsWith(`chrome-extension://${extensionId}/popup`),
            ),
        )
        const { sessionId } = await send<{ sessionId: string }>('Target.attachToTarget', {
            targetId: popup.targetId,
            flatten: true,
        })
        return { tabId, targetId: popup.targetId, sessionId }
    }

    type Evaluated<T> = { result: { value: T }; exceptionDetails?: { text: string } }
    const evaluate = <T>(popup: Popup, expression: string) =>
        send<Evaluated<T>>('Runtime.evaluate', { expression, returnByValue: true }, popup.sessionId)

    const STATUS = `document.getElementById('status')?.textContent ?? null`

    /** Opens a popup that has gone again: one closes when its window loses focus, as to a bubble of the browser's. */
    async function inPopup<T>(popup: Popup, expression: string) {
        const reply = await evaluate<T>(popup, expression).catch(async (err: unknown) => {
            if (!String(err).includes('Session with given id not found')) throw err
            Object.assign(popup, await openPopup(popup.tabId))
            await until('the reopened popup', async () => {
                const { result } = await evaluate<string | null>(popup, STATUS)
                return result.value !== null && result.value !== CHECKING
            })
            return evaluate<T>(popup, expression)
        })
        if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.text)
        return reply.result.value
    }

    const READ = `(() => {
        const el = (id) => document.getElementById(id)
        if (!el('save-applied')) return null
        return {
            page: el('page').hidden ? null : el('page').textContent,
            status: el('status').textContent,
            error: el('status').classList.contains('error'),
            actions: !el('actions').hidden,
            open: !el('open').hidden,
            save: el('save').textContent,
            disabled: el('save').disabled && el('save-applied').disabled,
            firstButton: [...document.querySelectorAll('button')].find((b) => b.offsetParent)?.textContent ?? null,
        }
    })()`

    const read = (popup: Popup) =>
        until('the popup to load', () => inPopup<PopupState | null>(popup, READ))

    /** The popup once it has its answer. */
    const settled = (popup: Popup) =>
        until('the popup to answer', async () => {
            const state = await read(popup)
            return state.status !== CHECKING && state.status !== SAVING && state
        })

    /** Clicks a button and answers what the popup shows at once: the click's handler has run by then. */
    async function click(popup: Popup, id: 'save' | 'save-applied') {
        await inPopup(popup, `document.getElementById('${id}').click()`)
        return read(popup)
    }

    async function closePopup(popup: Popup) {
        // One that closed itself is already gone.
        await send('Target.closeTarget', { targetId: popup.targetId }).catch(() => undefined)
        await until('the popup to close', async () =>
            (await targets()).every((t) => t.targetId !== popup.targetId),
        )
    }

    return { openTab, openPopup, settled, click, closePopup }
}

let failures = 0

function check(browser: Name | 'saved', what: string, passed: boolean, got: unknown) {
    if (!passed) failures++
    console.log(`${passed ? 'pass' : 'FAIL'}  ${browser}  ${what}`)
    if (!passed) console.log(`      got ${JSON.stringify(got)}`)
}

/** Outside Windows a browser looks for its user's hosts inside the profile folder, so a new one has none. */
function giveHost(browser: Name, profile: string) {
    if (process.platform === 'win32') return
    const hosts = path.join(profile, 'NativeMessagingHosts')
    mkdirSync(hosts)
    copyFileSync(
        manifestPath(browser, CHROMIUM_HOST_FOLDER),
        path.join(hosts, `${NATIVE_HOST_NAME}.json`),
    )
}

async function checkBrowser(browser: Name, program: string, origin: string) {
    const profile = mkdtempSync(path.join(os.tmpdir(), `two-weeks-extension-${browser}-`))
    giveHost(browser, profile)
    const { send, close } = startBrowser(program, profile)
    const run = `${browser}-${Date.now().toString(36)}`
    const job = (page: string) => `${origin}/jobs/${page}/${run}`
    const saved = (title: string) => `Saved ${title} — ${COMPANY} to `
    try {
        const { id } = await send<{ id: string }>('Extensions.loadUnpacked', {
            path: path.join(REPO, 'extension/web'),
        })
        check(browser, 'EXT-15 the unpacked id', id === CHROMIUM_EXTENSION_ID, id)
        const { openTab, openPopup, settled, click, closePopup } = driver(send, id)

        let popup = await openPopup(await openTab('about:blank'))
        let state = await settled(popup)
        check(
            browser,
            'EXT-6 a tab that is no web page',
            state.status === "This tab isn't a web page." && !state.actions && !state.open,
            state,
        )
        await closePopup(popup)

        const one = await openTab(job('one'))
        popup = await openPopup(one)
        state = await settled(popup)
        // Running, since the CLI started the app to delete an earlier run's applications.
        check(
            browser,
            'EXT-1 a page not saved',
            state.page === 'Extension Check One' &&
                state.actions &&
                !state.open &&
                state.save === 'Save' &&
                state.status === 'Save this listing to your current job search.',
            state,
        )

        state = await click(popup, 'save')
        check(browser, 'EXT-3 "Saving…"', state.status === SAVING && state.disabled, state)
        state = await settled(popup)
        check(
            browser,
            'EXT-2 "Save"',
            state.status.startsWith(saved('Extension Check One')) && !state.error,
            state,
        )
        check(browser, 'EXT-5 "Open two weeks" alone', state.open && !state.actions, state)
        await closePopup(popup)

        popup = await openPopup(one)
        state = await settled(popup)
        check(
            browser,
            'EXT-4 a saved page',
            state.status === `Already saved as Extension Check One — ${COMPANY}.` &&
                state.save === 'Save again' &&
                state.firstButton === 'Open two weeks',
            state,
        )
        await closePopup(popup)

        popup = await openPopup(await openTab(`${job('one')}/?utm_source=check`))
        state = await settled(popup)
        check(
            browser,
            'EXT-4 with a trailing slash and utm_',
            state.status.startsWith('Already saved as '),
            state,
        )
        await click(popup, 'save')
        state = await settled(popup)
        check(
            browser,
            'EXT-2 "Save again"',
            state.status.endsWith('It was already saved, so you now have it twice.'),
            state,
        )
        await closePopup(popup)

        popup = await openPopup(await openTab(job('two')))
        await settled(popup)
        await click(popup, 'save-applied')
        state = await settled(popup)
        check(
            browser,
            'EXT-2 "Save as applied"',
            state.status.startsWith(saved('Extension Check Two')) &&
                state.status.endsWith(', as applied.'),
            state,
        )
        await closePopup(popup)

        const three = await openTab(job('three'))
        popup = await openPopup(three)
        await settled(popup)
        await click(popup, 'save')
        await closePopup(popup)
        popup = await openPopup(three)
        state = await settled(popup)
        // Which one depends on whether the save was still running when the popup reopened.
        check(
            browser,
            'EXT-3, EXT-11 a save outlives its popup',
            state.status.startsWith(saved('Extension Check Three')) ||
                state.status.startsWith('Already saved as Extension Check Three'),
            state,
        )
        await closePopup(popup)

        popup = await openPopup(await openTab(job('plain')))
        await settled(popup)
        await click(popup, 'save')
        state = await settled(popup)
        check(browser, 'EXT-2 a page with no structured data', state.open && !state.error, state)
        await closePopup(popup)

        popup = await openPopup(await openTab(STORE[browser]))
        await settled(popup)
        await click(popup, 'save')
        state = await settled(popup)
        const name = BROWSER_NAMES[browser]
        check(
            browser,
            'EXT-6 a page the browser protects',
            state.status === `${name} doesn't let extensions read this page.` && state.error,
            state,
        )
    } finally {
        await close()
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    }
}

/** This checkout's CLI, as `--json` answers it. */
function cli<T>(...args: string[]): T {
    const tsx = path.join(REPO, 'node_modules/tsx/dist/cli.mjs')
    const entry = path.join(REPO, 'src/cli/index.ts')
    const out = execFileSync(process.execPath, [tsx, entry, ...args, '--json'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
    })
    return (JSON.parse(out) as { data: T }).data
}

type Listed = { id: string; title: string; company: string | null; statusKind: string }
type Shown = { jobListing: { description: string | null } }

const savedApplications = () =>
    cli<Listed[]>('apps', 'list', '--all').filter((app) => app.company === COMPANY)

/** Also what a run that stopped half-way left. */
function deleteSaved() {
    for (const app of savedApplications()) cli('apps', 'delete', app.id, '--yes')
}

/** What the saves left in the app, which the popup can't show. */
function checkSaved(browsers: Name[]) {
    const apps = savedApplications()
    const titled = (title: string) => apps.filter((app) => app.title === title)
    const descriptions = apps.map(
        (app) => cli<Shown>('apps', 'show', app.id).jobListing.description,
    )
    console.log('')
    check(
        'saved',
        'EXT-2 five applications for each browser',
        apps.length === 5 * browsers.length &&
            titled('Extension Check One').length === 2 * browsers.length,
        apps.map((app) => `${app.title}: ${app.statusKind}`),
    )
    check(
        'saved',
        'EXT-2 an Applied step only from "Save as applied"',
        apps.every(
            (app) => (app.statusKind === 'applied') === (app.title === 'Extension Check Two'),
        ),
        apps.map((app) => `${app.title}: ${app.statusKind}`),
    )
    check(
        'saved',
        'EXT-2 the page is read as the browser has it',
        descriptions.every((text) => text?.includes(BODY)),
        descriptions,
    )
    check(
        'saved',
        'EXT-8 nothing typed into the page is saved',
        descriptions.every((text) => !text?.includes(TYPED)),
        descriptions,
    )
}

async function main() {
    const asked = process.argv.slice(2).filter((arg): arg is Name => arg in PROGRAMS)
    const found = (asked.length ? asked : (Object.keys(PROGRAMS) as Name[])).flatMap((browser) => {
        const program = PROGRAMS[browser][process.platform]?.find((file) => existsSync(file))
        if (!program) console.log(`skip  ${browser}  not installed`)
        return program ? [{ browser, program }] : []
    })
    if (!found.length) throw new Error('Neither Chrome nor Edge is installed.')
    // The installed app registers under the same name, and a save through it would land in real data.
    for (const { browser } of found)
        if (!isRegistered(browser, CHROMIUM_HOST_FOLDER))
            throw new Error(
                `${BROWSER_NAMES[browser]} doesn't start this checkout's host. Run \`npm run extension:chrome\` first.`,
            )

    deleteSaved()
    const server = await serveListings()
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    try {
        for (const { browser, program } of found) await checkBrowser(browser, program, origin)
        checkSaved(found.map(({ browser }) => browser))
    } finally {
        server.close()
        deleteSaved()
    }
    console.log(failures ? `\n${failures} failed` : '\nAll passed')
    process.exitCode = failures ? 1 : 0
}

main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
})
