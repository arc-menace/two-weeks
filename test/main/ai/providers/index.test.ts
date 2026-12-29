// The provider registry: which provider a user gets, model checks, what the
// renderer is told about each provider, and the live-session set that lets a
// quit stop every session. Runs on fake providers; every built-in one is
// replaced so nothing real is detected or spawned.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiProvider, AiSessionHandlers, AiTurnEnd } from '../../../../src/main/ai/provider'
import { CANARY } from '../../../../src/main/ai/canary'
import {
    activeAiProvider,
    AI_STALL_TIMEOUT_MS,
    appSessionCount,
    MAX_APP_SESSIONS,
    aiProviderById,
    aiProviders,
    checkModel,
    isAiProviderId,
    ListAiProviders,
    registerAiProvider,
    startAiSession,
    stopAllAiSessions,
} from '../../../../src/main/ai/providers'
import { DEFAULT_AI_PROVIDER } from '../../../../src/shared/ai'
import { appendSpans, type AiTraceSpan } from '../../../../src/shared/aiTrace'
import { FakeProvider } from '../fakeProvider'
import { AppError } from '../../../../src/main/handlers/shared'

let main: FakeProvider
let other: FakeProvider

const builtIn = aiProviders()

beforeEach(() => {
    // A real one probes its CLI: `agy --version` and `agy models` took seconds under load (sc-449)
    for (const p of builtIn)
        registerAiProvider(Object.assign(new FakeProvider(), { id: p.id, label: p.label }))
    main = new FakeProvider()
    other = Object.assign(new FakeProvider(), { id: 'other', label: 'Other AI' })
    registerAiProvider(main)
    registerAiProvider(other)
})

afterEach(() => {
    stopAllAiSessions()
    for (const p of builtIn) registerAiProvider(p)
})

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
    model: 'fake-large',
    effort: 'low' as const,
    systemPrompt: 'Hi.',
    feature: 'test',
}

describe('activeAiProvider', () => {
    it("is the user's provider", () => {
        expect(activeAiProvider({ aiProvider: 'other' })).toBe(other)
    })

    it.each([
        ['there is no user', null],
        ['the provider is unknown', { aiProvider: 'skynet' }],
        ['the provider is blank', { aiProvider: '' }],
    ])('is the default when %s', (_name, user) => {
        expect(activeAiProvider(user)).toBe(main)
        expect(main.id).toBe(DEFAULT_AI_PROVIDER)
    })
})

describe('looking providers up', () => {
    it('knows registered ids only', () => {
        expect(isAiProviderId('other')).toBe(true)
        expect(isAiProviderId('skynet')).toBe(false)
        expect(isAiProviderId(42)).toBe(false)
        expect(aiProviderById('other')).toBe(other)
        expect(() => aiProviderById('skynet')).toThrow('Unknown AI provider.')
    })

    it('replaces a provider by id and returns the one it replaced', () => {
        const replacement = Object.assign(new FakeProvider(), { id: 'other' })
        expect(registerAiProvider(replacement)).toBe(other)
        expect(aiProviderById('other')).toBe(replacement)
        expect(aiProviders().filter((p) => p.id === 'other')).toHaveLength(1)
    })
})

describe('checkModel', () => {
    it("accepts one of the provider's models", async () => {
        await expect(checkModel(main, 'fake-small')).resolves.toBe('fake-small')
    })

    it.each([
        ['an unknown id', 'gpt-4'],
        ["another provider's id", 'claude-sonnet-5-5'],
        ['null', null],
        ['a number', 5],
    ])('rejects %s', async (_name, model) => {
        await expect(checkModel(main, model)).rejects.toMatchObject({
            name: 'AppError',
            message: 'Unknown model.',
        })
    })
})

describe('ListAiProviders', () => {
    it("reports each provider's install state, models, defaults and capabilities", async () => {
        other.installed = false
        const listed = await ListAiProviders()
        expect(listed.find((p) => p.id === DEFAULT_AI_PROVIDER)).toEqual({
            id: DEFAULT_AI_PROVIDER,
            label: 'Fake AI',
            installUrl: 'https://example.com/fake-ai',
            installed: true,
            version: '1.0.0',
            signedIn: null,
            canSignIn: false,
            capabilities: main.capabilities,
            models: main.modelList,
            modelsError: null,
            defaultModel: 'fake-large',
            smallModel: 'fake-small',
            writingModel: 'fake-large',
        })
        expect(listed.find((p) => p.id === 'other')).toMatchObject({
            installed: false,
            version: null,
        })
    })

    it('reports a provider whose models could not be listed, with no models', async () => {
        other.modelsError = new AppError('errors.ai.provider.text', {
            text: "Couldn't list Other AI's models.",
        })
        const listed = await ListAiProviders()
        expect(listed.find((p) => p.id === 'other')).toMatchObject({
            installed: true,
            models: [],
            modelsError: {
                key: 'errors.ai.provider.text',
                params: { text: "Couldn't list Other AI's models." },
            },
        })
        expect(listed.find((p) => p.id === DEFAULT_AI_PROVIDER)?.modelsError).toBeNull()
    })
})

describe('live sessions', () => {
    it('stops every live session on quit, each reporting a clean exit', async () => {
        const a = handlers()
        const b = handlers()
        await startAiSession(main, OPTIONS, a)
        await startAiSession(other, OPTIONS, b)

        stopAllAiSessions()
        expect(main.last.stopped).toBe(true)
        expect(other.last.stopped).toBe(true)
        expect(a.exits).toEqual([null])
        expect(b.exits).toEqual([null])
    })

    it('forgets a session once it has exited, so quit does not stop it again', async () => {
        const h = handlers()
        await startAiSession(main, OPTIONS, h)
        main.last.exit('crashed')

        stopAllAiSessions()
        expect(main.last.stopped).toBe(false)
        expect(h.exits).toEqual(['crashed'])
    })

    it('does not track a session that exited while it was starting', async () => {
        const quick: AiProvider = Object.assign(new FakeProvider(), { id: 'quick' })
        const start = quick.startSession.bind(quick)
        quick.startSession = async (options, h) => {
            const session = await start(options, h)
            ;(session as unknown as { exit(e: string | null): void }).exit('died at once')
            return session
        }
        const h = handlers()
        await startAiSession(quick, OPTIONS, h)
        const session = (quick as FakeProvider).last

        let stops = 0
        const stop = session.stop.bind(session)
        session.stop = () => {
            stops++
            stop()
        }
        stopAllAiSessions()
        expect(stops).toBe(0)
        expect(h.exits).toEqual(['died at once'])
    })

    it('passes the options and every handler through to the provider', async () => {
        const turns: unknown[] = []
        await startAiSession(main, OPTIONS, { ...handlers(), onTurnEnd: (end) => turns.push(end) })
        expect(main.last.options).toEqual(OPTIONS)
        main.last.reply('hello')
        expect(turns).toEqual([{ isError: false, message: null, usage: null }])
    })

    it('rethrows a failed start and tracks nothing', async () => {
        main.installed = false
        await expect(startAiSession(main, OPTIONS, handlers())).rejects.toThrow(
            'The fake provider is not installed.',
        )
        expect(() => stopAllAiSessions()).not.toThrow()
    })
})

describe('the session state', () => {
    /** A stop the provider takes a while over, as a real CLI does, counting its calls. */
    function slowStops() {
        let stops = 0
        main.last.stop = () => stops++
        return () => stops
    }

    it('runs until the provider exits on its own', async () => {
        const session = await startAiSession(main, OPTIONS, handlers())
        expect(session.state).toBe('running')
        main.last.exit('crashed')
        expect(session.state).toBe('exited')
    })

    it('is stopping from the stop until the exit, asking the provider once', async () => {
        const session = await startAiSession(main, OPTIONS, handlers())
        const stops = slowStops()
        session.stop()
        session.stop()
        expect(session.state).toBe('stopping')
        expect(stops()).toBe(1)
        main.last.exit(null)
        expect(session.state).toBe('exited')
    })

    it('is stopping after a quit, too', async () => {
        const session = await startAiSession(main, OPTIONS, handlers())
        const stops = slowStops()
        stopAllAiSessions()
        expect(session.state).toBe('stopping')
        expect(stops()).toBe(1)
    })

    it('does not stop a session that has exited', async () => {
        const session = await startAiSession(main, OPTIONS, handlers())
        main.last.exit('crashed')
        const stops = slowStops()
        session.stop()
        expect(stops()).toBe(0)
        expect(session.state).toBe('exited')
    })
})

// The cap is for what the app starts on its own; the user's own chats are never refused (sc-290).
describe('the cap on app-initiated sessions', () => {
    const APP = { ...OPTIONS, appInitiated: true }
    const fill = () =>
        Promise.all(
            Array.from({ length: MAX_APP_SESSIONS }, () => startAiSession(main, APP, handlers())),
        )

    it('refuses one past the cap, starting nothing', async () => {
        await fill()
        const starts = main.starts
        await expect(startAiSession(main, APP, handlers())).rejects.toMatchObject({
            name: 'AppError',
            message: 'The app is already running as many AI tasks as it allows at once.',
        })
        expect(main.starts).toBe(starts)
    })

    it('counts ones still starting, so a burst of starts cannot pass it together', async () => {
        let open!: () => void
        main.startGate = new Promise<void>((resolve) => (open = resolve))
        const starting = Array.from({ length: MAX_APP_SESSIONS }, () =>
            startAiSession(main, APP, handlers()),
        )
        await expect(startAiSession(main, APP, handlers())).rejects.toThrow('already running')
        open()
        await Promise.all(starting)
    })

    it('never refuses a session the user opened', async () => {
        await fill()
        for (let i = 0; i < 5; i++) await startAiSession(main, OPTIONS, handlers())
        expect(appSessionCount()).toBe(MAX_APP_SESSIONS)
    })

    it('gives a place back when a session exits, however it ends', async () => {
        const [stopped] = await fill()
        stopped!.stop()
        main.sessions.at(-1)!.exit('crashed')
        expect(appSessionCount()).toBe(0)
        await fill()
    })

    it('gives a place back when a start fails', async () => {
        main.installed = false
        await expect(startAiSession(main, APP, handlers())).rejects.toThrow()
        expect(appSessionCount()).toBe(0)
    })
})

describe('folder tools (sc-290)', () => {
    it('refuses them on a provider that cannot hold reads to the folder', async () => {
        main.capabilities.folderTools = false
        await expect(
            startAiSession(main, { ...OPTIONS, tools: { folder: '/r' } }, handlers()),
        ).rejects.toThrow("Fake AI can't read the resume folder.")
        expect(main.starts).toBe(0)
    })
})

describe('token usage', () => {
    it('totals every turn that reports usage, and is null until one does', async () => {
        const session = await startAiSession(main, OPTIONS, handlers())
        expect(session.usage()).toBeNull()
        main.last.reply('a', { end: { usage: { inputTokens: 100, outputTokens: 20 } } })
        main.last.reply('b')
        main.last.reply('c', { end: { usage: { inputTokens: 50, outputTokens: 5 } } })
        expect(session.usage()).toEqual({ inputTokens: 150, outputTokens: 25 })
    })

    it("counts the turn in progress, then takes the turn end's count as final", async () => {
        const seen: unknown[] = []
        const session = await startAiSession(main, OPTIONS, {
            ...handlers(),
            onTurnUsage: (usage) => seen.push(usage),
        })
        main.last.reply('a', { end: { usage: { inputTokens: 100, outputTokens: 20 } } })
        main.last.handlers.onTurnUsage!({ inputTokens: 40, outputTokens: 4 })
        expect(session.usage()).toEqual({ inputTokens: 140, outputTokens: 24 })
        expect(seen).toEqual([{ inputTokens: 40, outputTokens: 4 }])

        main.last.reply('b', { end: { usage: { inputTokens: 50, outputTokens: 6 } } })
        expect(session.usage()).toEqual({ inputTokens: 150, outputTokens: 26 })
    })

    it('keeps the mid-turn count when the turn end reports none', async () => {
        const session = await startAiSession(main, OPTIONS, handlers())
        main.last.handlers.onTurnUsage!({ inputTokens: 40, outputTokens: 4 })
        main.last.reply('a')
        expect(session.usage()).toEqual({ inputTokens: 40, outputTokens: 4 })
    })

    it('keeps the total after the session ends', async () => {
        const session = await startAiSession(main, OPTIONS, handlers())
        main.last.reply('a', { end: { usage: { inputTokens: 10, outputTokens: 2 } } })
        session.stop()
        expect(session.usage()).toEqual({ inputTokens: 10, outputTokens: 2 })
    })

    it('logs the total with the feature and model when the session ends', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {})
        try {
            const session = await startAiSession(main, OPTIONS, handlers())
            main.last.reply('a', { end: { usage: { inputTokens: 10, outputTokens: 2 } } })
            session.stop()
            expect(info).toHaveBeenCalledWith(
                '[ai] test on claude: 1 turns, 10 input and 2 output tokens, model:',
                'fake-large',
            )
        } finally {
            info.mockRestore()
        }
    })

    it('logs nothing for a session with no usage', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {})
        try {
            const session = await startAiSession(main, OPTIONS, handlers())
            main.last.reply('a')
            session.stop()
            expect(info).not.toHaveBeenCalled()
        } finally {
            info.mockRestore()
        }
    })
})

describe("the canary gate's marks for the dev trace", () => {
    async function tapped() {
        const spans: AiTraceSpan[] = []
        const session = await startAiSession(main, OPTIONS, {
            ...handlers(),
            onTraceSpan: (kind, text) => appendSpans(spans, [{ kind, text }]),
        })
        return { spans, session, cli: main.last }
    }

    it('marks the canary the feature never sees as hidden', async () => {
        const { spans, cli } = await tapped()
        cli.reply('Hello.', { stream: false })
        expect(spans).toEqual([
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'Hello.' },
        ])
    })

    it('marks a reply the gate dropped as hidden', async () => {
        const { spans, cli } = await tapped()
        cli.reply('Sure thing!', { canary: false, stream: false })
        expect(spans).toEqual([{ kind: 'hidden', text: 'Sure thing!' }])
    })

    it('marks the streamed pieces and not the whole copy that follows', async () => {
        const { spans, cli } = await tapped()
        cli.handlers.onTextDelta(`${CANARY}\nHel`)
        cli.handlers.onTextDelta('lo.')
        cli.handlers.onAssistantText(`${CANARY}\nHello.`)
        expect(spans).toEqual([
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'Hello.' },
        ])
    })

    it('forgets the stream at each turn end', async () => {
        const { spans, cli } = await tapped()
        cli.reply('One.')
        cli.reply('Two.', { stream: false })
        expect(spans).toEqual([
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'One.' },
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'Two.' },
        ])
    })

    it('hands back the system prompt the session started with', async () => {
        const { session } = await tapped()
        expect(session.systemPrompt).toBe('Hi.')
    })
})

describe('the canary (sc-231)', () => {
    /** Starts a session that records what reaches the feature. */
    async function gated() {
        const seen = { deltas: [] as string[], whole: [] as string[], ends: [] as AiTurnEnd[] }
        await startAiSession(main, OPTIONS, {
            ...handlers(),
            onTextDelta: (t) => seen.deltas.push(t),
            onAssistantText: (t) => seen.whole.push(t),
            onTurnEnd: (end) => seen.ends.push(end),
        })
        return { seen, cli: main.last }
    }

    it('strips the canary and the line break after it, streamed and whole', async () => {
        const { seen, cli } = await gated()
        cli.reply('Hello.')
        expect(seen).toEqual({
            deltas: ['Hello.'],
            whole: ['Hello.'],
            ends: [{ isError: false, message: null, usage: null }],
        })
    })

    it('allows space before it and keeps text after it on the same line', async () => {
        const { seen, cli } = await gated()
        cli.reply(`\n  ${CANARY} Hello.`, { canary: false })
        expect(seen.deltas).toEqual(['Hello.'])
        expect(seen.ends[0]?.noCanary).toBeUndefined()
    })

    it('drops the presentation selector a model may add after it', async () => {
        const { seen, cli } = await gated()
        cli.reply(`${CANARY}️\nHello.`, { canary: false })
        expect(seen.whole).toEqual(['Hello.'])
    })

    it('marks a turn that only streamed and had no canary', async () => {
        const { seen, cli } = await gated()
        cli.handlers.onTextDelta('Hello.')
        cli.endTurn()
        expect(seen.ends[0]?.noCanary).toBe(true)
    })

    it('holds text back until it knows, so a canary split between deltas still counts', async () => {
        const { seen, cli } = await gated()
        cli.handlers.onTextDelta(CANARY.slice(0, 1))
        expect(seen.deltas).toEqual([])
        cli.handlers.onTextDelta(`${CANARY.slice(1)}\n`)
        cli.handlers.onTextDelta('Hel')
        cli.handlers.onTextDelta('lo.')
        cli.handlers.onAssistantText(`${CANARY}\nHello.`)
        cli.endTurn()
        expect(seen.deltas).toEqual(['Hel', 'lo.'])
        expect(seen.ends[0]?.noCanary).toBeUndefined()
    })

    it('drops a reply without it and marks the turn, then checks the next turn afresh', async () => {
        const { seen, cli } = await gated()
        cli.reply('Sure thing! <edit>...</edit>', { canary: false })
        expect(seen.deltas).toEqual([])
        expect(seen.whole).toEqual([])
        expect(seen.ends).toEqual([{ isError: false, message: null, usage: null, noCanary: true }])
        cli.reply('Next.')
        expect(seen.deltas).toEqual(['Next.'])
        expect(seen.ends[1]?.noCanary).toBeUndefined()
    })

    it('needs it once a turn, before the first text of a reply sent as several messages', async () => {
        const { seen, cli } = await gated()
        cli.handlers.onAssistantText(`${CANARY}\nSearching.`)
        cli.handlers.onAssistantText('Found it.')
        cli.endTurn()
        expect(seen.whole).toEqual(['Searching.', 'Found it.'])
        expect(seen.ends[0]?.noCanary).toBeUndefined()
    })

    it("doesn't mark a failed turn or a turn with no text", async () => {
        const { seen, cli } = await gated()
        cli.handlers.onTextDelta('Partial')
        cli.fail('overloaded')
        cli.endTurn()
        expect(seen.ends.map((e) => e.noCanary)).toEqual([undefined, undefined])
    })
})

describe('the stall watchdog (sc-230)', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    /** Starts a session that records what reaches the feature. */
    async function watched() {
        const seen = { deltas: [] as string[], ends: [] as AiTurnEnd[], exits: [] as unknown[] }
        const session = await startAiSession(main, OPTIONS, {
            ...handlers(),
            onTextDelta: (t) => seen.deltas.push(t),
            onTurnEnd: (end) => seen.ends.push(end),
            onExit: (error) => seen.exits.push(error),
        })
        return { seen, session, cli: main.last }
    }

    const STALLED = { isError: true, message: null, usage: null, stalled: true }

    it('ends a turn with no output for the limit as stalled, and keeps the session', async () => {
        const { seen, session, cli } = await watched()
        session.send('hello')
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS - 1)
        expect(seen.ends).toEqual([])
        vi.advanceTimersByTime(1)
        expect(seen.ends).toEqual([STALLED])
        expect(cli.stopped).toBe(false)
        expect(seen.exits).toEqual([])
    })

    it('waits again from any output, thinking with no text included', async () => {
        const { seen, session, cli } = await watched()
        session.send('hello')
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS - 1)
        cli.handlers.onActivity?.()
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS - 1)
        cli.handlers.onTextDelta(`${CANARY}\nHi`)
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS - 1)
        expect(seen.ends).toEqual([])
        vi.advanceTimersByTime(1)
        expect(seen.ends).toEqual([STALLED])
    })

    it("hands on the stalled turn's tokens so far", async () => {
        const { seen, session, cli } = await watched()
        session.send('hello')
        cli.handlers.onTurnUsage?.({ inputTokens: 5, outputTokens: 1 })
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS)
        expect(seen.ends[0]?.usage).toEqual({ inputTokens: 5, outputTokens: 1 })
    })

    it('does not run between turns or after the session ends', async () => {
        const { seen, session, cli } = await watched()
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS * 2)
        session.send('hello')
        cli.reply('Hi.')
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS * 2)
        session.send('again')
        cli.exit('crashed')
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS * 2)
        expect(seen.ends).toEqual([{ isError: false, message: null, usage: null }])
    })

    it("drops a stalled turn's late reply but counts its tokens, then hears the next turn", async () => {
        const { seen, session, cli } = await watched()
        session.send('hello')
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS)
        session.send('still there?')
        cli.reply('Late.', { end: { usage: { inputTokens: 10, outputTokens: 2 } } })
        expect(seen.deltas).toEqual([])
        expect(seen.ends).toEqual([STALLED])
        expect(session.usage()).toEqual({ inputTokens: 10, outputTokens: 2 })
        cli.reply('Here.')
        expect(seen.deltas).toEqual(['Here.'])
        expect(seen.ends).toEqual([STALLED, { isError: false, message: null, usage: null }])
    })

    it('stops the session when the next turn stalls too, so a fresh one can carry on', async () => {
        const { seen, session, cli } = await watched()
        session.send('hello')
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS)
        session.send('still there?')
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS)
        expect(seen.ends).toEqual([STALLED, STALLED])
        expect(cli.stopped).toBe(true)
        expect(seen.exits).toEqual([null])
    })

    it("keeps a stalled turn's late tokens out of the next reply's mid-turn count", async () => {
        const counts: unknown[] = []
        const session = await startAiSession(main, OPTIONS, {
            ...handlers(),
            onTurnUsage: (u) => counts.push(u),
        })
        session.send('hello')
        vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS)
        main.last.handlers.onTurnUsage?.({ inputTokens: 9, outputTokens: 9 })
        expect(counts).toEqual([])
        expect(session.usage()).toEqual({ inputTokens: 9, outputTokens: 9 })
    })
})
