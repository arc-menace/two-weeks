// The Antigravity provider, with AgySession and the agy calls (`models`,
// `--version`) faked. Guards what the provider owns rather than the wire format
// (agyCli.test.ts): folding the model listing, picking an id from the effort,
// the agent file each session gets and never outlives, error wording, detection.
import { mkdtemp, readdir, readFile, realpath, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
    AgyCommand,
    AgySessionHandlers,
    AgySessionOptions,
} from '../../../../src/main/ai/agyCli'
import type {
    AiSession,
    AiSessionHandlers,
    AiSessionOptions,
} from '../../../../src/main/ai/provider'
import type { DeviceSettings } from '../../../../src/models'
import type { AiEffort } from '../../../../src/shared/ai'
import { taskModelId } from '../../../../src/shared/aiTaskSettings'
import { t, tm } from '../../../../src/i18n'

type FakeSession = { command: AgyCommand; options: AgySessionOptions; handlers: AgySessionHandlers }

const fake = vi.hoisted(() => ({
    agy: null as AgyCommand | null,
    sessions: [] as FakeSession[],
    spawnError: null as Error | null,
    out: new Map<string, { stdout: string } | Error>(),
    calls: [] as { command: string; args: string[] }[],
}))

vi.mock('../../../../src/main/ai/agyCli', () => ({
    findAgy: () => fake.agy,
    AgySession: class {
        constructor(
            command: AgyCommand,
            options: AgySessionOptions,
            readonly handlers: AgySessionHandlers,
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
        _options: unknown,
        callback: (err: Error | null, out?: { stdout: string; stderr: string }) => void,
    ) => {
        fake.calls.push({ command, args })
        const out = fake.out.get(args.at(-1)!) ?? new Error('no fake output')
        if (out instanceof Error) callback(out)
        else callback(null, { stdout: out.stdout, stderr: '' })
    },
}))

const COMMAND: AgyCommand = { command: '/fake/agy', prefixArgs: [] }

// Shaped like real `agy models` output: tab-separated, CRLF on Windows.
const LISTING = [
    'Fetching available models...',
    'gemini-3.8-flash-high\tGemini 3.8 Flash (High)',
    'gemini-3.8-flash-medium\tGemini 3.8 Flash (Medium)',
    'gemini-3.8-flash-low\tGemini 3.8 Flash (Low)',
    'claude-sonnet-4-6\tClaude Sonnet 4.6 (Thinking)',
    'gpt-oss-120b-medium\tGPT-OSS 120B (Medium)',
    '',
].join('\r\n')

// A later list, which no longer has the app's preferred default.
const NEW_LISTING = [
    'gemini-4-hydrogen-high\tGemini 4 Hydrogen (High)',
    'gemini-4-hydrogen-xhigh\tGemini 4 Hydrogen (XHigh)',
    'gemini-4-hydrogen-medium\tGemini 4 Hydrogen (Medium)',
    'gemini-4-hydrogen-low\tGemini 4 Hydrogen (Low)',
    '',
].join('\r\n')

let scratch: string

/** The provider fresh, so its once-per-run model cache starts empty. */
async function load() {
    vi.resetModules()
    return await import('../../../../src/main/ai/providers/antigravity')
}

beforeEach(async () => {
    fake.agy = COMMAND
    fake.sessions.length = 0
    fake.spawnError = null
    fake.out.clear()
    fake.out.set('models', { stdout: LISTING })
    fake.out.set('--version', { stdout: '1.4.10\n' })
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

describe('models', () => {
    it('folds the thinking levels of a model into one, and keeps the rest as listed', async () => {
        const { antigravityProvider } = await load()
        expect(await antigravityProvider.models()).toEqual([
            {
                id: 'gemini-3.8-flash',
                label: 'Gemini 3.8 Flash',
                supportsEffort: true,
                variantIds: [
                    'gemini-3.8-flash-high',
                    'gemini-3.8-flash-medium',
                    'gemini-3.8-flash-low',
                ],
            },
            {
                id: 'claude-sonnet-4-6',
                label: 'Claude Sonnet 4.6 (Thinking)',
                supportsEffort: false,
            },
            // Only one level listed, so it is a model of its own.
            { id: 'gpt-oss-120b-medium', label: 'GPT-OSS 120B (Medium)', supportsEffort: false },
        ])
        expect(fake.calls).toEqual([{ command: '/fake/agy', args: ['models'] }])
    })

    it('folds XHigh in with the other levels', async () => {
        fake.out.set('models', { stdout: NEW_LISTING })
        const { antigravityProvider } = await load()
        const models = await antigravityProvider.models()
        expect(models).toHaveLength(1)
        expect(models[0]).toMatchObject({
            id: 'gemini-4-hydrogen',
            label: 'Gemini 4 Hydrogen',
            supportsEffort: true,
        })
    })

    it('asks agy once per run', async () => {
        const { antigravityProvider } = await load()
        await antigravityProvider.models()
        await antigravityProvider.models()
        expect(fake.calls.filter((c) => c.args.includes('models'))).toHaveLength(1)
    })

    it('reports a failed listing rather than guessing, and asks again next time', async () => {
        fake.out.set('models', new Error('timed out'))
        const { antigravityProvider } = await load()
        await expect(antigravityProvider.models()).rejects.toMatchObject({
            name: 'AppError',
            message: "Couldn't list Antigravity's models.",
        })

        fake.out.set('models', { stdout: 'new-model\tNew Model\n' })
        expect(await antigravityProvider.models()).toEqual([
            { id: 'new-model', label: 'New Model', supportsEffort: false },
        ])
    })

    it('reports a listing with no models in it as a failure', async () => {
        fake.out.set('models', { stdout: 'Fetching available models...\n' })
        const { antigravityProvider, AGY_MODELS_FAILED } = await load()
        await expect(antigravityProvider.models()).rejects.toThrow(t(AGY_MODELS_FAILED))
    })

    it('says the CLI is missing without running anything when agy is not installed', async () => {
        fake.agy = null
        const { antigravityProvider, AGY_NOT_FOUND } = await load()
        await expect(antigravityProvider.models()).rejects.toThrow(t(AGY_NOT_FOUND))
        expect(fake.calls).toEqual([])
    })
})

describe('default models', () => {
    type Provider = Awaited<ReturnType<typeof load>>['antigravityProvider']
    const tiers = (p: Provider) => [p.defaultModel, p.smallModel, p.writingModel]
    const all = (id: string) => [id, id, id]

    it('keeps the preferred model while agy lists it, wherever it is in the list', async () => {
        fake.out.set('models', { stdout: NEW_LISTING + LISTING })
        const { antigravityProvider } = await load()
        await antigravityProvider.models()
        expect(tiers(antigravityProvider)).toEqual(all('gemini-3.8-flash'))
    })

    it("takes agy's first model when the preferred one is gone", async () => {
        fake.out.set('models', { stdout: NEW_LISTING })
        const { antigravityProvider } = await load()
        await antigravityProvider.models()
        expect(tiers(antigravityProvider)).toEqual(all('gemini-4-hydrogen'))
    })

    it('names the preferred model when the list cannot be read', async () => {
        fake.out.set('models', new Error('timed out'))
        const { antigravityProvider } = await load()
        await expect(antigravityProvider.models()).rejects.toThrow()
        expect(tiers(antigravityProvider)).toEqual(all('gemini-3.8-flash'))
    })

    // Nothing saved is both a fresh setup and a provider switch, which clears every model.
    it.each([
        ['nothing saved', null, 'low', 'gemini-5-other-low'],
        ['the old default saved', 'gemini-3.8-flash', 'high', 'gemini-5-other-high'],
        ['XHigh saved as its own model', 'gemini-4-hydrogen-xhigh', 'low', 'gemini-4-hydrogen-low'],
    ] as const)('runs a listed model with %s', async (_name, saved, effort, ran) => {
        const first = 'gemini-5-other-high\tOther (High)\r\ngemini-5-other-low\tOther (Low)\r\n'
        fake.out.set('models', { stdout: first + NEW_LISTING })
        const { antigravityProvider } = await load()
        const models = await antigravityProvider.models()
        const device = { aiModel: saved } as DeviceSettings
        const model = taskModelId('resume-import', device, models, antigravityProvider)
        const session = await antigravityProvider.startSession(
            { model, effort, systemPrompt: 'x', feature: 'test' },
            handlers(),
        )
        expect(fake.sessions.at(-1)!.options.model).toBe(ran)
        session.stop()
        await session.closed
    })
})

describe('concreteModel', () => {
    const levels = (variants: Record<string, string>) => ({
        id: 'g',
        label: 'G',
        supportsEffort: true,
        variants,
    })
    const all = levels({ low: 'g-low', medium: 'g-medium', high: 'g-high', xhigh: 'g-xhigh' })

    it.each([
        ['low', 'g-low'],
        ['medium', 'g-medium'],
        ['high', 'g-high'],
        ['max', 'g-xhigh'],
    ] as [AiEffort, string][])('runs %s thinking as %s', async (effort, id) => {
        const { concreteModel } = await load()
        expect(concreteModel(all, effort)).toBe(id)
    })

    it('picks the nearest level a model has, the lower on a tie', async () => {
        const { concreteModel } = await load()
        const ends = levels({ low: 'g-low', high: 'g-high' })
        expect(concreteModel(ends, 'medium')).toBe('g-low')
        expect(concreteModel(levels({ low: 'g-low', medium: 'g-medium' }), 'max')).toBe('g-medium')
        expect(concreteModel(levels({ medium: 'g-medium', high: 'g-high' }), 'max')).toBe('g-high')
        expect(concreteModel(levels({ medium: 'g-medium', high: 'g-high' }), 'low')).toBe(
            'g-medium',
        )
    })

    it('runs a model without levels as itself', async () => {
        const { concreteModel } = await load()
        const plain = { id: 'claude-sonnet-4-6', label: 'S', supportsEffort: false, variants: {} }
        expect(concreteModel(plain, 'max')).toBe('claude-sonnet-4-6')
    })
})

describe('startSession', () => {
    async function start(
        model = 'gemini-3.8-flash',
        effort: AiEffort = 'medium',
        tools?: AiSessionOptions['tools'],
    ) {
        const { antigravityProvider } = await load()
        const h = handlers()
        const session = await antigravityProvider.startSession(
            {
                model,
                effort,
                systemPrompt: 'Be brief.\n---\nStill the prompt.',
                feature: 'test',
                tools,
            },
            h,
        )
        const cli = fake.sessions.at(-1)!
        return { session, cli, handlers: h, workDir: cli.options.cwd }
    }

    it('fails with the install hint when agy is missing, leaving no directory', async () => {
        fake.agy = null
        const { antigravityProvider, AGY_NOT_FOUND } = await load()
        await expect(
            antigravityProvider.startSession(
                { model: 'gemini-3.8-flash', effort: 'low', systemPrompt: 'x', feature: 'test' },
                handlers(),
            ),
        ).rejects.toMatchObject({ name: 'AppError', message: t(AGY_NOT_FOUND) })
        expect(fake.sessions).toHaveLength(0)
        expect(await readdir(scratch)).toEqual([])
    })

    it('rejects a model agy does not list, leaving no directory', async () => {
        await expect(start('not-a-model')).rejects.toMatchObject({
            name: 'AppError',
            message: 'Unknown model.',
        })
        expect(await readdir(scratch)).toEqual([])
    })

    it('runs the level the effort picks, with the agent, in a fresh temp directory', async () => {
        const first = await start('gemini-3.8-flash', 'high')
        const second = await start('claude-sonnet-4-6', 'high')

        expect(first.cli.command).toEqual(COMMAND)
        expect(first.cli.options).toMatchObject({
            model: 'gemini-3.8-flash-high',
            agent: 'two-weeks',
        })
        expect(second.cli.options.model).toBe('claude-sonnet-4-6')
        expect(path.dirname(first.workDir)).toBe(scratch)
        expect(path.basename(first.workDir)).toMatch(/^two-weeks-ai-/)
        expect(second.workDir).not.toBe(first.workDir)
    })

    it('writes a tool-less agent whose body is the system prompt, and nothing else', async () => {
        const run = await start()
        expect(await readdir(run.workDir, { recursive: true })).toEqual([
            '.agents',
            path.join('.agents', 'agents'),
            path.join('.agents', 'agents', 'two-weeks.md'),
        ])
        expect(
            await readFile(path.join(run.workDir, '.agents', 'agents', 'two-weeks.md'), 'utf8'),
        ).toBe(
            [
                '---',
                'name: two-weeks',
                'description: A conversation with no tools.',
                'tools: []',
                'subagent: false',
                '---',
                'Be brief.',
                '---',
                'Still the prompt.',
                '',
            ].join('\n'),
        )
    })

    const agentHeader = async (run: { workDir: string }) =>
        (await readFile(path.join(run.workDir, '.agents', 'agents', 'two-weeks.md'), 'utf8'))
            .split('\n')
            .slice(0, 6)

    it('gives a web session an agent with only web search', async () => {
        const { antigravityProvider } = await load()
        expect(antigravityProvider.capabilities.webTools).toBe(true)
        expect(await agentHeader(await start('gemini-3.8-flash', 'medium', 'web'))).toEqual([
            '---',
            'name: two-weeks',
            'description: A conversation with web search only.',
            'tools: [search_web]',
            'subagent: false',
            '---',
        ])
    })

    it("keeps a 'none' session tool-less", async () => {
        const header = await agentHeader(await start('gemini-3.8-flash', 'medium', 'none'))
        expect(header[3]).toBe('tools: []')
    })

    it('removes the directory when the session is stopped, and still reports the exit', async () => {
        const run = await start()
        run.session.stop()
        await removed(run)
        expect(run.handlers.exits).toEqual([null])
    })

    it('removes the directory when agy dies', async () => {
        const run = await start()
        run.cli.handlers.onExit('The Antigravity CLI exited unexpectedly (code 1).')
        await removed(run)
        expect(run.handlers.exits).toEqual(['The Antigravity CLI exited unexpectedly (code 1).'])
    })

    it('keeps the directory through a turn that ends in an error', async () => {
        const run = await start()
        run.cli.handlers.onTurnEnd({ isError: true, message: 'quota exceeded', usage: null })
        expect(await exists(run.workDir)).toBe(true)
    })

    it('removes the directory and rethrows when agy cannot spawn', async () => {
        fake.spawnError = new Error('spawn EINVAL')
        await expect(start()).rejects.toThrow('spawn EINVAL')
        expect(await readdir(scratch)).toEqual([])
    })
})

describe('describeError', () => {
    const SIGN_IN =
        "The Antigravity CLI isn't signed in, or its login has expired. Run `agy` in a " +
        'terminal and sign in, then try again.'

    it.each([
        ['unauthenticated', 'rpc error: code = Unauthenticated'],
        ['not signed in', 'You are not signed in.'],
        ['not logged in', 'Not logged in'],
        ['a sign in hint', 'Please sign in to continue'],
        ['a login hint', 'run agy to log in'],
        ['a bare 401', 'request failed with status 401'],
        ['bad credentials', 'could not load credentials'],
    ])('asks the user to sign in for %s, ending with the way to retry', async (_name, message) => {
        const { antigravityProvider } = await load()
        expect(tm(antigravityProvider.describeError(message, 'tryAgain'))).toBe(SIGN_IN)
    })

    it('shows any other message as it came', async () => {
        const { antigravityProvider } = await load()
        expect(tm(antigravityProvider.describeError('Request 14010 timed out', 'tryAgain'))).toBe(
            'Request 14010 timed out',
        )
    })

    it('says so plainly when the error has no message', async () => {
        const { antigravityProvider } = await load()
        expect(tm(antigravityProvider.describeError(null, 'tryAgain'))).toBe(
            'The model returned an error.',
        )
    })
})

describe('detect', () => {
    it('is not installed when agy is missing, without running anything', async () => {
        fake.agy = null
        const { antigravityProvider } = await load()
        expect(await antigravityProvider.detect()).toEqual({ installed: false, version: null })
        expect(fake.calls).toEqual([])
    })

    it('reads the version from --version', async () => {
        fake.agy = { command: '/usr/bin/node', prefixArgs: ['/x/agy.js'] }
        const { antigravityProvider } = await load()
        expect(await antigravityProvider.detect()).toEqual({ installed: true, version: '1.4.10' })
        expect(fake.calls).toEqual([{ command: '/usr/bin/node', args: ['/x/agy.js', '--version'] }])
    })

    it('is installed with no version when --version fails', async () => {
        fake.out.set('--version', new Error('timed out'))
        const { antigravityProvider } = await load()
        expect(await antigravityProvider.detect()).toEqual({ installed: true, version: null })
    })
})
