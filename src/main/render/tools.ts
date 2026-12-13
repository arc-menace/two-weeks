// The bundled pandoc and typst: where they are and whether they run. Spawned
// directly, never through a shell, for the same reason as the Claude CLI.
import { execFile, type ExecFileException } from 'node:child_process'
import path from 'node:path'
import {
    RENDER_TOOLS,
    type RenderTool,
    type RenderToolStatus,
    type RenderToolsStatus,
} from '../../shared/render'
import { formatNumber, t } from '../../i18n'

const VERSION_TIMEOUT_MS = 15_000
const STDERR_TAIL = 500

let toolsFolder: string | null = null
let inFlight: Promise<RenderToolsStatus> | null = null

/** Called once by main.ts, which knows where vendor/ is packaged vs dev. */
export function initRenderTools(folder: string) {
    toolsFolder = folder
    inFlight = null
}

export function renderToolPath(tool: RenderTool): string {
    if (!toolsFolder) throw new Error('initRenderTools() has not been called')
    return path.join(toolsFolder, process.platform === 'win32' ? `${tool}.exe` : tool)
}

// Settings shows the status's text as it is (a string, not a Message), so main translates it
function describeFailure(command: string, err: ExecFileException, stderr: string) {
    if (err.code === 'ENOENT') return t('main.render.tools.notFound', { command })
    if (err.code === 'EACCES') return t('main.render.tools.notAllowed', { command })
    if (err.killed)
        return t('main.render.tools.timedOut', { seconds: formatNumber(VERSION_TIMEOUT_MS / 1000) })
    const detail = stderr.trim().slice(-STDERR_TAIL)
    if (typeof err.code === 'number')
        return detail
            ? t('main.render.tools.exitedDetail', { code: err.code, detail })
            : t('main.render.tools.exited', { code: err.code })
    if (err.signal)
        return detail
            ? t('main.render.tools.stoppedDetail', { signal: err.signal, detail })
            : t('main.render.tools.stopped', { signal: err.signal })
    // err.message already holds the stderr when the process ran, so it's only for spawn errors.
    return detail
        ? t('main.render.tools.failedDetail', { error: err.message, detail })
        : err.message
}

/** Runs `<command> --version`. The version is the first line's second word
 *  ("pandoc 3.12.1", "typst 0.15.1 (9dfd3a08)"). Never rejects. */
export function checkTool(command: string, prefixArgs: string[] = []): Promise<RenderToolStatus> {
    return new Promise((resolve) => {
        execFile(
            command,
            [...prefixArgs, '--version'],
            { timeout: VERSION_TIMEOUT_MS, windowsHide: true },
            (err, stdout, stderr) => {
                if (err) return resolve({ ok: false, error: describeFailure(command, err, stderr) })
                const firstLine = stdout.trim().split(/\r?\n/)[0] ?? ''
                const version = firstLine.split(/\s+/)[1]
                resolve(
                    version
                        ? { ok: true, version }
                        : {
                              ok: false,
                              error: t('main.render.tools.unexpectedVersion', {
                                  output: firstLine,
                              }),
                          },
                )
            },
        )
    })
}

async function checkAll(): Promise<RenderToolsStatus> {
    const results = await Promise.all(RENDER_TOOLS.map((tool) => checkTool(renderToolPath(tool))))
    return Object.fromEntries(
        RENDER_TOOLS.map((tool, i) => [tool, results[i]]),
    ) as RenderToolsStatus
}

/** Checked fresh on every ask, sharing one that's still running, so a tools:fetch
 *  or a binary removed while the app runs shows without a restart. */
export function GetRenderToolsStatus(): Promise<RenderToolsStatus> {
    if (inFlight) return inFlight
    const check = checkAll().finally(() => {
        if (inFlight === check) inFlight = null
    })
    inFlight = check
    return check
}
