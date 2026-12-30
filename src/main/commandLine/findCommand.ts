// What a name already runs, so the short command never takes one that is in use.
import { existsSync } from 'node:fs'
import path from 'node:path'

const WINDOWS_ENDINGS = ['.com', '.exe', '.bat', '.cmd', '.ps1']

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
            .find((file) => existsSync(file))
        if (found) return found
    }
    return null
}
