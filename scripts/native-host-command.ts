// The command that runs this checkout's `two-weeks native-host`, for the scripts that set up
// the browser extensions. See docs/extension.md.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO = fileURLToPath(new URL('..', import.meta.url))

/** Absolute paths throughout: a browser starts the host with no PATH or working folder of ours. */
export function nativeHostCommand(): string {
    const tsx = path.join(REPO, 'node_modules/tsx/dist/cli.mjs')
    const entry = path.join(REPO, 'src/cli/index.ts')
    return `"${process.execPath}" "${tsx}" "${entry}" native-host`
}

/** A POSIX shell script that becomes the host process. */
export const nativeHostScript = () => `#!/bin/sh\nexec ${nativeHostCommand()}\n`
