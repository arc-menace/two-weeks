// The Codex provider, with CodexSession, the app-server queries and `--version` faked.
// Guards what the provider owns rather than the wire format (codexCli.test.ts): reading the
// model list, picking a level from the effort, defaults from the listing, the prompt file
// each session gets and never outlives, error wording, detection and the login check.
import { mkdtemp, readdir, readFile, realpath, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
    CodexCommand,
    CodexSessionHandlers,
    CodexSessionOptions,
} from '../../../../src/main/ai/codexCli'
import type { AiSessionHandlers } from '../../../../src/main/ai/provider'
import { AI_EFFORTS } from '../../../../src/shared/ai'
import { tm } from '../../../../src/i18n'

type FakeSession = { options: CodexSessionOptions; handlers: CodexSessionHandlers; prompt: string }

type Fake = {
    codex: CodexCommand | null
    sessions: FakeSession[]
    pages: unknown[]
    listCalls: unknown[]
    listError: Error | null
    signedIn: boolean | Error
    version: { stdout: string } | Error
}

const fake = vi.hoisted((): Fake => ({
    codex: null,
    sessions: [],
    pages: [],
    listCalls: [],
    listError: null,
    signedIn: true,
    version: { stdout: 'codex-cli 0.98.0\n' },
}))

vi.mock('../../../../src/main/ai/codexCli', async (importOriginal) => {
    const { readFileSync } = await import('node:fs')
    return {
        ...(await importOriginal<typeof import('../../../../src/main/ai/codexCli')>()),
        findCodex: () => Promise.resolve(fake.codex),
        codexQuery: async (
            _command: CodexCommand,
            ask: (
                request: (method: string, params: unknown) => Promise<unknown>,
            ) => Promise<unknown>,
        ) => {
            if (fake.listError) throw fake.listError
            let page = 0
            return ask((method, params) => {
                fake.listCalls.push({ method, params })
                return Promise.resolve(fake.pages[page++])
            })
        },
        codexSignedIn: () =>
            fake.signedIn instanceof Error
                ? Promise.reject(fake.signedIn)
                : Promise.resolve(fake.signedIn),
        CodexSession: class {
            constructor(
                _command: CodexCommand,
                options: CodexSessionOptions,
                readonly handlers: CodexSessionHandlers,
            ) {
                const prompt = readFileSync(options.instructionsFile, 'utf8')
                fake.sessions.push({ options, handlers, prompt })
            }
            send() {}
            stop() {
                this.handlers.onExit(null)
            }
        },
    }
})

vi.mock('node:child_process', async (importOriginal) => ({
    ...(await importOriginal<typeof import('node:child_process')>()),
    execFile: (
        _command: string,
        _args: string[],
        _options: unknown,
        callback: (err: Error | null, out?: { stdout: string; stderr: string }) => void,
    ) => {
        if (fake.version instanceof Error) callback(fake.version)
        else callback(null, { stdout: fake.version.stdout, stderr: '' })
    },
}))

const COMMAND: CodexCommand = { command: '/fake/codex', prefixArgs: [], env: {} }

// Shaped like app-server's model/list: efforts as objects, one model with none.
const MODELS = [
    {
        id: 'gpt-5.5-codex',
        model: 'gpt-5.5-codex',
        displayName: 'GPT-5.5 Codex',
        supportedReasoningEfforts: ['low', 'medium', 'high', 'xhigh'].map((reasoningEffort) => ({
            reasoningEffort,
            description: '',
        })),
        defaultReasoningEffort: 'medium',
        isDefault: true,
    },
    {
        id: 'gpt-5.5-codex-mini',
        displayName: 'GPT-5.5 Codex Mini',
        supportedReasoningEfforts: [
            { reasoningEffort: 'medium', description: '' },
            { reasoningEffort: 'high', description: '' },
        ],
        isDefault: false,
    },
    { id: 'plain', displayName: '', supportedReasoningEfforts: [] },
]

let scratch: string

/** The provider fresh, so its once-per-run model cache starts empty. */
async function load() {
    vi.resetModules()
    return await import('../../../../src/main/ai/providers/codex')
}

beforeEach(async () => {
    fake.codex = COMMAND
    fake.sessions.length = 0
    fake.pages = [{ data: MODELS, nextCursor: null }]
    fake.listCalls.length = 0
    fake.listError = null
    fake.signedIn = true
    fake.version = { stdout: 'codex-cli 0.98.0\n' }
    scratch = await realpath(await mkdtemp(path.join(os.tmpdir(), 'two-weeks-provider-test-')))
    for (const name of ['TMPDIR', 'TMP', 'TEMP']) vi.stubEnv(name, scratch)
})

afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await rm(scratch, { recursive: true, force: true })
})

function handlers(): AiSessionHandlers {
    return {
        onTextDelta: () => {},
        onAssistantText: () => {},
        onTurnEnd: () => {},
        onExit: () => {},
    }
}

const OPTIONS = {
    model: 'gpt-5.5-codex',
    effort: 'max' as const,
    systemPrompt: 'Be brief.',
    feature: 'test',
}

describe('models', () => {
    it('lists each model by its display name, with effort only where it has levels to pick, and a mini as limited', async () => {
        const { codexProvider } = await load()
        expect(await codexProvider.models()).toEqual([
            { id: 'gpt-5.5-codex', label: 'GPT-5.5 Codex', supportsEffort: true },
            {
                id: 'gpt-5.5-codex-mini',
                label: 'GPT-5.5 Codex Mini',
                supportsEffort: true,
                limited: true,
            },
            { id: 'plain', label: 'plain', supportsEffort: false },
        ])
    })

    it('follows the cursor across pages', async () => {
        fake.pages = [
            { data: [MODELS[0]], nextCursor: 'next' },
            { data: [MODELS[1]], nextCursor: null },
        ]
        const { codexProvider } = await load()
        expect((await codexProvider.models()).map((m) => m.id)).toEqual([
            'gpt-5.5-codex',
            'gpt-5.5-codex-mini',
        ])
        expect(fake.listCalls).toEqual([
            { method: 'model/list', params: {} },
            { method: 'model/list', params: { cursor: 'next' } },
        ])
    })

    it('skips an entry with no id', async () => {
        const { modelsFromListing } = await load()
        expect(
            modelsFromListing([null, 'x', { displayName: 'No id' }, { model: 'by-model' }]),
        ).toEqual([
            {
                id: 'by-model',
                label: 'by-model',
                supportsEffort: false,
                efforts: [],
                isDefault: false,
            },
        ])
    })

    it('reports a failed or empty listing and asks again on the next call', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const { codexProvider, CODEX_MODELS_FAILED } = await load()
        fake.listError = new Error('timed out')
        await expect(codexProvider.models()).rejects.toMatchObject({ key: CODEX_MODELS_FAILED })
        fake.listError = null
        fake.pages = [{ data: [], nextCursor: null }]
        await expect(codexProvider.models()).rejects.toMatchObject({ key: CODEX_MODELS_FAILED })
        fake.pages = [{ data: MODELS, nextCursor: null }]
        expect(await codexProvider.models()).toHaveLength(3)
    })

    it("takes the defaults from the listing: Codex's default, and a mini model for small jobs", async () => {
        const { codexProvider } = await load()
        await codexProvider.models()
        expect(codexProvider.defaultModel).toBe('gpt-5.5-codex')
        expect(codexProvider.writingModel).toBe('gpt-5.5-codex')
        expect(codexProvider.smallModel).toBe('gpt-5.5-codex-mini')
    })
})

describe('codexEffort', () => {
    it("always picks one of the model's own levels, the nearest to the one asked for", async () => {
        const { codexEffort } = await load()
        const levelSets = [
            ['low', 'medium', 'high', 'xhigh'],
            ['medium', 'high'],
            ['minimal', 'low'],
        ]
        for (const efforts of levelSets) {
            for (const effort of AI_EFFORTS) {
                expect(efforts).toContain(codexEffort({ efforts }, effort))
            }
        }
        expect(codexEffort({ efforts: levelSets[0]! }, 'max')).toBe('xhigh')
        expect(codexEffort({ efforts: levelSets[1]! }, 'low')).toBe('medium')
        expect(codexEffort({ efforts: levelSets[1]! }, 'max')).toBe('high')
    })

    it('sends no level for a model without any', async () => {
        const { codexEffort } = await load()
        expect(codexEffort({ efforts: [] }, 'high')).toBeNull()
    })
})

describe('startSession', () => {
    it('refuses when Codex is not installed', async () => {
        fake.codex = null
        const { codexProvider, CODEX_NOT_FOUND } = await load()
        await expect(codexProvider.startSession(OPTIONS, handlers())).rejects.toMatchObject({
            key: CODEX_NOT_FOUND,
        })
    })

    it('refuses a model Codex does not list', async () => {
        const { codexProvider } = await load()
        await expect(
            codexProvider.startSession({ ...OPTIONS, model: 'gone' }, handlers()),
        ).rejects.toMatchObject({ key: 'errors.ai.providers.unknownModel' })
    })

    it('runs in an empty folder with the prompt beside it, all removed once the CLI exits', async () => {
        const { codexProvider } = await load()
        const session = await codexProvider.startSession(OPTIONS, handlers())
        const [started] = fake.sessions
        expect(started!.prompt).toBe('Be brief.\n')
        expect(path.dirname(started!.options.instructionsFile)).toBe(
            path.dirname(started!.options.cwd),
        )
        expect(await readdir(started!.options.cwd)).toEqual([])
        expect(started!.options).toMatchObject({ model: 'gpt-5.5-codex', effort: 'xhigh' })
        expect(await readFile(started!.options.instructionsFile, 'utf8')).toBe('Be brief.\n')
        session.stop()
        await session.closed
        await expect(stat(started!.options.cwd)).rejects.toThrow()
    })
})

describe('describeError', () => {
    const SIGN_IN =
        "The Codex CLI isn't signed in, or its login has expired. Sign in from Settings > AI, " +
        'then try again.'

    it.each([
        ['the app found no login', '[unauthorized] Codex is not signed in.'],
        ['a turn failed on the login', '[unauthorized] 401 Unauthorized'],
        ['the CLI quit on the login', 'The Codex CLI exited unexpectedly (code 1): Not logged in'],
    ])('asks to sign in when %s', async (_, message) => {
        const { codexProvider } = await load()
        expect(tm(codexProvider.describeError(message, 'tryAgain'))).toBe(SIGN_IN)
        // So a chat that failed this way offers the sign-in card under its error.
        expect(codexProvider.isSignInError!(message)).toBe(true)
    })

    it('marks no other error as fixed by signing in', async () => {
        const { codexProvider } = await load()
        for (const message of ['[usageLimitExceeded] 401 until you run codex login', 'down'])
            expect(codexProvider.isSignInError!(message)).toBe(false)
    })

    it('words a usage limit, an overloaded server and a full context', async () => {
        const { codexProvider } = await load()
        const say = (message: string) => tm(codexProvider.describeError(message, 'tryAgain'))
        expect(say('[usageLimitExceeded] Try again at 3:05 PM.')).toBe(
            "Codex has reached your plan's usage limit: Try again at 3:05 PM.",
        )
        expect(say('[serverOverloaded] Server overloaded')).toBe(
            "OpenAI's servers are busy right now. Wait a minute before trying again.",
        )
        expect(say('[contextWindowExceeded] too long')).toBe(
            'This conversation is too long for the model.',
        )
        // A tagged kind wins over login words in its text.
        expect(say('[usageLimitExceeded] 401 until you run codex login')).toMatch(
            /^Codex has reached/,
        )
    })

    it("shows any other message as it came, without Codex's kind", async () => {
        const { codexProvider } = await load()
        expect(tm(codexProvider.describeError('[httpConnectionFailed] down', 'tryAgain'))).toBe(
            'down',
        )
        expect(tm(codexProvider.describeError('Something odd', 'tryAgain'))).toBe('Something odd')
    })

    it("prefers the app's own wording of an exit, and says so plainly with no message", async () => {
        const { codexProvider } = await load()
        const worded = {
            key: 'errors.ai.codexCli.cantStart',
            params: { detail: 'ENOENT' },
        } as const
        expect(tm(codexProvider.describeError('spawn failed', 'tryAgain', worded))).toBe(
            'Could not start the Codex CLI: ENOENT',
        )
        expect(tm(codexProvider.describeError(null, 'tryAgain'))).toBe(
            'The model returned an error.',
        )
    })
})

describe('detect and sign-in', () => {
    it('reads the version from `codex --version`', async () => {
        const { codexProvider } = await load()
        expect(await codexProvider.detect()).toEqual({ installed: true, version: '0.98.0' })
    })

    it('is installed with no version when --version fails, and not installed when missing', async () => {
        const { codexProvider } = await load()
        fake.version = new Error('boom')
        expect(await codexProvider.detect()).toEqual({ installed: true, version: null })
        fake.codex = null
        expect(await codexProvider.detect()).toEqual({ installed: false, version: null })
    })

    it("says whether it is signed in, and can't tell when the check fails", async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const { codexProvider } = await load()
        expect(await codexProvider.signedIn!()).toBe(true)
        fake.signedIn = false
        expect(await codexProvider.signedIn!()).toBe(false)
        fake.signedIn = new Error('timed out')
        expect(await codexProvider.signedIn!()).toBeNull()
        fake.codex = null
        expect(await codexProvider.signedIn!()).toBeNull()
    })
})
