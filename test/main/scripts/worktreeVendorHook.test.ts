// The post-checkout hook through real git; in main-disk, since git waits on the disk under load.
import { spawnSync } from 'node:child_process'
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const HOOKS = path.resolve(import.meta.dirname, '../../../.githooks')
// Git env from an outer hook would point these commands at this repo
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
const git = (cwd: string, ...args: string[]) =>
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
        cwd,
        env,
        encoding: 'utf8',
    })
// Early Node 24 may warn about type stripping; anything else on stderr is the hook's
const hookLines = (stderr: string) =>
    stderr
        .trim()
        .split(/\r?\n/)
        .filter((line) => line && !/ExperimentalWarning|--trace-warnings/.test(line))

let root: string
let main: string
beforeEach(() => {
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'two-weeks-vendor-')))
    main = path.join(root, 'main')
    mkdirSync(main)
    git(main, 'init', '-q', '-b', 'main')
    writeFileSync(path.join(main, '.gitignore'), 'vendor/\n')
    git(main, 'add', '.')
    git(main, 'commit', '-q', '--no-gpg-sign', '-m', 'init')
    git(main, 'config', 'core.hooksPath', HOOKS)
})
afterEach(() => {
    rmSync(root, { recursive: true, force: true })
})

describe('the post-checkout hook', () => {
    it('gives git worktree add a copy of vendor/, and a later switch leaves it be', () => {
        mkdirSync(path.join(main, 'vendor', 'win32-x64'), { recursive: true })
        writeFileSync(path.join(main, 'vendor', 'win32-x64', 'versions.json'), '{}')
        const wt = path.join(root, 'wt')

        const added = git(main, 'worktree', 'add', '-q', '-b', 'b', wt)
        expect(added.status, added.stderr).toBe(0)
        expect(readFileSync(path.join(wt, 'vendor', 'win32-x64', 'versions.json'), 'utf8')).toBe(
            '{}',
        )

        rmSync(path.join(wt, 'vendor'), { recursive: true })
        const switched = git(wt, 'switch', '-q', '-c', 'c')
        expect(switched.status, switched.stderr).toBe(0)
        expect(hookLines(switched.stderr)).toEqual([])
        expect(existsSync(path.join(wt, 'vendor'))).toBe(false)
    })

    it('never fails the checkout: with no vendor/ to copy, one line and carry on', () => {
        const wt = path.join(root, 'wt')

        const added = git(main, 'worktree', 'add', '-q', '-b', 'b', wt)
        expect(added.status).toBe(0)
        expect(hookLines(added.stderr)).toEqual([expect.stringContaining('npm run tools:fetch')])
        expect(existsSync(path.join(wt, '.gitignore'))).toBe(true)
    })
})
