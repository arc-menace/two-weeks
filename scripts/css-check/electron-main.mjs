// Run by scripts/css-check.ts as `electron electron-main.mjs <job.json> <result.json>`: a hidden
// window whose only work is compareCss() over each of the job's lists of stylesheets.
import { app, BrowserWindow } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { compareCss } from './page.mjs'

const [jobFile, resultFile] = process.argv.slice(2)

// A profile of its own, so this never touches the app's data or waits on a running dev app.
// Beside the job, in the folder css-check.ts removes.
app.setPath('userData', path.join(path.dirname(jobFile), 'profile'))
app.disableHardwareAcceleration()

async function compare() {
    const win = new BrowserWindow({ show: false })
    await win.loadURL('about:blank')
    const lists = readFileSync(jobFile, 'utf8')
    const result = await win.webContents.executeJavaScript(`${lists}.map(${compareCss.toString()})`)
    writeFileSync(resultFile, JSON.stringify(result))
}

// No top-level await: Electron holds `ready` back until this module has finished loading
void app
    .whenReady()
    .then(compare)
    .then(
        () => app.exit(0),
        (err) => {
            process.stderr.write(`${err instanceof Error ? err.stack : String(err)}\n`)
            app.exit(1)
        },
    )
