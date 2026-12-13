// An in-memory AiProvider for feature tests, registered in place of Claude (the
// default provider) by useFakeProvider(). Each session records what it was sent;
// a test answers turns by hand or with `script`. The Claude provider's own wire
// format is tested against fixtures/fakeClaude.mjs instead.
import { afterEach, beforeEach } from 'vitest'
import {
    cliText,
    type AiProvider,
    type AiRetry,
    type AiSession,
    type AiSessionHandlers,
    type AiSessionOptions,
    type AiTurnEnd,
} from '../../../src/main/ai/provider'
import { registerAiProvider } from '../../../src/main/ai/providers'
import { CANARY } from '../../../src/main/ai/canary'
import { AppError } from '../../../src/main/handlers/shared'
import { DEFAULT_AI_PROVIDER, type AiModelInfo } from '../../../src/shared/ai'
import { tm, type Message } from '../../../src/i18n'
import { appendSpans, type AiTraceEvent, type AiTraceSpan } from '../../../src/shared/aiTrace'

export const FAKE_NOT_INSTALLED = 'The fake provider is not installed.'

/** The retry as the tasks' own wording ends with it, so expectations read as the user would. */
export const RETRY_TEXT: Record<AiRetry, string> = {
    sendAgain: 'send your message again',
    startOver: 'end this interview and start over',
    tryAgain: 'try again',
    checkAgain: 'check again',
}

/** An event with its Message as the user reads it, so expectations can quote the text. */
export function shown<E extends { type: string }>(event: E): E {
    if (event.type !== 'error') return event
    const { message } = event as unknown as { message: Message }
    return { ...event, message: tm(message) }
}

/** Each traced turn as its whole text and the part marked as the user's, if any. */
export function tracedTurns(events: readonly AiTraceEvent[]) {
    return events.flatMap((e) =>
        e.type === 'input'
            ? [
                  {
                      text: e.spans.map((s) => s.text).join(''),
                      user: e.spans.find((s) => s.kind === 'shown')?.text,
                  },
              ]
            : [],
    )
}

/** Each traced reply, its pieces joined, as the renderer keeps it. */
export function tracedReplies(events: readonly AiTraceEvent[]) {
    const replies: AiTraceSpan[][] = []
    let previous: string | null = null
    for (const e of events) {
        if (e.type === 'output') {
            if (previous !== 'output') replies.push([])
            appendSpans(replies.at(-1)!, e.spans)
        }
        previous = e.type
    }
    return replies
}

/** Answers one turn: the reply text, or null to leave the turn hanging. */
export type Script = (sent: string) => string | null

export class FakeSession implements AiSession {
    sent: string[] = []
    stopped = false
    ended = false
    private exited!: () => void
    readonly closed = new Promise<void>((resolve) => (this.exited = resolve))

    constructor(
        private provider: FakeProvider,
        readonly options: AiSessionOptions,
        readonly handlers: AiSessionHandlers,
    ) {}

    send(text: string) {
        if (this.ended) throw new Error('session has ended')
        this.sent.push(text)
        const answer = this.provider.script.shift()
        const reply = answer ? answer(text) : null
        if (reply === null) return
        // A real reply arrives after send() returns.
        queueMicrotask(() => {
            if (!this.ended) this.reply(reply, { stream: false })
        })
    }

    stop() {
        if (this.ended) return
        this.stopped = true
        this.exit(null)
    }

    /** The model answers `text` and finishes the turn, opening with the canary unless `canary` is false. */
    reply(
        text: string,
        {
            stream = true,
            end,
            canary = true,
        }: { stream?: boolean; end?: Partial<AiTurnEnd>; canary?: boolean } = {},
    ) {
        const sent = canary ? `${CANARY}\n${text}` : text
        if (stream) this.handlers.onTextDelta(sent)
        this.handlers.onAssistantText(sent)
        this.endTurn(end)
    }

    /** The canary line alone, streamed and whole, ahead of a test's own calls to the handlers. */
    canary() {
        this.handlers.onTextDelta(`${CANARY}\n`)
        this.handlers.onAssistantText(`${CANARY}\n`)
    }

    endTurn(end: Partial<AiTurnEnd> = {}) {
        this.handlers.onTurnEnd({ isError: false, message: null, usage: null, ...end })
    }

    fail(message: string | null) {
        this.endTurn({ isError: true, message })
    }

    /** The process dies, or exits on its own when `error` is null. */
    exit(error: string | null) {
        if (this.ended) return
        this.ended = true
        this.exited()
        this.handlers.onExit(error)
    }
}

export class FakeProvider implements AiProvider {
    readonly id = DEFAULT_AI_PROVIDER
    readonly label = 'Fake AI'
    readonly installUrl = 'https://example.com/fake-ai'
    /** Tests switch webTools or folderTools on for features that need them. */
    capabilities = {
        effort: true,
        webTools: false,
        webToolsOnly: false,
        folderTools: false,
        toolFreeRun: true,
        maxContextTokens: 1000,
    }
    readonly defaultModel = 'fake-large'
    readonly smallModel = 'fake-small'
    readonly writingModel = 'fake-large'
    /** Tests set these to stand in for a local model. */
    userPaced: true | undefined = undefined
    stallTimeoutMs: (() => Promise<number>) | undefined = undefined

    installed = true
    /** Thrown by startSession, to stand in for a spawn failure. */
    startError: Error | null = null
    /** Holds startSession until it resolves, to race a start against a stop. */
    startGate: Promise<void> | null = null
    /** startSession calls so far, including ones still held by the gate. */
    starts = 0
    sessions: FakeSession[] = []
    script: Script[] = []
    modelList: AiModelInfo[] = [
        { id: 'fake-large', label: 'Fake Large', supportsEffort: true },
        { id: 'fake-small', label: 'Fake Small', supportsEffort: false },
    ]

    detect() {
        return Promise.resolve({
            installed: this.installed,
            version: this.installed ? '1.0.0' : null,
        })
    }

    /** Set to make models() reject, as a CLI whose listing failed. */
    modelsError: Error | null = null

    models() {
        if (this.modelsError) return Promise.reject(this.modelsError)
        return Promise.resolve(this.modelList.map((m) => ({ ...m })))
    }

    async startSession(options: AiSessionOptions, handlers: AiSessionHandlers): Promise<AiSession> {
        this.starts++
        if (this.startGate) await this.startGate
        if (!this.installed)
            throw new AppError('errors.ai.provider.text', { text: FAKE_NOT_INSTALLED })
        if (this.startError) throw this.startError
        const session = new FakeSession(this, options, handlers)
        this.sessions.push(session)
        return session
    }

    /** Tagged, so a test can tell the provider's wording reached the user. */
    describeError(message: string | null, retry: AiRetry): Message {
        return cliText(`[fake] ${message ?? 'no message'} (${RETRY_TEXT[retry]})`)
    }

    /** As a provider whose login expired, so tests can tell the chat offers to sign in. */
    isSignInError(message: string) {
        return message.includes('/login')
    }

    get last(): FakeSession {
        const session = this.sessions.at(-1)
        if (!session) throw new Error('no session was started')
        return session
    }
}

/** A fresh FakeProvider as the default provider for each test in the file. */
export function useFakeProvider(): FakeProvider {
    const provider = new FakeProvider()
    let replaced: AiProvider | undefined
    beforeEach(() => {
        Object.assign(provider, new FakeProvider())
        replaced = registerAiProvider(provider)
    })
    afterEach(() => {
        for (const session of provider.sessions) session.stop()
        if (replaced) registerAiProvider(replaced)
    })
    return provider
}
