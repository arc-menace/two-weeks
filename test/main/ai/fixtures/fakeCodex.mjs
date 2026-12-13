// Stand-in for `codex app-server` in codexCli.test.ts. Answers JSON-RPC requests per the scenario at
// $FAKE_CODEX_SCENARIO: { record, results?: { [method]: result }, errors?: { [method]: { code, message } },
//   turns?: Action[][] (one list per turn/start, run after its response),
//   after?: { [method]: Action[] } (run after that method's response) }
// Action = { notify: method, params } | { raw: line } | { request: { id, method, params } }
//   | { pause: ms } | { exit: code }
// Records argv, cwd, every line it reads and when each turn started. Stays alive until stdin closes or it is killed.
import { readFileSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { setTimeout as sleep } from 'node:timers/promises'

const scenario = JSON.parse(readFileSync(process.env.FAKE_CODEX_SCENARIO, 'utf8'))

const DEFAULTS = {
    initialize: { userAgent: 'fake-codex' },
    'account/read': { account: { type: 'chatgpt', planType: 'plus' }, requiresOpenaiAuth: true },
    'thread/start': { thread: { id: 'thr_1' } },
    'model/list': { data: [], nextCursor: null },
    'account/login/start': {
        type: 'chatgpt',
        loginId: 'login_1',
        authUrl: 'https://auth.openai.com/oauth/authorize?state=abc',
    },
    'account/login/cancel': { status: 'canceled' },
}

// turnStartsAfter: how many turns had completed when each turn/start arrived.
const seen = { argv: process.argv.slice(2), cwd: process.cwd(), stdin: [], turnStartsAfter: [] }
let completedTurns = 0
const record = () => writeFileSync(scenario.record, JSON.stringify(seen))

const write = (message) =>
    new Promise((resolve) => process.stdout.write(JSON.stringify(message) + '\n', resolve))

let queue = Promise.resolve()
const run = (actions) => {
    queue = queue.then(async () => {
        for (const action of actions) {
            if ('notify' in action) {
                await write({ method: action.notify, params: action.params })
                if (action.notify === 'turn/completed') completedTurns++
            } else if ('raw' in action)
                await new Promise((resolve) => process.stdout.write(action.raw + '\n', resolve))
            else if ('request' in action) await write(action.request)
            else if ('pause' in action) await sleep(action.pause)
            else if ('exit' in action) process.exit(action.exit)
        }
    })
}

let turns = 0
record()
const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
    if (!line.trim()) return
    const message = JSON.parse(line)
    seen.stdin.push(message)
    record()
    const { id, method } = message
    if (id === undefined || method === undefined) return
    const error = scenario.errors?.[method]
    if (error) return run([{ raw: JSON.stringify({ id, error }) }])
    if (method === 'turn/start') {
        const n = turns++
        seen.turnStartsAfter.push(completedTurns)
        record()
        run([{ raw: JSON.stringify({ id, result: { turn: { id: `turn_${n + 1}` } } }) }])
        return run(scenario.turns?.[n] ?? [])
    }
    const results = scenario.results ?? {}
    const result = method in results ? results[method] : (DEFAULTS[method] ?? {})
    run([{ raw: JSON.stringify({ id, result }) }])
    if (scenario.after?.[method]) run(scenario.after[method])
})
lines.on('close', () => void queue.then(() => process.exit(0)))
