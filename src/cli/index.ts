// The `two-weeks` entry: wires the real process and connection into runCli.
import { createRequire } from 'node:module'
import type { AppFlavor } from '../rpc/paths'
import { connect, peekLastExit } from './connection'
import { serveMcp } from './mcp'
import { serveNativeHost } from './nativeHost'
import { DATA_COMMANDS, runCli } from './run'
import { reserveStdin } from './spec'

// Only dev for now; the packaged CLI is sc-235.
const flavor: AppFlavor = process.env.TWOWEEKS_CLI_APP === 'packaged' ? 'packaged' : 'dev'

void runCli(process.argv.slice(2), {
    flavor,
    connect,
    peekLastExit,
    out: (text) => console.log(text),
    err: (text) => console.error(text),
    serveMcp: () => {
        reserveStdin()
        const { version } = createRequire(import.meta.url)('../../package.json') as {
            version: string
        }
        const deps = { flavor, connect, commands: DATA_COMMANDS, version }
        return serveMcp(deps, process.stdin, process.stdout)
    },
    serveNativeHost: () => {
        reserveStdin()
        return serveNativeHost({ flavor, connect }, process.stdin, process.stdout)
    },
}).then((code) => {
    // exitCode rather than exit(), so stdout finishes flushing when piped.
    process.exitCode = code
})
