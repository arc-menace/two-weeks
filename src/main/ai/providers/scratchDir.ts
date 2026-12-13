// The temp folder a CLI provider's session runs in: its prompt or agent files, and its cwd
// unless it may read a folder. Made before the CLI starts and removed once it exits.
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { AiSession, AiSessionHandlers } from '../provider'

type Started = Pick<AiSession, 'send' | 'stop'>

/**
 * Runs `start` in a fresh scratch folder. The session's `closed` settles once the CLI has
 * exited and the folder is gone, so a quit or a test can wait for the removal.
 */
export async function startInScratchDir(
    handlers: AiSessionHandlers,
    start: (dir: string, wrapped: AiSessionHandlers) => Promise<Started>,
): Promise<AiSession> {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-ai-'))
    // A folder left behind costs only disk space, so a failed removal isn't worth an error.
    const remove = () => rm(dir, { recursive: true, force: true }).catch(() => {})
    let exited!: () => void
    const closed = new Promise<void>((resolve) => (exited = resolve)).then(remove)
    try {
        const session = await start(dir, {
            ...handlers,
            onExit: (error, worded) => {
                exited()
                handlers.onExit(error, worded)
            },
        })
        return { send: (text) => session.send(text), stop: () => session.stop(), closed }
    } catch (err) {
        await remove()
        throw err
    }
}
