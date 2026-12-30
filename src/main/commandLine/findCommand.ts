// What a name already runs, so the short command never takes one that is in use.
import { existsSync, lstatSync } from 'node:fs'
import path from 'node:path'

const WINDOWS_ENDINGS = ['.com', '.exe', '.bat', '.cmd', '.ps1']

/** Windows' app aliases (`wt.exe`, `winget.exe`) run, but only lstat sees them. Elsewhere a link to nothing, which
 *  doesn't run, leaves the name free. */
function isThere(file: string, platform: NodeJS.Platform) {
    if (platform !== 'win32') return existsSync(file)
    try {
        return lstatSync(file, { throwIfNoEntry: false }) !== undefined
    } catch {
        return false
    }
}

/** The file `name` runs from the first of `dirs` that has it, leaving out `ownDir`; null when it is free. */
export function findCommand(
    name: string,
    dirs: string[],
    ownDir: string,
    platform: NodeJS.Platform,
): string | null {
    const endings = platform === 'win32' ? WINDOWS_ENDINGS : ['']
    for (const dir of dirs) {
        if (!dir || path.relative(ownDir, dir) === '') continue
        const found = endings
            .map((ending) => path.join(dir, name + ending))
            .find((file) => isThere(file, platform))
        if (found) return found
    }
    return null
}
