// `two-weeks` on PATH on macOS: links in /usr/local/bin, which needs an administrator. The app updates in
// place, so a link never needs changing after that. See docs/cli.md.
import { lstatSync, readlinkSync } from 'node:fs'
import path from 'node:path'
import { CLI_COMMAND } from '../../shared/commandLine'

export const MAC_BIN = '/usr/local/bin'

function linkTarget(file: string) {
    try {
        return readlinkSync(file)
    } catch {
        return null
    }
}

const exists = (file: string) => lstatSync(file, { throwIfNoEntry: false }) !== undefined

/** A link to this copy's CLI, or one an earlier copy of the app left. */
const isOurs = (file: string) =>
    linkTarget(file)?.endsWith('/Contents/Resources/cli/two-weeks') ?? false

export const isOnMac = (cliExe: string, name = CLI_COMMAND, bin = MAC_BIN) =>
    linkTarget(path.join(bin, name)) === cliExe

/** The file in `bin` that `name` would replace, when it isn't ours. */
export function macConflict(name: string, bin = MAC_BIN): string | null {
    const file = path.join(bin, name)
    return exists(file) && !isOurs(file) ? file : null
}

/** For a POSIX shell. */
export const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`

/** One shell command, so macOS asks for the password once: removes our links in `stale`, links each of `names`.
 *  Null when nothing would change, so the user is asked for no password. */
export function macLinkScript(
    cliExe: string,
    names: string[],
    stale: string[],
    bin = MAC_BIN,
): string | null {
    const at = (name: string) => quoted(path.posix.join(bin, name))
    const steps = [
        ...stale.filter((name) => isOurs(path.join(bin, name))).map((name) => `rm -f ${at(name)}`),
        ...names
            .filter((name) => !isOnMac(cliExe, name, bin))
            .map((name) => `ln -sfn ${quoted(cliExe)} ${at(name)}`),
    ]
    return steps.length ? [`mkdir -p ${quoted(bin)}`, ...steps].join(' && ') : null
}

/** For osascript: runs argument 1 as an administrator, telling the user argument 2. */
export const AS_ADMIN = [
    'on run argv',
    'do shell script (item 1 of argv) with prompt (item 2 of argv) with administrator privileges',
    'end run',
].join('\n')

/** AppleScript's own code for a dialog the user cancelled. */
export const wasCancelled = (stderr: string) => stderr.includes('(-128)')
