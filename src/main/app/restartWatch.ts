// Dev only: flags when this running main process is stale. Forge rebuilds the
// main bundle on save but never restarts it, and migrations only run at startup.
// Renderer and preload edits don't count: Forge reloads the page for those.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, watch } from 'node:fs'
import path from 'node:path'
import { migrationsFolder } from './paths'
import { emit } from './window'

const mainBundle = __filename
let startup = ''
let stale = false

/** Hashes content, not mtimes, so a rebuild with the same output or an undone
 *  edit clears the flag. Null while a rebuild has the bundle half written. */
function fingerprint(): string | null {
    try {
        const hash = createHash('sha256').update(readFileSync(mainBundle))
        const folder = migrationsFolder()
        if (existsSync(folder)) {
            for (const name of readdirSync(folder).sort()) {
                const sql = path.join(folder, name, 'migration.sql')
                if (existsSync(sql)) hash.update(name).update(readFileSync(sql))
            }
        }
        return hash.digest('hex')
    } catch {
        return null
    }
}

function check() {
    const now = fingerprint()
    if (now === null || (now !== startup) === stale) return
    stale = !stale
    emit('app:restartNeeded', stale)
}

export function IsRestartNeeded(): Promise<boolean> {
    return Promise.resolve(stale)
}

export function watchForRestart() {
    startup = fingerprint() ?? ''
    let timer: NodeJS.Timeout | undefined
    const later = () => {
        clearTimeout(timer)
        timer = setTimeout(check, 300)
    }
    for (const target of [path.dirname(mainBundle), migrationsFolder()]) {
        if (!existsSync(target)) continue
        try {
            watch(target, { recursive: true }, later).unref()
        } catch (err) {
            console.warn('[dev] restart watch failed for', target, err)
        }
    }
}
