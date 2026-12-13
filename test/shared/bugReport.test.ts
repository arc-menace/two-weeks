// What "Report a bug" sends (sc-86): the diagnostics text, the copied text and the issue url.
import { describe, expect, it } from 'vitest'
import {
    MAX_ISSUE_URL_LENGTH,
    bugReportText,
    bugReportUrl,
    formatDiagnostics,
    type Diagnostics,
} from '../../src/shared/bugReport'
import { REPO_URL } from '../../src/shared/support'

const DIAGNOSTICS: Diagnostics = {
    appVersion: '1.2.3',
    packaged: true,
    os: 'Windows',
    osVersion: '10.0.26300',
    arch: 'x64',
    electron: '40.0.0',
    chrome: '140.0.0.0',
    node: '24.1.0',
}

describe('the diagnostics text', () => {
    it('names every fact on its own line', () => {
        expect(formatDiagnostics(DIAGNOSTICS)).toBe(
            [
                'App version: 1.2.3 (packaged)',
                'OS: Windows 10.0.26300 (x64)',
                'Electron: 40.0.0',
                'Chrome: 140.0.0.0',
                'Node: 24.1.0',
            ].join('\n'),
        )
    })

    it('says dev for an unpackaged build', () => {
        expect(formatDiagnostics({ ...DIAGNOSTICS, packaged: false })).toContain('1.2.3 (dev)')
    })
})

describe('the copied text', () => {
    it('puts the recent log under its own heading', () => {
        expect(bugReportText({ diagnostics: 'D', recentLog: 'a\nb' })).toBe(
            'D\n\nRecent log:\na\nb',
        )
    })

    it('is the diagnostics alone when there is no log', () => {
        expect(bugReportText({ diagnostics: 'D', recentLog: '' })).toBe('D')
    })
})

describe('the issue url', () => {
    it("opens the repo's bug report form with the diagnostics field filled", () => {
        const text = formatDiagnostics(DIAGNOSTICS)
        const url = new URL(bugReportUrl(text))
        expect(`${url.origin}${url.pathname}`).toBe(`${REPO_URL}/issues/new`)
        expect(url.searchParams.get('template')).toBe('bug_report.yml')
        expect(url.searchParams.get('diagnostics')).toBe(text)
    })

    it("drops trailing lines until it fits GitHub's limit", () => {
        const lines = Array.from({ length: 400 }, (_, i) => `line ${i} ${'x'.repeat(30)}`)
        const url = bugReportUrl(lines.join('\n'))
        expect(url.length).toBeLessThanOrEqual(MAX_ISSUE_URL_LENGTH)
        const kept = new URL(url).searchParams.get('diagnostics')!.split('\n')
        expect(kept[0]).toBe(lines[0])
        expect(kept.length).toBeLessThan(lines.length)
    })
})
