// What "Report a bug" (sc-86) sends: the app's own facts, never job-search data. The labels stay
// English, like AI prompts: they are read by whoever fixes the bug, not shown as UI.
import { REPO_URL } from './support'

export type Diagnostics = {
    appVersion: string
    packaged: boolean
    os: 'Windows' | 'macOS' | 'Linux'
    osVersion: string
    arch: string
    electron: string
    chrome: string
    node: string
}

/** What the bug report dialog gets from main: both parts already scrubbed. */
export type BugReportDetails = {
    diagnostics: string
    /** The last lines of the log, empty when there are none. */
    recentLog: string
}

/** GitHub refuses longer new-issue urls. */
export const MAX_ISSUE_URL_LENGTH = 8000

export function formatDiagnostics(d: Diagnostics): string {
    return [
        `App version: ${d.appVersion} (${d.packaged ? 'packaged' : 'dev'})`,
        `OS: ${d.os} ${d.osVersion} (${d.arch})`,
        `Electron: ${d.electron}`,
        `Chrome: ${d.chrome}`,
        `Node: ${d.node}`,
    ].join('\n')
}

/** What "Copy diagnostics" copies. */
export function bugReportText({ diagnostics, recentLog }: BugReportDetails): string {
    return recentLog ? `${diagnostics}\n\nRecent log:\n${recentLog}` : diagnostics
}

function issueUrl(diagnostics: string) {
    const query = new URLSearchParams({ template: 'bug_report.yml', diagnostics })
    return `${REPO_URL}/issues/new?${query.toString()}`
}

/** The bug report form with its diagnostics field filled; trailing lines drop until it fits GitHub's limit. */
export function bugReportUrl(diagnostics: string): string {
    const lines = diagnostics.split('\n')
    let url = issueUrl(diagnostics)
    while (url.length > MAX_ISSUE_URL_LENGTH && lines.length > 0) {
        lines.pop()
        url = issueUrl(lines.join('\n'))
    }
    return url
}
