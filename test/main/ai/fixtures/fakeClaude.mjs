// Stand-in for a CLI speaking JSON lines (`claude`, `agy` in agyCli.test.ts, `copilot --acp` in copilotCli.test.ts). Replays the scenario at $FAKE_CLAUDE_SCENARIO:
// { record: path, onStart: Action[], onMessage: Action[][] (one list per stdin line), rawStdin?: true }
// Action = { out } | { outBase64 } | { err } | { pause: ms } | { exit: code } | { kill: signal }
//   | { exitLeaving: { out?, err?, exit, after? } }: exits, then out and err arrive `after` ms later (50)
// Stays alive until stdin closes or it is killed.
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { Buffer } from 'node:buffer'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { setTimeout as sleep } from 'node:timers/promises'

const scenario = JSON.parse(readFileSync(process.env.FAKE_CLAUDE_SCENARIO, 'utf8'))

const seen = {
    argv: process.argv.slice(2),
    cwd: process.cwd(),
    env: {
        CLAUDECODE: process.env.CLAUDECODE ?? null,
        CLAUDE_CODE_EFFORT_LEVEL: process.env.CLAUDE_CODE_EFFORT_LEVEL ?? null,
        CLAUDE_CODE_DISABLE_CLAUDE_MDS: process.env.CLAUDE_CODE_DISABLE_CLAUDE_MDS ?? null,
        CLAUDE_CODE_MAX_RETRIES: process.env.CLAUDE_CODE_MAX_RETRIES ?? null,
        PATH: process.env.PATH ?? null,
        COPILOT_HOME: process.env.COPILOT_HOME ?? null,
        COPILOT_ALLOW_ALL: process.env.COPILOT_ALLOW_ALL ?? null,
    },
    stdin: [],
}

function record() {
    writeFileSync(scenario.record, JSON.stringify(seen))
}

function write(stream, data) {
    return new Promise((resolve) => stream.write(data, resolve))
}

// Exits now and leaves a child holding stdout and stderr to write them after, so the
// exit reliably comes before the last output, as it can by chance with a real CLI.
function exitLeaving({ out, err, exit, after = 50 }) {
    const late = `setTimeout(() => { process.stderr.write(${JSON.stringify(err ?? '')}); process.stdout.write(${JSON.stringify(out ?? '')}) }, ${after})`
    // Detached because on Windows libuv kills a process's children when it exits; cwd elsewhere
    // so the test's temp dir isn't locked against removal while the child lingers.
    spawn(process.execPath, ['-e', late], {
        stdio: ['ignore', 'inherit', 'inherit'],
        detached: true,
        cwd: os.tmpdir(),
    })
    process.exit(exit)
}

let queue = Promise.resolve()

function run(actions) {
    queue = queue.then(async () => {
        for (const action of actions) {
            if ('out' in action) await write(process.stdout, action.out)
            else if ('outBase64' in action)
                await write(process.stdout, Buffer.from(action.outBase64, 'base64'))
            else if ('err' in action) await write(process.stderr, action.err)
            else if ('pause' in action) await sleep(action.pause)
            else if ('exit' in action) process.exit(action.exit)
            else if ('kill' in action) process.kill(process.pid, action.kill)
            else if ('exitLeaving' in action) exitLeaving(action.exitLeaving)
        }
    })
}

record()
run(scenario.onStart ?? [])

let messages = 0
const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
    if (!line.trim()) return
    // rawStdin for `auth login`, whose stdin is a pasted code, not JSON.
    seen.stdin.push(scenario.rawStdin ? line : JSON.parse(line))
    record()
    run((scenario.onMessage ?? [])[messages++] ?? [])
})
lines.on('close', () => {
    seen.stdinClosed = true
    record()
    void queue.then(() => process.exit(0))
})
