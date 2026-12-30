// Putting `two-weeks` on PATH, against real files in a temp folder. The registry edit and the macOS password
// prompt are passed in, so nothing here touches this machine's PATH.
import {
    existsSync,
    linkSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    changeCommandLine,
    officialCliNotice,
    readCommandLine,
    readPrefs,
    refreshWindowsCommand,
    runInstallerHook,
    type CommandLineDeps,
} from '../../../src/main/commandLine/commandLine'
import { findCommand } from '../../../src/main/commandLine/findCommand'
import { macConflict, macLinkScript } from '../../../src/main/commandLine/macCommand'
import { userPathEdit, windowsBin } from '../../../src/main/commandLine/windowsCommand'
import { isShortName } from '../../../src/shared/commandLine'

let root: string
let bin: string
let prefsFile: string

beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-path-'))
    bin = path.join(root, 'bin')
    prefsFile = path.join(root, 'cli-path.json')
    writeFileSync(path.join(root, 'Update.exe'), '')
})

/** A Squirrel version folder whose CLI holds the version as its content. */
function version(name: string) {
    const cliExe = path.join(root, `app-${name}`, 'resources', 'cli', 'two-weeks.exe')
    mkdirSync(path.dirname(cliExe), { recursive: true })
    writeFileSync(cliExe, name)
    return cliExe
}

/** A folder on PATH with a program in it. */
function other(file: string) {
    const dir = path.join(root, 'other')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, file), '')
    return dir
}

const inBin = () => (existsSync(bin) ? readdirSync(bin).sort() : [])
const content = (name: string) => readFileSync(path.join(bin, name), 'utf8')

function windows(cliExe: string, dirs: string[] = []) {
    return {
        platform: 'win32',
        packaged: true,
        cliExe,
        prefsFile,
        otherProfile: false,
        inApplications: () => true,
        searchPath: () => Promise.resolve([bin, ...dirs]),
        editUserPath: vi.fn(() => Promise.resolve()),
        runAsAdmin: vi.fn(() => Promise.resolve(true)),
    } satisfies CommandLineDeps
}

function hook(event: string, cliExe: string, dirs: string[] = []) {
    const editUserPath = vi.fn()
    runInstallerHook(event, { cliExe, prefsFile, searchPath: dirs, editUserPath })
    return editUserPath
}

describe('the Windows installer', () => {
    it('puts two-weeks and tw in a bin folder that stays put between versions', () => {
        const edit = hook('--squirrel-install', version('1.0.0'))
        expect(inBin()).toEqual(['tw.exe', 'two-weeks.exe'])
        expect(edit).toHaveBeenCalledExactlyOnceWith(bin, true)
        hook('--squirrel-updated', version('1.1.0'))
        expect(inBin()).toEqual(['tw.exe', 'two-weeks.exe'])
        expect([content('two-weeks.exe'), content('tw.exe')]).toEqual(['1.1.0', '1.1.0'])
    })

    it.each(['tw.exe', 'tw.cmd', 'tw.ps1'])('leaves out tw when %s is on PATH', (file) => {
        hook('--squirrel-install', version('1.0.0'), [other(file)])
        expect(inBin()).toEqual(['two-weeks.exe'])
    })

    it('keeps to what the user chose', () => {
        writeFileSync(prefsFile, JSON.stringify({ on: true, shortName: 'jobs' }))
        hook('--squirrel-updated', version('1.1.0'))
        expect(inBin()).toEqual(['jobs.exe', 'two-weeks.exe'])
        writeFileSync(prefsFile, JSON.stringify({ on: false, shortName: 'jobs' }))
        const edit = hook('--squirrel-updated', version('1.2.0'))
        expect(content('two-weeks.exe')).toBe('1.1.0')
        expect(edit).not.toHaveBeenCalled()
    })

    it('takes both out on uninstall, and does nothing for the old version of an update', () => {
        const cliExe = version('1.0.0')
        hook('--squirrel-install', cliExe)
        expect(hook('--squirrel-obsolete', cliExe)).not.toHaveBeenCalled()
        expect(inBin()).toHaveLength(2)
        expect(hook('--squirrel-uninstall', cliExe)).toHaveBeenCalledExactlyOnceWith(bin, false)
        expect(inBin()).toEqual([])
    })
})

describe('Settings on Windows', () => {
    it('turns the command off and on, keeping the choice for the next update', async () => {
        const cliExe = version('1.0.0')
        const deps = windows(cliExe)
        const on = await changeCommandLine({ on: true, shortName: 'tw' }, deps)
        expect(on).toMatchObject({ kind: 'switch', on: true, shortName: 'tw', needsAdmin: false })
        const off = await changeCommandLine({ on: false, shortName: 'tw' }, deps)
        expect(off).toMatchObject({ on: false })
        expect(inBin()).toEqual([])
        expect(deps.editUserPath.mock.calls).toEqual([
            [bin, true],
            [bin, false],
        ])
        expect(readPrefs(prefsFile)).toEqual({ on: false, shortName: 'tw' })
    })

    it('renames and removes the short name', async () => {
        const deps = windows(version('1.0.0'))
        await changeCommandLine({ on: true, shortName: 'jobs' }, deps)
        expect(inBin()).toEqual(['jobs.exe', 'two-weeks.exe'])
        await changeCommandLine({ on: true, shortName: null }, deps)
        expect(inBin()).toEqual(['two-weeks.exe'])
        expect(readPrefs(prefsFile).shortName).toBeNull()
    })

    it('refuses a new name in use or misspelled, changing nothing', async () => {
        const dir = other('jobs.exe')
        const deps = windows(version('1.0.0'), [dir])
        await expect(changeCommandLine({ on: true, shortName: 'jobs' }, deps)).rejects.toThrow(
            `“jobs” already runs ${path.join(dir, 'jobs.exe')}.`,
        )
        await expect(changeCommandLine({ on: true, shortName: 'a b' }, deps)).rejects.toThrow(
            'A short name is',
        )
        expect(inBin()).toEqual([])
        expect(existsSync(prefsFile)).toBe(false)
    })

    it('still turns on when tw is taken, naming what has it', async () => {
        const dir = other('tw.exe')
        const deps = windows(version('1.0.0'), [dir])
        const state = await changeCommandLine({ on: true, shortName: 'tw' }, deps)
        expect(state).toMatchObject({ on: true, shortNameTakenBy: path.join(dir, 'tw.exe') })
        expect(inBin()).toEqual(['two-weeks.exe'])
    })

    it('says when a free short name is not linked, and links it when saved again', async () => {
        const dir = other('tw.exe')
        const deps = windows(version('1.0.0'), [dir])
        await changeCommandLine({ on: true, shortName: 'tw' }, deps)
        rmSync(path.join(dir, 'tw.exe'))
        const free = { shortName: 'tw', shortNameTakenBy: null }
        expect(await readCommandLine(deps)).toMatchObject({ ...free, shortNameLinked: false })
        const saved = await changeCommandLine({ on: true, shortName: 'tw' }, deps)
        expect(saved).toMatchObject({ ...free, shortNameLinked: true })
        expect(inBin()).toEqual(['tw.exe', 'two-weeks.exe'])
    })

    it('offers nothing in dev or in a copy the installer did not place', async () => {
        const deps = windows(version('1.0.0'))
        expect(await readCommandLine({ ...deps, packaged: false })).toEqual({ kind: 'unsupported' })
        const loose = path.join(root, 'x', 'app', 'resources', 'cli', 'two-weeks.exe')
        expect(await readCommandLine({ ...deps, cliExe: loose })).toEqual({ kind: 'unsupported' })
    })
})

describe('a PATH edit that fails', () => {
    const failing = (cliExe: string) => {
        const deps = windows(cliExe)
        deps.editUserPath.mockRejectedValue(new Error('blocked'))
        return deps
    }

    it('leaves the command as it was, on or off', async () => {
        const cliExe = version('1.0.0')
        const deps = failing(cliExe)
        await expect(changeCommandLine({ on: true, shortName: 'tw' }, deps)).rejects.toThrow()
        expect(inBin()).toEqual([])
        hook('--squirrel-install', cliExe)
        await expect(changeCommandLine({ on: false, shortName: 'tw' }, deps)).rejects.toThrow()
        expect(inBin()).toEqual(['tw.exe', 'two-weeks.exe'])
        expect(existsSync(prefsFile)).toBe(false)
    })

    it('leaves the short name as it was on a rename', async () => {
        const cliExe = version('1.0.0')
        hook('--squirrel-install', cliExe)
        const rename = changeCommandLine({ on: true, shortName: 'jobs' }, failing(cliExe))
        await expect(rename).rejects.toThrow()
        expect(inBin()).toEqual(['tw.exe', 'two-weeks.exe'])
        expect(existsSync(prefsFile)).toBe(false)
    })
})

describe('at startup on Windows', () => {
    it('adds the PATH entry a hook could not, and only then', async () => {
        const cliExe = version('1.0.0')
        hook('--squirrel-install', cliExe)
        const deps = windows(cliExe)
        await refreshWindowsCommand(deps)
        expect(deps.editUserPath).not.toHaveBeenCalled()
        await refreshWindowsCommand({ ...deps, searchPath: () => Promise.resolve([root, '']) })
        expect(deps.editUserPath).toHaveBeenCalledExactlyOnceWith(bin, true)
    })

    it('replaces links to an older version', async () => {
        const old = version('1.0.0')
        const current = version('1.1.0-beta1')
        await changeCommandLine({ on: true, shortName: 'jobs' }, windows(old))
        await refreshWindowsCommand(windows(current))
        expect([content('two-weeks.exe'), content('jobs.exe')]).toEqual([
            '1.1.0-beta1',
            '1.1.0-beta1',
        ])
    })

    it('replaces a short name left on an older version', async () => {
        hook('--squirrel-install', version('1.0.0'))
        const current = version('1.1.0-beta1')
        rmSync(path.join(bin, 'two-weeks.exe'))
        linkSync(current, path.join(bin, 'two-weeks.exe'))
        await refreshWindowsCommand(windows(current))
        expect(content('tw.exe')).toBe('1.1.0-beta1')
    })

    it('adds a short name once it is free, and not before', async () => {
        const cliExe = version('1.0.0')
        const dir = other('tw.exe')
        hook('--squirrel-install', cliExe, [dir])
        await refreshWindowsCommand(windows(cliExe, [dir]))
        expect(inBin()).toEqual(['two-weeks.exe'])
        rmSync(path.join(dir, 'tw.exe'))
        await refreshWindowsCommand(windows(cliExe, [dir]))
        expect(inBin()).toEqual(['tw.exe', 'two-weeks.exe'])
    })

    it("changes nothing for another profile, which doesn't hold the user's choice", async () => {
        const deps = windows(version('1.0.0'))
        const searchPath = () => Promise.resolve([])
        await refreshWindowsCommand({ ...deps, searchPath, otherProfile: true })
        expect(inBin()).toEqual([])
        expect(deps.editUserPath).not.toHaveBeenCalled()
    })

    it('leaves it off when the user turned it off', async () => {
        writeFileSync(prefsFile, JSON.stringify({ on: false, shortName: null }))
        const deps = windows(version('1.0.0'))
        await refreshWindowsCommand(deps)
        expect(inBin()).toEqual([])
        expect(deps.editUserPath).not.toHaveBeenCalled()
    })
})

// Only Windows itself can make an app alias, so this uses one the machine has
const APP_ALIASES = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WindowsApps')
const alias =
    process.platform === 'win32' && existsSync(APP_ALIASES)
        ? readdirSync(APP_ALIASES).find((file) => /^[a-z]+\.exe$/.test(file))
        : undefined

describe('a name in use', () => {
    it.skipIf(!alias)("includes Windows' app aliases, such as wt", () => {
        const name = path.basename(alias!, '.exe')
        expect(findCommand(name, [APP_ALIASES], bin, 'win32')).toBe(path.join(APP_ALIASES, alias!))
    })

    it.skipIf(process.platform === 'win32')('leaves out a link to nothing', () => {
        symlinkSync(path.join(root, 'gone'), path.join(root, 'jobs'))
        expect(findCommand('jobs', [root], bin, 'linux')).toBeNull()
    })
})

describe('the saved choice', () => {
    it.each(['', 'null', '{"on":"yes","shortName":"../x"}'])('falls back for %j', (text) => {
        writeFileSync(prefsFile, text)
        expect(readPrefs(prefsFile)).toEqual({ on: true, shortName: 'tw' })
    })
})

describe('short names', () => {
    it('are one plain lowercase word that is not two-weeks', () => {
        for (const name of ['tw', 'jobs', 'a', 'my_jobs-2']) expect(isShortName(name)).toBe(true)
        for (const name of ['', 'TW', '2w', 'a b', '../a', 'a;b', 'two-weeks', 'a'.repeat(33)])
            expect(isShortName(name), name).toBe(false)
    })
})

describe('macOS', () => {
    const CLI = "/Applications/Joe's/two-weeks.app/Contents/Resources/cli/two-weeks"

    it('links every name in one command, quoting a path the shell would split', () => {
        const quoted = "'/Applications/Joe'\\''s/two-weeks.app/Contents/Resources/cli/two-weeks'"
        expect(macLinkScript(CLI, ['two-weeks', 'tw'], [], '/usr/local/bin')).toBe(
            [
                "mkdir -p '/usr/local/bin'",
                `ln -sfn ${quoted} '/usr/local/bin/two-weeks'`,
                `ln -sfn ${quoted} '/usr/local/bin/tw'`,
            ].join(' && '),
        )
    })

    it("neither removes nor replaces a file that isn't the app's", () => {
        writeFileSync(path.join(root, 'tw'), '')
        expect(macLinkScript(CLI, [], ['tw', 'gone'], root)).toBeNull()
        expect(macConflict('tw', root)).toBe(path.join(root, 'tw'))
        expect(macConflict('gone', root)).toBeNull()
    })

    it.skipIf(process.platform === 'win32')(
        'knows its own links, even to a copy since moved',
        () => {
            symlinkSync(CLI, path.join(root, 'tw'))
            expect(macConflict('tw', root)).toBeNull()
            expect(macLinkScript(CLI, [], ['tw'], root)).toContain(`rm -f '${root}/tw'`)
        },
    )

    it.skipIf(process.platform === 'win32')('asks only for the links that are missing', () => {
        symlinkSync(CLI, path.join(root, 'two-weeks'))
        const script = macLinkScript(CLI, ['two-weeks', 'tw'], [], root)
        expect(script).toContain(`'${root}/tw'`)
        expect(script).not.toContain(`'${root}/two-weeks'`)
        expect(macLinkScript(CLI, ['two-weeks'], [], root)).toBeNull()
    })

    it('waits for the app to be in Applications', async () => {
        const deps = { ...windows(CLI), platform: 'darwin' as const, inApplications: () => false }
        expect(await readCommandLine(deps)).toEqual({ kind: 'moveToApplications' })
    })
})

describe('the note for a source checkout', () => {
    it('gives the short command once it is on PATH, and the full path with how to get it before', () => {
        const cliExe = version('1.0.0')
        const before = officialCliNotice('win32', cliExe)
        expect(before).toContain(`"${cliExe}"`)
        expect(before).toContain('Settings > "Command line"')
        hook('--squirrel-install', cliExe)
        expect(officialCliNotice('win32', cliExe)).toContain('run `two-weeks`')
    })
})

describe('the PATH edit', () => {
    it('passes the folder as data, not as part of the script', () => {
        const odd = windowsBin(
            "C:\\Users\\O'Brien; x\\two_weeks\\app-1\\resources\\cli\\two-weeks.exe",
        )
        const { args, env } = userPathEdit(odd, true)
        expect(args.join(' ')).not.toContain('Brien')
        expect(env).toMatchObject({ TWOWEEKS_BIN: odd, TWOWEEKS_ON: '1' })
    })
})
