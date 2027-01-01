// The entry Electron runs under test, copied to .e2e/ by scripts/e2e-build.mts. It keeps the app off the
// network, away from the user's AI tools and out of their browser and folders, notes every error, then
// starts the real main bundle.
const { app, BrowserWindow, ipcMain, shell } = require('electron')
const childProcess = require('node:child_process')
const dns = require('node:dns/promises')
const fs = require('node:fs')
const { syncBuiltinESMExports } = require('node:module')
const path = require('node:path')
const { format } = require('node:util')

const profile = process.env.TWOWEEKS_USER_DATA

// For the guide's pictures (test/guideShots/). They start at a set moment, so the dates in them don't
// change with each run, and are drawn at 2x, which a screencast takes from the window. A proxy, since
// dates from elsewhere must still pass `instanceof Date`.
if (process.env.TWOWEEKS_E2E_PICTURES_AT) {
    app.commandLine.appendSwitch('force-device-scale-factor', '2')
    const ahead = Date.parse(process.env.TWOWEEKS_E2E_PICTURES_AT) - Date.now()
    const now = () => RealDate.now() + ahead
    const RealDate = Date
    globalThis.Date = new Proxy(RealDate, {
        construct: (target, args) => (args.length ? new target(...args) : new target(now())),
        get: (target, key) => (key === 'now' ? now : Reflect.get(target, key)),
    })

    // The first page still has the real date, so it takes the seed's company profiles for stale, and a
    // lookup would replace them with nothing found
    const handlers = new Map()
    const handle = ipcMain.handle.bind(ipcMain)
    ipcMain.handle = (channel, handler) => {
        handlers.set(channel, handler)
        const unchanged = (...args) => handlers.get('company:get')(...args)
        handle(channel, /^company:resolve(Logo|Profile)$/.test(channel) ? unchanged : handler)
    }
}

// Migrations, prompts, templates and vendor/ are read from the repo root, as in dev
app.setAppPath(path.join(__dirname, '..'))
app.setPath('downloads', path.join(profile, 'Downloads'))

// Written from here, not over Playwright's connection, which opens after startup and closes before the
// quit has finished. TestApp.finish() reads it.
const noteError = (from, text) =>
    fs.appendFileSync(
        path.join(profile, 'e2e-errors.jsonl'),
        `${JSON.stringify(`${from}: ${text}`)}\n`,
    )
const consoleError = console.error
console.error = (...args) => {
    noteError('main', format(...args))
    consoleError(...args)
}
app.on('web-contents-created', (_event, contents) => {
    contents.on('console-message', ({ level, message }) => {
        if (level === 'error') noteError('window', message)
    })
})

// Ollama's port (src/shared/localAi.ts) is the user's own model server, not a test's
const isLocal = (url) => {
    const { hostname, port } = new URL(url)
    return ['127.0.0.1', 'localhost'].includes(hostname) && port !== '11434'
}
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
    const url = typeof input === 'string' || input instanceof URL ? String(input) : input.url
    // What fetch throws for a machine that is offline
    if (!isLocal(url)) return Promise.reject(new TypeError('fetch failed'))
    return realFetch(input, init)
}
// The company profile's own lookups (src/main/company/dns.ts)
const notFound = () => Promise.reject(Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' }))
dns.resolveMx = notFound
dns.resolveTxt = notFound

// The user's AI CLIs would run signed in as them, so none is ever found: every lookup, on PATH, in an
// install folder or for a Windows .cmd shim, asks existsSync for a file of that name
const AI_CLI = /^(claude|codex|agy|copilot)(\.(exe|cmd|bat|ps1))?$/i
const realExists = fs.existsSync
fs.existsSync = (file) => !AI_CLI.test(path.basename(String(file))) && realExists(file)

// Should one be found another way, only the bundled tools may start: anything else fails the test
const TOOLS = path.join(__dirname, '..', 'vendor') + path.sep
// Stands in for the login shell asked for its PATH on macOS and Linux, whose startup files can run anything
const NO_SHELL = '/usr/bin/false'
if (process.platform !== 'win32') process.env.SHELL = NO_SHELL
const checkSpawn = (file) => {
    if (file === NO_SHELL || path.normalize(String(file)).startsWith(TOOLS)) return
    noteError('main', `blocked from starting ${file}`)
    throw new Error(`Blocked by the end-to-end tests: ${file}`)
}
// What spawn, execFile, exec and fork all go through
const realSpawn = childProcess.ChildProcess.prototype.spawn
childProcess.ChildProcess.prototype.spawn = function (options) {
    checkSpawn(options.file)
    return realSpawn.call(this, options)
}
for (const name of ['spawnSync', 'execFileSync', 'execSync']) {
    const real = childProcess[name]
    childProcess[name] = (file, ...rest) => {
        checkSpawn(file)
        return real(file, ...rest)
    }
}
// For a dependency that imports any of these as an ES module
syncBuiltinESMExports()

// Read by a test through TestApp.opened()
globalThis.e2eOpened = []
shell.openExternal = (url) => {
    globalThis.e2eOpened.push(url)
    return Promise.resolve()
}
shell.openPath = (file) => {
    globalThis.e2eOpened.push(file)
    return Promise.resolve('')
}
shell.showItemInFolder = (file) => void globalThis.e2eOpened.push(file)

// So a run doesn't get in the way of whoever is using the machine. Off screen as well as inactive, since
// Windows puts a new window on top either way; hidden or minimized, it would stop drawing.
// TWOWEEKS_E2E_SHOW=1 leaves the windows in view, to watch a test.
const { showInactive } = BrowserWindow.prototype
if (process.env.TWOWEEKS_E2E_SHOW === '1') BrowserWindow.prototype.show = showInactive
else {
    BrowserWindow.prototype.show = function () {
        this.setPosition(-10_000, -10_000)
        showInactive.call(this)
        this.setSkipTaskbar(true)
    }
    BrowserWindow.prototype.focus = () => {}
}

require('./build/main.cjs')
