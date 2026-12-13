// Claude Code's sign-in status and background login (sc-391), run against the fake CLI
// (fixtures/fakeClaude.mjs) so the real `claude` and the user's own sign-in are never touched.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { claudeSignedIn, startClaudeSignIn } from '../../../src/main/ai/claudeAuth'
import type { ClaudeCommand } from '../../../src/main/ai/claudeCli'
import { pathKey } from '../../../src/main/ai/cliCommand'
import type { AiSignIn } from '../../../src/main/ai/provider'

const FIXTURE = fileURLToPath(new URL('./fixtures/fakeClaude.mjs', import.meta.url))
const FAKE: ClaudeCommand = { command: process.execPath, prefixArgs: [FIXTURE], env: process.env }

type Action = { out: string } | { err: string } | { pause: number } | { exit: number }
type Scenario = { onStart?: Action[]; onMessage?: Action[][] }

const URL_LINE = 'https://claude.com/cai/oauth/authorize?code=true&state=abc'
const PROMPT = [
    { out: 'Opening browser to sign in…\n' },
    { out: `If the browser didn't open, visit: ${URL_LINE}\n` },
    { out: 'Paste code here if prompted > ' },
]

let tempRoot: string
let recordFile: string
let signIns: AiSignIn[] = []

beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-auth-'))
    recordFile = path.join(tempRoot, 'seen.json')
})

afterEach(async () => {
    for (const signIn of signIns) {
        signIn.cancel()
        await signIn.done.catch(() => {})
    }
    signIns = []
    vi.unstubAllEnvs()
    await rm(tempRoot, { recursive: true, force: true })
})

async function useScenario(scenario: Scenario) {
    const file = path.join(tempRoot, 'scenario.json')
    await writeFile(file, JSON.stringify({ ...scenario, record: recordFile, rawStdin: true }))
    vi.stubEnv('FAKE_CLAUDE_SCENARIO', file)
}

type Seen = { argv: string[]; stdin: string[]; env: { PATH: string | null } }

async function seen(): Promise<Seen> {
    return JSON.parse(await readFile(recordFile, 'utf8')) as Seen
}

/** FAKE with the PATH findClaude would hand it; built after the scenario is stubbed in. */
function withPath(value: string): ClaudeCommand {
    return { ...FAKE, env: { ...process.env, [pathKey()]: value } }
}

async function login(scenario: Scenario) {
    await useScenario(scenario)
    const signIn = startClaudeSignIn(FAKE)
    signIns.push(signIn)
    return signIn
}

describe('claudeSignedIn', () => {
    it('is true when the CLI reports loggedIn', async () => {
        await useScenario({ onStart: [{ out: '{"loggedIn": true}\n' }, { exit: 0 }] })
        expect(await claudeSignedIn(FAKE)).toBe(true)
        expect((await seen()).argv).toEqual(['auth', 'status', '--json'])
    })

    it('is false when signed out, which exits 1 with the same JSON', async () => {
        await useScenario({ onStart: [{ out: '{"loggedIn": false}\n' }, { exit: 1 }] })
        expect(await claudeSignedIn(FAKE)).toBe(false)
    })

    it('is null when the answer cannot be read', async () => {
        await useScenario({ onStart: [{ out: 'not json\n' }, { exit: 0 }] })
        expect(await claudeSignedIn(FAKE)).toBeNull()
    })

    it("runs with the command's PATH", async () => {
        await useScenario({ onStart: [{ out: '{"loggedIn": true}\n' }, { exit: 0 }] })
        expect(await claudeSignedIn(withPath('from-findClaude'))).toBe(true)
        expect((await seen()).env.PATH).toBe('from-findClaude')
    })

    it('is null when the CLI cannot start', async () => {
        const missing = { ...FAKE, command: path.join(tempRoot, 'no-such-claude'), prefixArgs: [] }
        expect(await claudeSignedIn(missing)).toBeNull()
    })
})

describe('startClaudeSignIn', () => {
    it('runs auth login and resolves the url the CLI prints', async () => {
        const signIn = await login({ onStart: PROMPT })
        expect(await signIn.url).toBe(URL_LINE)
        expect((await seen()).argv).toEqual(['auth', 'login'])
    })

    it("runs login with the command's PATH", async () => {
        await useScenario({ onStart: [...PROMPT, { exit: 0 }] })
        const signIn = startClaudeSignIn(withPath('from-findClaude'))
        signIns.push(signIn)
        await signIn.done
        expect((await seen()).env.PATH).toBe('from-findClaude')
    })

    it('resolves the url as null when the CLI exits without one', async () => {
        const signIn = await login({ onStart: [{ out: 'Something else\n' }, { exit: 1 }] })
        expect(await signIn.url).toBeNull()
        await expect(signIn.done).rejects.toThrow('Something else')
    })

    it('writes a pasted code to stdin, trimmed, and finishes when the CLI exits 0', async () => {
        const signIn = await login({ onStart: PROMPT, onMessage: [[{ exit: 0 }]] })
        await signIn.url
        signIn.sendCode('  abc#def \n')
        await expect(signIn.done).resolves.toBeUndefined()
        expect((await seen()).stdin).toEqual(['abc#def'])
    })

    it('finishes without a code when the browser signs the CLI in', async () => {
        const signIn = await login({ onStart: [...PROMPT, { pause: 50 }, { exit: 0 }] })
        await expect(signIn.done).resolves.toBeUndefined()
    })

    it('says a rejected code did not work', async () => {
        const signIn = await login({
            onStart: PROMPT,
            onMessage: [
                [{ out: 'Login failed: Request failed with status code 400\n' }, { exit: 1 }],
            ],
        })
        await signIn.url
        signIn.sendCode('wrong#code')
        await expect(signIn.done).rejects.toThrow(
            "That code didn't work. Sign in again and paste the new code.",
        )
    })

    it("gives the CLI's last line for any other failure", async () => {
        const signIn = await login({
            onStart: [...PROMPT, { err: 'Login failed: network down\n' }, { exit: 1 }],
        })
        await expect(signIn.done).rejects.toThrow('Login failed: network down')
    })

    it('cancel stops the CLI and rejects', async () => {
        const signIn = await login({ onStart: PROMPT })
        await signIn.url
        signIn.cancel()
        await expect(signIn.done).rejects.toThrow('Sign-in cancelled.')
    })
})
