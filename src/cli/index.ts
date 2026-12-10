// The `two-weeks` entry: wires the real process and connection into runCli.
import { createRequire } from 'node:module'
import type { AppFlavor } from '../rpc/paths'
import { SHIPPED_VERSION } from './build'
import { connect, peekLastExit } from './connection'
import { serveMcp } from './mcp'
import { serveNativeHost } from './nativeHost'
import { DATA_COMMANDS, runCli } from './run'
import { sourceNotice } from './sourceNotice'
import { reserveStdin } from './spec'

const flavor: AppFlavor =
    SHIPPED_VERSION !== null || process.env.TWOWEEKS_CLI_APP === 'packaged' ? 'packaged' : 'dev'

function sourceVersion() {
    const pkg = createRequire(import.meta.url)('../../package.json') as { version: string }
    return pkg.version
}

const NOTICE_MS = 1000

/** Without starting the app, since an agent asks for this as it launches the server. */
async function mcpNotice() {
    if (flavor !== 'packaged' || SHIPPED_VERSION !== null) return null
    const live = await connect(flavor, false).catch(() => null)
    if (!live) return null
    try {
        // An app too busy to answer mustn't hold up the client's handshake
        return await Promise.race([
            sourceNotice(live.connection, flavor),
            new Promise<null>((resolve) => setTimeout(resolve, NOTICE_MS, null).unref()),
        ])
    } finally {
        live.connection.close()
    }
}

const version = SHIPPED_VERSION ?? sourceVersion()

void runCli(process.argv.slice(2), {
    flavor,
    version,
    connect,
    peekLastExit,
    out: (text) => console.log(text),
    err: (text) => console.error(text),
    serveMcp: () => {
        reserveStdin()
        const deps = {
            flavor,
            connect,
            commands: DATA_COMMANDS,
            version,
            notice: mcpNotice,
        }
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
