// The GitHub Copilot provider, with CopilotSession and `copilot --version` faked. Guards
// what the provider owns rather than the wire format (copilotCli.test.ts): the one model
// it offers, the COPILOT_HOME and agent file each session gets and never outlives, the
// tools it refuses, error wording, detection.
import { mkdtemp, readdir, readFile, realpath, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
    CopilotCommand,
    CopilotSessionHandlers,
    CopilotSessionOptions,
} from '../../../../src/main/ai/copilotCli'
import type { AiSession, AiSessionHandlers } from '../../../../src/main/ai/provider'
import { aiProviderById, startAiSession } from '../../../../src/main/ai/providers'
import { copilotProvider, COPILOT_NOT_FOUND } from '../../../../src/main/ai/providers/copilot'
import { t, tm } from '../../../../src/i18n'

type FakeSession = {
    command: CopilotCommand
    options: CopilotSessionOptions
    handlers: CopilotSessionHandlers
}

const fake = vi.hoisted(() => ({
    copilot: null as CopilotCommand | null,
    sessions: [] as FakeSession[],
    spawnError: null as Error | null,
    version: null as { stdout: string } | Error | null,
    calls: [] as { command: string; args: string[]; env: unknown }[],
}))

vi.mock('../../../../src/main/ai/copilotCli', () => ({
    findCopilot: () => Promise.resolve(fake.copilot),
    CopilotSession: class {
        constructor(
            command: CopilotCommand,
            options: CopilotSessionOptions,
            readonly handlers: CopilotSessionHandlers,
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

vi.mock('node:child_process', async (importOriginal) => ({
    ...(await importOriginal<typeof import('node:child_process')>()),
    execFile: (
        command: string,
        args: string[],
        options: { env?: unknown },
        callback: (err: Error | null, out?: { stdout: string; stderr: string }) => void,
    ) => {
        fake.calls.push({ command, args, env: options.env })
        if (fake.version instanceof Error) callback(fake.version)
        else callback(null, { stdout: fake.version?.stdout ?? '', stderr: '' })
    },
}))

const COMMAND: CopilotCommand = { command: '/fake/copilot', prefixArgs: [], env: { PATH: '/x' } }

let scratch: string

beforeEach(async () => {
    fake.copilot = COMMAND
    fake.sessions.length = 0
    fake.spawnError = null
    fake.version = { stdout: 'GitHub Copilot CLI 1.0.121.\n' }
    fake.calls.length = 0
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

const OPTIONS = {
    model: 'auto',
    effort: 'high' as const,
    systemPrompt: 'Be brief.\n---\nStill the prompt.',
    feature: 'test',
}

async function start() {
    const h = handlers()
    const session = await copilotProvider.startSession(OPTIONS, h)
    const cli = fake.sessions.at(-1)!
    return { session, cli, handlers: h, workDir: path.dirname(cli.options.home) }
}

/** The session has closed, and with it gone, its directory too. */
async function removed(run: { session: AiSession; workDir: string }) {
    await run.session.closed
    expect(await exists(run.workDir)).toBe(false)
}

describe('registry', () => {
    it('is one of the providers', () => {
        expect(aiProviderById('copilot')).toBe(copilotProvider)
    })
})

describe('models', () => {
    // No listing command, and plans without model choice refuse all but Auto, which takes no effort.
    it('offers only Auto, limited and with no thinking level, as every default', async () => {
        expect(await copilotProvider.models()).toEqual([
            { id: 'auto', label: 'Auto', supportsEffort: false, limited: true },
        ])
        expect(copilotProvider.capabilities.effort).toBe(false)
        expect([
            copilotProvider.defaultModel,
            copilotProvider.smallModel,
            copilotProvider.writingModel,
        ]).toEqual(['auto', 'auto', 'auto'])
    })
})

describe('tools', () => {
    it('runs a web session on web_fetch alone, with an agent that lists no tools', async () => {
        const session = await copilotProvider.startSession({ ...OPTIONS, tools: 'web' }, handlers())
        const cli = fake.sessions.at(-1)!
        expect(cli.options.webFetch).toBe(true)
        const agent = await readFile(path.join(cli.options.home, 'agents', 'two-weeks.md'), 'utf8')
        expect(agent).not.toContain('tools:')
        session.stop()
        await session.closed
    })

    it('refuses a folder session before starting anything', async () => {
        await expect(
            startAiSession(copilotProvider, { ...OPTIONS, tools: { folder: scratch } }, handlers()),
        ).rejects.toMatchObject({
            name: 'AppError',
            message: "GitHub Copilot can't read the resume folder.",
        })
        expect(fake.sessions).toHaveLength(0)
    })
})

describe('startSession', () => {
    it('fails with the install hint when copilot is missing, leaving no directory', async () => {
        fake.copilot = null
        await expect(copilotProvider.startSession(OPTIONS, handlers())).rejects.toMatchObject({
            name: 'AppError',
            message: t(COPILOT_NOT_FOUND),
        })
        expect(fake.sessions).toHaveLength(0)
        expect(await readdir(scratch)).toEqual([])
    })

    it('runs the model with the agent, its own home and an empty cwd, in a fresh temp directory', async () => {
        const first = await start()
        const second = await start()
        expect(first.cli.command).toEqual(COMMAND)
        expect(first.cli.options).toEqual({
            model: 'auto',
            agent: 'two-weeks',
            home: path.join(first.workDir, 'home'),
            cwd: path.join(first.workDir, 'work'),
            webFetch: false,
        })
        expect(await readdir(first.cli.options.cwd)).toEqual([])
        expect(path.dirname(first.workDir)).toBe(scratch)
        expect(path.basename(first.workDir)).toMatch(/^two-weeks-ai-/)
        expect(second.workDir).not.toBe(first.workDir)
    })

    it('writes a tool-less agent whose body is the system prompt, and nothing else', async () => {
        const run = await start()
        expect((await readdir(run.workDir, { recursive: true })).sort()).toEqual(
            [
                'home',
                path.join('home', 'agents'),
                path.join('home', 'agents', 'two-weeks.md'),
                'work',
            ].sort(),
        )
        expect(
            await readFile(path.join(run.workDir, 'home', 'agents', 'two-weeks.md'), 'utf8'),
        ).toBe(
            [
                '---',
                'name: two-weeks',
                'description: A conversation with no tools.',
                'tools: []',
                '---',
                'Be brief.',
                '---',
                'Still the prompt.',
                '',
            ].join('\n'),
        )
    })

    it('removes the directory when the session is stopped, and still reports the exit', async () => {
        const run = await start()
        run.session.stop()
        await removed(run)
        expect(run.handlers.exits).toEqual([null])
    })

    it('removes the directory when copilot dies', async () => {
        const run = await start()
        run.cli.handlers.onExit('The Copilot CLI exited unexpectedly (code 1).')
        await removed(run)
        expect(run.handlers.exits).toEqual(['The Copilot CLI exited unexpectedly (code 1).'])
    })

    it('removes the directory and rethrows when copilot cannot spawn', async () => {
        fake.spawnError = new Error('spawn EINVAL')
        await expect(start()).rejects.toThrow('spawn EINVAL')
        expect(await readdir(scratch)).toEqual([])
    })
})

describe('describeError', () => {
    const SIGN_IN =
        "The GitHub Copilot CLI isn't signed in, or its login has expired. Run `copilot login` " +
        'in a terminal, then try again.'

    it.each([
        ['not logged in', 'Not logged in. Run `copilot login`.'],
        ['not signed in', 'You are not signed in.'],
        ['unauthorized', 'Request failed: Unauthorized'],
        ['an authentication failure', 'Authentication required'],
        ['a bare 401', 'request failed with status 401'],
        ['bad credentials', 'No valid credentials found'],
    ])('asks the user to sign in for %s, ending with the way to retry', (_name, message) => {
        expect(tm(copilotProvider.describeError(message, 'tryAgain'))).toBe(SIGN_IN)
    })

    it('words the sign-in hint for each way to retry', () => {
        expect(tm(copilotProvider.describeError('Not logged in', 'startOver'))).toMatch(
            /then end this interview and start over\.$/,
        )
    })

    it("keeps the app's own wording of an exit that isn't about signing in", () => {
        const worded = {
            key: 'errors.ai.copilotCli.cantStart',
            params: { detail: 'ENOENT' },
        } as const
        expect(tm(copilotProvider.describeError('spawn ENOENT', 'tryAgain', worded))).toBe(
            'Could not start the GitHub Copilot CLI: ENOENT',
        )
    })

    it('shows any other message as it came', () => {
        expect(tm(copilotProvider.describeError('Rate limit exceeded', 'tryAgain'))).toBe(
            'Rate limit exceeded',
        )
    })

    it('says so plainly when the error has no message', () => {
        expect(tm(copilotProvider.describeError(null, 'tryAgain'))).toBe(
            'The model returned an error.',
        )
    })
})

describe('detect', () => {
    it('is not installed when copilot is missing, without running anything', async () => {
        fake.copilot = null
        expect(await copilotProvider.detect()).toEqual({ installed: false, version: null })
        expect(fake.calls).toEqual([])
    })

    it('reads the version from --version, with the PATH findCopilot chose', async () => {
        fake.copilot = {
            command: '/usr/bin/node',
            prefixArgs: ['/x/npm-loader.js'],
            env: { PATH: '/nvm' },
        }
        expect(await copilotProvider.detect()).toEqual({ installed: true, version: '1.0.121' })
        expect(fake.calls).toEqual([
            {
                command: '/usr/bin/node',
                args: ['/x/npm-loader.js', '--version'],
                env: { PATH: '/nvm' },
            },
        ])
    })

    it('is installed with no version when --version fails or names none', async () => {
        fake.version = new Error('timed out')
        expect(await copilotProvider.detect()).toEqual({ installed: true, version: null })
        fake.version = { stdout: 'GitHub Copilot CLI\n' }
        expect(await copilotProvider.detect()).toEqual({ installed: true, version: null })
    })
})
