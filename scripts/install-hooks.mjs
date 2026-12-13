// npm's prepare step: turns on .githooks/, so commits arrive formatted (CI's format check stays green) and new
// worktrees get the main checkout's vendor/.
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import process from 'node:process'

// Relative, so each worktree runs its own checkout's hook and a branch without it runs none
const HOOKS = '.githooks'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' }).trim()
const skip = (why) => {
    process.stderr.write(
        `${why}; set core.hooksPath to ${HOOKS} to format staged files on commit and copy vendor/ into new worktrees\n`,
    )
    process.exit(0)
}

// CI never commits, and an unpacked tarball has no repo to configure
if (process.env.CI) process.exit(0)
try {
    git('rev-parse', '--git-dir')
} catch {
    process.exit(0)
}

let current = ''
try {
    current = git('config', '--get', 'core.hooksPath')
} catch {
    // Unset: git exits 1
}
if (current === HOOKS) process.exit(0)
// Someone's own hooks setup wins; setting hooksPath would silently turn it off
if (current) skip(`core.hooksPath is ${current}`)
let own = []
try {
    own = readdirSync(git('rev-parse', '--git-path', 'hooks')).filter((f) => !f.endsWith('.sample'))
} catch {
    // No hooks folder: nothing of theirs to shadow
}
if (own.length) skip(`.git/hooks has ${own.join(', ')}`)
git('config', 'core.hooksPath', HOOKS)
