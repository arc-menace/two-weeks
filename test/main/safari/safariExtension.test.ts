// The packaged app's side of the Safari extension: what Settings offers, and the script the extension runs,
// against a temp home folder.
import { chmodSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import {
    hostScriptFile,
    readSafariExtension,
    refreshHostScript,
    type SafariExtensionDeps,
} from '../../../src/main/safari/safariExtension'
import { isOldSafari } from '../../../src/shared/safariExtension'

let homeDir: string
beforeEach(() => {
    homeDir = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-safari-'))
})

const deps = (over: Partial<SafariExtensionDeps> = {}): SafariExtensionDeps => ({
    platform: 'darwin',
    packaged: true,
    cliExe: '/Applications/two-weeks.app/Contents/Resources/cli/two-weeks',
    homeDir,
    inApplications: () => true,
    safariVersion: () => Promise.resolve('18.4'),
    ...over,
})

describe('what Settings offers', () => {
    it.each<[string, Partial<SafariExtensionDeps>, object]>([
        ['an installed app', {}, { kind: 'ready' }],
        ['a dev run', { packaged: false }, { kind: 'unsupported' }],
        ['another platform', { platform: 'win32' }, { kind: 'unsupported' }],
        [
            'a copy outside Applications',
            { inApplications: () => false },
            { kind: 'moveToApplications' },
        ],
        [
            'an old Safari',
            { safariVersion: () => Promise.resolve('18.3.1') },
            { kind: 'oldSafari', version: '18.3.1' },
        ],
        [
            'a Safari whose version is unknown',
            { safariVersion: () => Promise.resolve(null) },
            { kind: 'ready' },
        ],
    ])('for %s', async (_, over, state) => {
        expect(await readSafariExtension(deps(over))).toEqual(state)
    })

    it.each([
        ['17.6', true],
        ['18.3.1', true],
        ['18.4', false],
        ['18.10', false],
        ['26.0', false],
    ])('counts Safari %s as old: %s', (version, old) => {
        expect(isOldSafari(version)).toBe(old)
    })
})

describe('the host script', () => {
    const script = () => readFileSync(hostScriptFile(homeDir), 'utf8')

    it("runs this copy's CLI, whatever its path holds", async () => {
        expect(await refreshHostScript(deps({ cliExe: "/Applications/Jo's $apps/cli" }))).toBe(true)
        expect(script()).toBe("#!/bin/sh\nexec '/Applications/Jo'\\''s $apps/cli' native-host\n")
    })

    it.runIf(process.platform !== 'win32')('can be run, also once it lost that', async () => {
        await refreshHostScript(deps())
        chmodSync(hostScriptFile(homeDir), 0o644)
        expect(await refreshHostScript(deps())).toBe(true)
        expect(statSync(hostScriptFile(homeDir)).mode & 0o777).toBe(0o755)
        expect(await refreshHostScript(deps())).toBe(false)
    })

    it('follows the app to where it moved', async () => {
        await refreshHostScript(deps())
        writeFileSync(hostScriptFile(homeDir), '#!/bin/sh\nexec /old/two-weeks native-host\n')
        await refreshHostScript(deps())
        expect(script()).toContain('/Applications/two-weeks.app/')
    })

    it.each<[string, Partial<SafariExtensionDeps>]>([
        ['a copy on a disk image', { inApplications: () => false }],
        ['a dev run', { packaged: false }],
        ['another platform', { platform: 'linux' }],
    ])('is left alone by %s', async (_, over) => {
        await refreshHostScript(deps())
        const before = script()
        expect(await refreshHostScript(deps({ cliExe: '/elsewhere/cli', ...over }))).toBe(false)
        expect(script()).toBe(before)
    })
})
