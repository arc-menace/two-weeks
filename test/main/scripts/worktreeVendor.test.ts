import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyVendor, mainWorktree, planVendorCopy } from '../../../scripts/worktree-vendor.mjs'

let root: string
beforeEach(() => {
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'two-weeks-vendor-')))
})
afterEach(() => {
    rmSync(root, { recursive: true, force: true })
})

const here = { root: '/repo/.claude/worktrees/a', hasVendor: false }
const main = { root: '/repo', hasVendor: true }

describe('which checkouts get a copy', () => {
    it('a new worktree copies the main checkout vendor/', () => {
        expect(planVendorCopy(here, main)).toEqual({
            copy: true,
            from: path.join('/repo', 'vendor'),
        })
    })

    it('an existing vendor/ or the main checkout itself copies nothing, silently', () => {
        expect(planVendorCopy({ ...here, hasVendor: true }, main)).toEqual({ copy: false })
        expect(planVendorCopy({ ...main, hasVendor: false }, main)).toEqual({ copy: false })
    })

    it('with nothing to copy from, says to fetch the tools', () => {
        for (const from of [{ ...main, hasVendor: false }, undefined]) {
            const plan = planVendorCopy(here, from)
            expect(plan.copy).toBe(false)
            expect(!plan.copy && plan.note).toContain('npm run tools:fetch')
        }
    })

    it('the main checkout is the first entry git lists, and a bare repo has none', () => {
        const list = [
            'worktree F:/git/repo\nHEAD abc\nbranch refs/heads/main',
            'worktree F:/git/repo/.claude/worktrees/a\nHEAD def\nbranch refs/heads/b\nlocked',
            '',
        ].join('\n\n')
        expect(mainWorktree(list)).toBe('F:/git/repo')
        expect(
            mainWorktree('worktree F:/git/repo.git\nbare\n\nworktree F:/w\nHEAD abc\n'),
        ).toBeUndefined()
    })
})

describe('the copy', () => {
    it('is real files even through a linked vendor/, so deleting it leaves the source', () => {
        const source = path.join(root, 'tools')
        mkdirSync(path.join(source, 'win32-x64'), { recursive: true })
        writeFileSync(path.join(source, 'win32-x64', 'typst.exe'), 'bin')
        const linked = path.join(root, 'linked')
        symlinkSync(source, linked, 'junction')
        const copy = path.join(root, 'wt', 'vendor')
        mkdirSync(path.dirname(copy))

        copyVendor(linked, copy)
        expect(lstatSync(copy).isSymbolicLink()).toBe(false)
        expect(readFileSync(path.join(copy, 'win32-x64', 'typst.exe'), 'utf8')).toBe('bin')
        rmSync(copy, { recursive: true })
        expect(existsSync(path.join(source, 'win32-x64', 'typst.exe'))).toBe(true)
    })

    it('that fails leaves no vendor/ behind', () => {
        const copy = path.join(root, 'vendor')
        expect(() => copyVendor(path.join(root, 'missing'), copy)).toThrow()
        expect(existsSync(copy)).toBe(false)
        expect(existsSync(`${copy}.partial`)).toBe(false)
    })
})
