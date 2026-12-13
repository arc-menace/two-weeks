// Gives each run its own temp dir, named for the vitest process, and clears the
// ones left by runs whose process has exited. A live run — another worktree, a
// watch session — is never touched. See destroyTestDb() in db.ts for why any
// are left behind.
import { mkdir, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { TestProject } from 'vitest/node'

const ROOT = path.join(tmpdir(), 'two-weeks-test')

declare module 'vitest' {
    export interface ProvidedContext {
        testRunDir: string
    }
}

function isAlive(pid: number) {
    try {
        process.kill(pid, 0)
        return true
    } catch (err) {
        // EPERM: alive, owned by someone else.
        return (err as NodeJS.ErrnoException).code === 'EPERM'
    }
}

async function clearDeadRuns() {
    const names = await readdir(ROOT).catch(() => [])
    await Promise.all(
        names
            .filter((name) => !isAlive(Number(name)))
            .map((name) =>
                rm(path.join(ROOT, name), { recursive: true, force: true }).catch(() => undefined),
            ),
    )
}

export default async function setup(project: TestProject) {
    await clearDeadRuns()
    const runDir = path.join(ROOT, String(process.pid))
    await mkdir(runDir, { recursive: true })
    project.provide('testRunDir', runDir)
}
