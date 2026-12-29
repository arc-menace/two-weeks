// The `two-weeks` entry: wires the real process and connection into runCli.
import { createRequire } from 'node:module'
import type { AppFlavor } from '../rpc/paths'
import { SHIPPED_VERSION } from './build'
import { connect, peekLastExit } from './connection'
import { serveMcp } from './mcp'
import { DATA_COMMANDS, runCli } from './run'
import { reserveStdin } from './spec'

const flavor: AppFlavor =
    SHIPPED_VERSION !== null || process.env.TWOWEEKS_CLI_APP === 'packaged' ? 'packaged' : 'dev'

function sourceVersion() {
    const pkg = createRequire(import.meta.url)('../../package.json') as { version: string }
    return pkg.version
}

void runCli(process.argv.slice(2), {
    flavor,
    connect,
    peekLastExit,
    out: (text) => console.log(text),
    err: (text) => console.error(text),
    serveMcp: () => {
        reserveStdin()
        const version = SHIPPED_VERSION ?? sourceVersion()
        const deps = { flavor, connect, commands: DATA_COMMANDS, version }
        return serveMcp(deps, process.stdin, process.stdout)
    },
}).then((code) => {
    // exitCode rather than exit(), so stdout finishes flushing when piped.
    process.exitCode = code
})
