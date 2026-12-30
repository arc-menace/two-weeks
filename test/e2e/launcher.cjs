// The entry Electron runs under test, copied to .e2e/ by scripts/e2e-build.mts. It keeps the app off the
// network and out of the user's browser and folders, notes every error, then starts the real main bundle.
const { app, BrowserWindow, shell } = require('electron')
const dns = require('node:dns/promises')
const { appendFileSync } = require('node:fs')
const path = require('node:path')
const { format } = require('node:util')

const profile = process.env.TWOWEEKS_USER_DATA

// Migrations, prompts, templates and vendor/ are read from the repo root, as in dev
app.setAppPath(path.join(__dirname, '..'))
app.setPath('downloads', path.join(profile, 'Downloads'))

// Written from here, not over Playwright's connection, which opens after startup and closes before the
// quit has finished. TestApp.finish() reads it.
const noteError = (from, text) =>
    appendFileSync(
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

const isLocal = (url) => ['127.0.0.1', 'localhost'].includes(new URL(url).hostname)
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

// So a run doesn't take the keyboard from whoever is using the machine
BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive

require('./build/main.cjs')
