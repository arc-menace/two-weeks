// post-checkout, on a fresh checkout only: copies the main checkout's gitignored vendor/ (docs/testing.md).
// Node runs it unbuilt before any npm ci, so builtins only, and .mts since package.json has no "type".
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

type Checkout = { root: string; hasVendor: boolean }
type VendorPlan = { copy: true; from: string } | { copy: false; note?: string }

const FETCH_HINT = 'run `npm run tools:fetch`'

/** The main worktree's root: `git worktree list --porcelain` lists it first. Undefined for a bare repo. */
export function mainWorktree(porcelain: string): string | undefined {
    const first = porcelain.split(/\r?\n\r?\n/)[0]?.split(/\r?\n/) ?? []
    if (first.includes('bare')) return undefined
    return first.find((line) => line.startsWith('worktree '))?.slice('worktree '.length)
}

/** Whether the new checkout `here` takes a copy of `main`'s vendor/. */
export function planVendorCopy(here: Checkout, main: Checkout | undefined): VendorPlan {
    if (here.hasVendor) return { copy: false }
    if (!main) return { copy: false, note: `no main checkout to copy vendor/ from; ${FETCH_HINT}` }
    // A clone is its own main checkout
    if (path.relative(main.root, here.root) === '') return { copy: false }
    if (!main.hasVendor)
        return { copy: false, note: `${main.root} has no vendor/ to copy; ${FETCH_HINT}` }
    return { copy: true, from: path.join(main.root, 'vendor') }
}

/** A real copy, links followed, so removing the worktree can never reach the main checkout's files. */
export function copyVendor(from: string, to: string) {
    // Copied aside and renamed, so a failed copy leaves no half vendor/ for the render suites to trip on
    const partial = `${to}.partial`
    try {
        cpSync(from, partial, { recursive: true, dereference: true })
        renameSync(partial, to)
    } catch (e) {
        rmSync(partial, { recursive: true, force: true })
        throw e
    }
}

function run() {
    const git = (...args: string[]) =>
        execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    const checkout = (root: string) => ({ root, hasVendor: existsSync(path.join(root, 'vendor')) })
    const here = checkout(git('rev-parse', '--show-toplevel'))
    const mainRoot = mainWorktree(git('worktree', 'list', '--porcelain'))
    const plan = planVendorCopy(here, mainRoot === undefined ? undefined : checkout(mainRoot))
    if (!plan.copy) {
        if (plan.note) note(plan.note)
        return
    }
    copyVendor(plan.from, path.join(here.root, 'vendor'))
    note(`copied vendor/ from ${plan.from}`)
}

function note(text: string) {
    process.stderr.write(`post-checkout: ${text}\n`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    // Never fail the checkout: one line, then carry on
    try {
        run()
    } catch (e) {
        const why = (e instanceof Error ? e.message : String(e)).split('\n')[0]
        note(`could not copy vendor/ (${why}); ${FETCH_HINT}`)
    }
}
