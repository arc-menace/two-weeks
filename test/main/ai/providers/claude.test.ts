// The Claude Code provider, with ClaudeSession and the `--version` call faked.
// Guards what the provider owns rather than the CLI's wire format (claudeCli.test.ts):
// the not-installed error, the scratch directory and prompt file each session
// gets and never outlives, the error wording users see, and detection.
import { mkdtemp, readdir, readFile, realpath, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
    ClaudeCommand,
    ClaudeSessionHandlers,
    ClaudeSessionOptions,
} from '../../../../src/main/ai/claudeCli'
import type { AiSession, AiSessionHandlers } from '../../../../src/main/ai/provider'
import { CLAUDE_NOT_FOUND, claudeProvider } from '../../../../src/main/ai/providers/claude'
import { t, tm } from '../../../../src/i18n'

type FakeSession = {
    command: ClaudeCommand
    options: ClaudeSessionOptions
    handlers: ClaudeSessionHandlers
}

const fake = vi.hoisted(() => ({
    claude: null as ClaudeCommand | null,
    sessions: [] as FakeSession[],
    spawnError: null as Error | null,
    version: { stdout: '', error: null as Error | null },
    versionCalls: [] as { command: string; args: string[]; env: unknown }[],
}))

vi.mock('../../../../src/main/ai/claudeCli', () => ({
    findClaude: () => fake.claude,
    ClaudeSession: class {
        constructor(
            command: ClaudeCommand,
            options: ClaudeSessionOptions,
            readonly handlers: ClaudeSessionHandlers,
        ) {
            if (fake.spawnError) throw fake.spawnError
            fake.sessions.push({ command, options, handlers })
        }
        send() {}
        stop() {
            this.handlers.onExit(null)
        }
    },
}))

// The real execFile promisifies to { stdout, stderr }; a plain callback mock
// resolving with that object gives the provider the same shape.
vi.mock('node:child_process', async (importOriginal) => ({
    ...(await importOriginal<typeof import('node:child_process')>()),
    execFile: (
        command: string,
        args: string[],
        options: { env?: unknown },
        callback: (err: Error | null, out?: { stdout: string; stderr: string }) => void,
    ) => {
        fake.versionCalls.push({ command, args, env: options.env })
        if (fake.version.error) callback(fake.version.error)
        else callback(null, { stdout: fake.version.stdout, stderr: '' })
    },
}))

const COMMAND: ClaudeCommand = { command: '/fake/claude', prefixArgs: [], env: process.env }
const OPTIONS = {
    model: 'claude-opus-5-5',
    effort: 'max' as const,
    systemPrompt: 'Be brief.',
    feature: 'test',
}

let scratch: string

beforeEach(async () => {
    fake.claude = COMMAND
    fake.sessions.length = 0
    fake.spawnError = null
    fake.version = { stdout: '', error: null }
    fake.versionCalls.length = 0
    scratch = await realpath(await mkdtemp(path.join(os.tmpdir(), 'two-weeks-provider-test-')))
    for (const name of ['TMPDIR', 'TMP', 'TEMP']) vi.stubEnv(name, scratch)
})

afterEach(async () => {
    vi.unstubAllEnvs()
    await rm(scratch, { recursive: true, force: true })
})

const exists = (target: string) =>
    stat(target).then(
        () => true,
        () => false,
    )

/** The session has closed, and with it gone, its directory too. */
async function removed(run: { session: AiSession; workDir: string }) {
    await run.session.closed
    expect(await exists(run.workDir)).toBe(false)
}

function handlers(): AiSessionHandlers & { exits: (string | null)[] } {
    const exits: (string | null)[] = []
    return {
        exits,
        onTextDelta: () => {},
        onAssistantText: () => {},
        onTurnEnd: () => {},
        onExit: (error) => exits.push(error),
    }
}

async function start() {
    const h = handlers()
    const session = await claudeProvider.startSession(OPTIONS, h)
    const cli = fake.sessions.at(-1)!
    return { session, cli, handlers: h, workDir: cli.options.cwd }
}

describe('startSession', () => {
    it('fails with the install hint when there is no CLI, leaving no directory', async () => {
        fake.claude = null
        await expect(claudeProvider.startSession(OPTIONS, handlers())).rejects.toMatchObject({
            name: 'AppError',
            message: t(CLAUDE_NOT_FOUND),
        })
        expect(fake.sessions).toHaveLength(0)
        expect(await readdir(scratch)).toEqual([])
    })

    it('passes the model, effort and a prompt file, in a fresh directory under the temp dir', async () => {
        const first = await start()
        const second = await start()

        expect(first.cli.command).toEqual(COMMAND)
        expect(first.cli.options).toMatchObject({ model: 'claude-opus-5-5', effort: 'max' })
        expect(path.dirname(first.workDir)).toBe(scratch)
        expect(path.basename(first.workDir)).toMatch(/^two-weeks-ai-/)
        expect(second.workDir).not.toBe(first.workDir)
        expect(path.dirname(first.cli.options.systemPromptFile)).toBe(first.workDir)
        expect(await readFile(first.cli.options.systemPromptFile, 'utf8')).toBe('Be brief.\n')
        expect(await readdir(first.workDir)).toEqual(['system-prompt.md'])
    })

    // The CLI only holds its file tools to its cwd, so the folder must be the cwd (sc-290).
    it('with folder tools, runs in that folder with read tools, keeping the prompt file in its own', async () => {
        const h = handlers()
        await claudeProvider.startSession({ ...OPTIONS, tools: { folder: '/resumes' } }, h)
        const { options } = fake.sessions.at(-1)!
        expect(options).toMatchObject({ cwd: '/resumes', readTools: true, webTools: false })
        expect(path.dirname(path.dirname(options.systemPromptFile))).toBe(scratch)
    })

    it('without folder tools, gets none', async () => {
        const run = await start()
        expect(run.cli.options).toMatchObject({ readTools: false, webTools: false })
    })

    it('removes the directory when the session is stopped, and still reports the exit', async () => {
        const run = await start()
        run.session.stop()
        await removed(run)
        expect(run.handlers.exits).toEqual([null])
    })

    it('removes the directory when the CLI dies', async () => {
        const run = await start()
        run.cli.handlers.onExit('The Claude CLI exited unexpectedly (code 1).')
        await removed(run)
        expect(run.handlers.exits).toEqual(['The Claude CLI exited unexpectedly (code 1).'])
    })

    it('removes the directory when the CLI exits of its own accord', async () => {
        const run = await start()
        run.cli.handlers.onExit(null)
        await removed(run)
    })

    it('keeps the directory through a turn that ends in an error', async () => {
        const run = await start()
        run.cli.handlers.onTurnEnd({ isError: true, message: 'API Error: Overloaded', usage: null })
        expect(await exists(run.workDir)).toBe(true)
    })

    it('removes the directory and rethrows when the CLI cannot spawn', async () => {
        fake.spawnError = new Error('spawn EINVAL')
        await expect(claudeProvider.startSession(OPTIONS, handlers())).rejects.toThrow(
            'spawn EINVAL',
        )
        expect(await readdir(scratch)).toEqual([])
    })
})

describe('describeError', () => {
    const SIGN_IN =
        "Claude Code isn't signed in, or its login has expired. Sign in from Settings > AI, " +
        'then try again.'

    it.each([
        ['authentication_error', 'API Error: 401 {"type":"authentication_error"}'],
        ['a bare 401', 'Request failed with status 401'],
        ['a /login hint', 'Please run /login'],
        [
            'an exit with a /login hint',
            'The Claude CLI exited unexpectedly (code 1): Please run /login',
        ],
        ['not logged in', 'Not logged in. Run claude to sign in.'],
        [
            'an expired OAuth login',
            'Failed to authenticate: OAuth session expired and could not be refreshed',
        ],
        ['an invalid key', 'Invalid API key - fix external API key'],
    ])('asks the user to sign in for %s, ending with the way to retry', (_name, message) => {
        expect(tm(claudeProvider.describeError(message, 'tryAgain'))).toBe(SIGN_IN)
        // The same errors are the ones a chat offers its sign-in card for (sc-391).
        expect(claudeProvider.isSignInError!(message)).toBe(true)
    })

    it('does not mistake other numbers for a 401', () => {
        expect(tm(claudeProvider.describeError('Request 14010 timed out', 'tryAgain'))).toBe(
            'Request 14010 timed out',
        )
        expect(claudeProvider.isSignInError!('Request 14010 timed out')).toBe(false)
    })

    it('shows an API error with a friendlier prefix', () => {
        expect(tm(claudeProvider.describeError('API Error: Overloaded', 'tryAgain'))).toBe(
            'Claude API error: Overloaded',
        )
    })

    it('shows any other message as it came', () => {
        expect(tm(claudeProvider.describeError('Something odd happened', 'tryAgain'))).toBe(
            'Something odd happened',
        )
    })

    it('says so plainly when the error has no message', () => {
        expect(tm(claudeProvider.describeError(null, 'tryAgain'))).toBe(
            'The model returned an error.',
        )
    })

    it("uses the app's own wording of an exit unless signing in would fix it", () => {
        const worded = {
            key: 'errors.ai.cliExit.code',
            params: { cli: 'Claude', code: 1 },
        } as const
        const crashed = 'The Claude CLI exited unexpectedly (code 1).'
        expect(claudeProvider.describeError(crashed, 'tryAgain', worded)).toEqual(worded)
        expect(
            tm(claudeProvider.describeError(`${crashed} Please run /login`, 'tryAgain', worded)),
        ).toBe(SIGN_IN)
    })
})

describe('detect', () => {
    it('is not installed when there is no CLI, without running anything', async () => {
        fake.claude = null
        expect(await claudeProvider.detect()).toEqual({ installed: false, version: null })
        expect(fake.versionCalls).toEqual([])
    })

    it('reads the version from --version', async () => {
        fake.claude = { ...COMMAND, command: '/usr/bin/node', prefixArgs: ['/x/cli.js'] }
        fake.version.stdout = '2.1.4 (Claude Code)\n'
        expect(await claudeProvider.detect()).toEqual({ installed: true, version: '2.1.4' })
        expect(fake.versionCalls).toEqual([
            { command: '/usr/bin/node', args: ['/x/cli.js', '--version'], env: process.env },
        ])
    })

    it('runs --version with the PATH findClaude chose', async () => {
        const env = { PATH: '/opt/homebrew/bin:/usr/bin' }
        fake.claude = { ...COMMAND, env }
        await claudeProvider.detect()
        expect(fake.versionCalls[0]?.env).toBe(env)
    })

    it('is installed with no version when --version fails', async () => {
        fake.version.error = new Error('timed out')
        expect(await claudeProvider.detect()).toEqual({ installed: true, version: null })
    })
})

describe('models', () => {
    it('includes the default and small models, each once', async () => {
        const ids = (await claudeProvider.models()).map((m) => m.id)
        expect(ids).toContain(claudeProvider.defaultModel)
        expect(ids).toContain(claudeProvider.smallModel)
        expect(new Set(ids).size).toBe(ids.length)
    })

    it('hands out a copy the caller cannot change', async () => {
        const first = await claudeProvider.models()
        first[0]!.label = 'changed'
        first.pop()
        const again = await claudeProvider.models()
        expect(again).toHaveLength(first.length + 1)
        expect(again[0]!.label).not.toBe('changed')
    })
})
