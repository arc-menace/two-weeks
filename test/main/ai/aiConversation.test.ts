// The turn-taking every conversation shares (the interview, the resume and question
// chats): one phase, moved only along AI_CONVERSATION_TRANSITIONS. A wrong move lets a
// reply run on a gone session or a second reply start over the first; a wrong text
// rule shows the reply twice or not at all.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    AI_CONVERSATION_TRANSITIONS,
    AiConversation,
    AiConversations,
    FixUps,
    liveUserChats,
    stopAllConversations,
    type AiConversationPhaseName,
} from '../../../src/main/ai/aiConversation'
import type { AiTask, AiTaskHandlers, AiTaskTurnEnd } from '../../../src/main/ai/aiTask'
import { joinTurn, setAiTraceSink, userTurn, type AiTurnText } from '../../../src/main/ai/aiTrace'
import { CANARY, CanaryGate } from '../../../src/main/ai/canary'
import { TaggedBlockFilter } from '../../../src/main/ai/taggedBlocks'
import type { TrackedAiSession } from '../../../src/main/ai/providers'
import { cliText, type AiSessionState, type AiUsage } from '../../../src/main/ai/provider'
import { tm, type Message } from '../../../src/i18n'

// The probe borrows the interview's wording, since a registry's errors are keys
const PROBE_ERRORS = {
    invalidId: 'errors.ai.interview.invalidId',
    ended: 'errors.ai.interview.ended',
} as const
const CHAT_ERRORS = {
    invalidId: 'errors.ai.resumeChat.invalidId',
    ended: 'errors.ai.resumeChat.ended',
} as const
import { appendSpans, type AiTraceEvent, type AiTraceSpan } from '../../../src/shared/aiTrace'

/** A session driven by hand: the test plays the model through `handlers`. */
class HandSession implements TrackedAiSession {
    sent: string[] = []
    stopped = false
    state: AiSessionState = 'running'
    tokens: AiUsage | null = null
    readonly systemPrompt = 'Be a probe.'
    // Nothing to clean up after.
    readonly closed = Promise.resolve()
    constructor(readonly handlers: AiTaskHandlers) {}
    send(text: string) {
        this.sent.push(text)
    }
    stop() {
        this.stopped = true
        this.state = 'exited'
        this.handlers.onExit(null)
    }
    usage() {
        return this.tokens
    }
}

/** A task whose start resolves once `release` is called, or at once. */
function handTask({ held = false } = {}) {
    let session!: HandSession
    let release!: () => void
    const gate = held ? new Promise<void>((r) => (release = r)) : Promise.resolve()
    const task = {
        modelLabel: 'Hand Large',
        start: async (handlers: AiTaskHandlers) => {
            session = new HandSession(handlers)
            await gate
            return session
        },
    } as unknown as AiTask
    return { task, session: () => session, release: () => release() }
}

const TURN_END: AiTaskTurnEnd = {
    isError: false,
    message: null,
    usage: null,
    error: null,
}

/** Opens the protected API to the test and records what the feature hears. */
class Probe extends AiConversation<{ n: number; filter?: TaggedBlockFilter }> {
    readonly id = 'probe'
    texts: string[] = []
    turnEnds = 0
    exits: (string | null)[] = []
    /** Whether the registry still held this one when its exit was heard. */
    heldAtExit: boolean | null = null
    registry: AiConversations<Probe> | null = null

    protected traceFilters(reply: { filter?: TaggedBlockFilter }) {
        return reply.filter ? [reply.filter] : []
    }
    protected onText(text: string) {
        const filter = this.reply?.filter
        this.texts.push(filter ? filter.push(text) : text)
    }
    protected onUsage() {}
    protected onTurnEnd() {
        this.turnEnds++
        const filter = this.reply?.filter
        if (filter) this.texts.push(filter.flush())
    }
    protected onExit(error: Message | null) {
        this.exits.push(error && tm(error))
        if (this.registry) this.heldAtExit = this.registry.all().includes(this)
    }

    begin(n = 0, filter?: TaggedBlockFilter) {
        this.beginReply('errors.ai.interview.ended', { n, filter })
    }
    turn(turn: string | AiTurnText) {
        this.sendTurn(turn)
    }
    end() {
        return this.endReply()
    }
    fixUp(fixUps: FixUps, prompt: (last: boolean) => string) {
        return this.sendFixUp(fixUps, prompt)
    }
    tokens() {
        return this.replyUsage()
    }
    get current() {
        return this.reply
    }
    get isLive() {
        return this.live
    }
}

async function openProbe() {
    const probe = new Probe()
    const hand = handTask()
    await probe.open(hand.task)
    return { probe, session: hand.session() }
}

describe('opening', () => {
    it('is opening until the start returns, then waiting', async () => {
        const probe = new Probe()
        const hand = handTask({ held: true })
        const opening = probe.open(hand.task)
        await Promise.resolve()
        expect(probe.phaseName).toBe('opening')
        expect(probe.isLive).toBe(false)
        hand.release()
        await opening
        expect(probe.phaseName).toBe('waiting')
        expect(probe.isLive).toBe(true)
    })

    it('stays gone when the session exits before the start returns', async () => {
        const probe = new Probe()
        const hand = handTask({ held: true })
        const opening = probe.open(hand.task)
        await Promise.resolve()
        hand.session().handlers.onExit(cliText('crashed'))
        hand.release()
        await opening
        expect(probe.phaseName).toBe('gone')
        expect(probe.exits).toEqual(['crashed'])
    })
})

describe('beginReply', () => {
    it('takes the turn from waiting', async () => {
        const { probe } = await openProbe()
        probe.begin()
        expect(probe.phaseName).toBe('replying')
        expect(probe.busy).toBe(true)
    })

    it('refuses a second reply while one is in progress', async () => {
        const { probe } = await openProbe()
        probe.begin()
        expect(() => probe.begin()).toThrow('Wait for the reply before sending another message.')
    })

    it("says the feature's own ended message once the session is gone", async () => {
        const { probe } = await openProbe()
        probe.stop()
        expect(() => probe.begin()).toThrow('This interview has ended.')
    })

    it('refuses before the session is open', () => {
        expect(() => new Probe().begin()).toThrow('This interview has ended.')
    })
})

describe('reply text', () => {
    it('passes streamed pieces on and drops the whole copy that follows', async () => {
        const { probe, session } = await openProbe()
        probe.begin()
        probe.turn('hi')
        session.handlers.onTextDelta('Hel')
        session.handlers.onTextDelta('lo')
        session.handlers.onAssistantText('Hello')
        expect(probe.texts).toEqual(['Hel', 'lo'])
    })

    it('passes the whole text on when nothing was streamed', async () => {
        const { probe, session } = await openProbe()
        probe.begin()
        probe.turn('hi')
        session.handlers.onAssistantText('Hello')
        expect(probe.texts).toEqual(['Hello'])
    })

    it('forgets the stream on each new turn, fix-ups included', async () => {
        const { probe, session } = await openProbe()
        probe.begin()
        probe.turn('hi')
        session.handlers.onTextDelta('Streamed')
        probe.turn('fix it')
        session.handlers.onAssistantText('Whole')
        expect(probe.texts).toEqual(['Streamed', 'Whole'])
        expect(session.sent).toEqual(['hi', 'fix it'])
    })

    it('hands every turn end to the feature', async () => {
        const { probe, session } = await openProbe()
        probe.begin()
        session.handlers.onTurnEnd(TURN_END)
        expect(probe.turnEnds).toBe(1)
    })
})

describe('reply tokens', () => {
    it('counts from the reply start, fix-up turns included', async () => {
        const { probe, session } = await openProbe()
        session.tokens = { inputTokens: 100, outputTokens: 10 }
        probe.begin()
        probe.turn('hi')
        session.tokens = { inputTokens: 150, outputTokens: 30 }
        probe.turn('fix it')
        session.tokens = { inputTokens: 220, outputTokens: 45 }
        expect(probe.tokens()).toEqual({ inputTokens: 120, outputTokens: 35 })
        expect(probe.end()).toEqual({ inputTokens: 120, outputTokens: 35 })
    })

    it('counts from zero when the session had reported none before the reply', async () => {
        const { probe, session } = await openProbe()
        probe.begin()
        session.tokens = { inputTokens: 5, outputTokens: 2 }
        expect(probe.tokens()).toEqual({ inputTokens: 5, outputTokens: 2 })
    })

    it('is null between replies', async () => {
        const { probe, session } = await openProbe()
        session.tokens = { inputTokens: 5, outputTokens: 2 }
        expect(probe.tokens()).toBeNull()
    })
})

describe('endReply', () => {
    it('gives the turn back', async () => {
        const { probe } = await openProbe()
        probe.begin()
        probe.end()
        expect(probe.phaseName).toBe('waiting')
        expect(probe.busy).toBe(false)
    })

    it('does nothing when no reply is in progress', async () => {
        const { probe } = await openProbe()
        expect(probe.end()).toBeNull()
        expect(probe.phaseName).toBe('waiting')
    })
})

describe('the reply sub-state', () => {
    it('exists only while replying', async () => {
        const { probe } = await openProbe()
        expect(probe.current).toBeNull()
        probe.begin(1)
        expect(probe.current).toEqual({ n: 1 })
        probe.end()
        expect(probe.current).toBeNull()
    })

    it('is fresh for each reply', async () => {
        const { probe } = await openProbe()
        probe.begin(1)
        probe.current!.n = 9
        probe.end()
        probe.begin(2)
        expect(probe.current).toEqual({ n: 2 })
    })

    it('is gone once the session exits mid-reply', async () => {
        const { probe } = await openProbe()
        probe.begin()
        probe.stop()
        expect(probe.current).toBeNull()
        expect(probe.busy).toBe(false)
        expect(probe.isLive).toBe(false)
    })
})

describe('the fix-up loop', () => {
    it('sends what failed back up to the limit, telling the prompt which try is the last', async () => {
        const { probe, session } = await openProbe()
        probe.begin()
        const fixUps = new FixUps(2)
        const lasts: boolean[] = []
        const prompt = (last: boolean) => {
            lasts.push(last)
            return `fix ${lasts.length}`
        }
        expect(probe.fixUp(fixUps, prompt)).toBe(true)
        expect(probe.fixUp(fixUps, prompt)).toBe(true)
        expect(probe.fixUp(fixUps, prompt)).toBe(false)
        expect(session.sent).toEqual(['fix 1', 'fix 2'])
        expect(lasts).toEqual([false, true])
        expect(probe.busy).toBe(true)
    })
})

describe('exit', () => {
    it('tells the feature once and leaves it gone', async () => {
        const { probe, session } = await openProbe()
        session.handlers.onExit(cliText('crashed'))
        expect(probe.exits).toEqual(['crashed'])
        expect(probe.phaseName).toBe('gone')
    })

    it('stop on a gone session does nothing', async () => {
        const { probe, session } = await openProbe()
        probe.stop()
        session.stopped = false
        probe.stop()
        expect(session.stopped).toBe(false)
    })
})

describe('AiConversations', () => {
    const ID = '3f0c7a52-9d1e-4b1a-8c55-0a1b2c3d4e5f'

    it('frees the id before the feature hears the exit', async () => {
        const registry = new AiConversations<Probe>(PROBE_ERRORS)
        const probe = new Probe()
        probe.registry = registry
        const hand = handTask()
        await registry.start(ID, () =>
            Promise.resolve({ conversation: probe, task: hand.task, begin: () => probe.begin() }),
        )
        expect(registry.get(ID)).toBe(probe)
        registry.stop(ID)
        expect(probe.heldAtExit).toBe(false)
        expect(() => registry.get(ID)).toThrow('This interview has ended.')
    })

    const OTHER = '9b2e6d10-4c3a-4f7e-9a8b-1c2d3e4f5a6b'
    const KEY = '11111111-1111-4111-8111-111111111111'

    /** Starts a probe under `id`, about `key`. */
    async function startKeyed(registry: AiConversations<Probe>, id: string, key: string | null) {
        const probe = new Probe()
        const hand = handTask()
        await registry.start(id, () =>
            Promise.resolve({ conversation: probe, key, task: hand.task, begin: () => {} }),
        )
        return { probe, session: hand.session() }
    }

    // sc-290: main finds a document's chat by its id, whichever session it is on.
    it('finds a conversation by its key until its session is gone', async () => {
        const registry = new AiConversations<Probe>(PROBE_ERRORS)
        const { probe, session } = await startKeyed(registry, ID, KEY)
        expect(registry.find(KEY)).toBe(probe)
        session.stop()
        expect(registry.find(KEY)).toBeUndefined()
    })

    it('keeps one conversation per key: a new session replaces the old', async () => {
        const registry = new AiConversations<Probe>(PROBE_ERRORS)
        const old = await startKeyed(registry, ID, KEY)
        const next = await startKeyed(registry, OTHER, KEY)
        expect(old.session.stopped).toBe(true)
        expect(registry.find(KEY)).toBe(next.probe)
        expect(registry.get(OTHER)).toBe(next.probe)
    })

    it("keeps the new session's key when the old one's exit comes late", async () => {
        const registry = new AiConversations<Probe>(PROBE_ERRORS)
        const old = await startKeyed(registry, ID, KEY)
        // An exit that waits for the process, as a real one does.
        old.session.stop = () => {
            old.session.stopped = true
        }
        const next = await startKeyed(registry, OTHER, KEY)
        old.session.handlers.onExit(null)
        expect(registry.find(KEY)).toBe(next.probe)
    })

    it('counts only the registries of chats the user opened, starting ones included', async () => {
        const before = liveUserChats()
        const chats = new AiConversations<Probe>(CHAT_ERRORS, { userChat: true })
        const interviews = new AiConversations<Probe>(PROBE_ERRORS)
        await startKeyed(chats, ID, null)
        await startKeyed(interviews, ID, null)
        const probe = new Probe()
        const held = handTask({ held: true })
        const starting = chats.start(OTHER, () =>
            Promise.resolve({ conversation: probe, task: held.task, begin: () => {} }),
        )
        expect(liveUserChats() - before).toBe(2)
        held.release()
        await starting
        chats.stopAll()
        interviews.stopAll()
        expect(liveUserChats()).toBe(before)
    })

    // The window going away calls this; every feature's conversations ran on with no page to show them (sc-227).
    it("stops every registry's conversations when the page is gone, starting ones too", async () => {
        const chats = new AiConversations<Probe>(CHAT_ERRORS)
        const interviews = new AiConversations<Probe>(PROBE_ERRORS)
        const chat = new Probe()
        const chatHand = handTask()
        await chats.start(ID, () =>
            Promise.resolve({ conversation: chat, task: chatHand.task, begin: () => chat.begin() }),
        )
        const interview = new Probe()
        const interviewHand = handTask({ held: true })
        let begun = false
        const starting = interviews.start(ID, () =>
            Promise.resolve({
                conversation: interview,
                task: interviewHand.task,
                begin: () => (begun = true),
            }),
        )
        await vi.waitFor(() => expect(interviewHand.session()).toBeDefined())

        stopAllConversations()
        interviewHand.release()
        await starting

        expect(chatHand.session().stopped).toBe(true)
        expect(() => chats.get(ID)).toThrow('This chat has ended.')
        expect(interviewHand.session().stopped).toBe(true)
        expect(begun).toBe(false)
    })
})

// The trace is told what main's own canary gate and filters did, so it can't show a block
// as shown that the chat hid, or the reverse.
describe('the dev trace', () => {
    afterEach(() => setAiTraceSink(null))

    function traced() {
        const events: AiTraceEvent[] = []
        setAiTraceSink((event) => events.push(event))
        return events
    }

    /** Each turn and each reply, the reply's pieces joined, as the renderer keeps them. */
    function entries(events: AiTraceEvent[]) {
        const out: { type: string; spans: AiTraceSpan[] }[] = []
        for (const event of events) {
            if (event.type === 'start') continue
            const last = out.at(-1)
            if (event.type === 'output' && last?.type === 'output')
                appendSpans(last.spans, event.spans)
            else out.push({ type: event.type, spans: appendSpans([], event.spans) })
        }
        return out
    }

    /** Plays the model the way startAiSession hands a reply on: through a canary gate. */
    function model(session: HandSession) {
        const gate = new CanaryGate((kind, text) => session.handlers.onTraceSpan?.(kind, text))
        return {
            say(...chunks: string[]) {
                for (const chunk of chunks) {
                    const passed = gate.push(chunk)
                    if (passed) session.handlers.onTextDelta(passed)
                }
            },
            end() {
                gate.end()
                session.handlers.onTurnEnd(TURN_END)
            },
        }
    }

    const hide = () => new TaggedBlockFilter('<hide>', '</hide>')

    it('sends nothing while no sink is set', async () => {
        const events = traced()
        setAiTraceSink(null)
        const { probe, session } = await openProbe()
        probe.begin(0, hide())
        probe.turn('hi')
        model(session).say(`${CANARY}\nHello`)
        expect(events).toEqual([])
    })

    it('opens with what the session runs on', async () => {
        const events = traced()
        await openProbe()
        expect(events).toEqual([
            { sessionId: 'probe', type: 'start', systemPrompt: 'Be a probe.', model: 'Hand Large' },
        ])
    })

    it("marks the user's words in a turn as shown and the app's text around them as system", async () => {
        const { probe } = await openProbe()
        const events = traced()
        probe.begin()
        probe.turn(joinTurn(['Context.', userTurn('hi'), 'Footer.']))
        probe.turn('Fix your blocks.')
        expect(events).toEqual([
            {
                sessionId: 'probe',
                type: 'input',
                spans: [
                    { kind: 'system', text: 'Context.\n\n' },
                    { kind: 'shown', text: 'hi' },
                    { kind: 'system', text: '\n\nFooter.' },
                ],
            },
            {
                sessionId: 'probe',
                type: 'input',
                spans: [{ kind: 'system', text: 'Fix your blocks.' }],
            },
        ])
    })

    it('marks the canary and each block hidden and the rest shown, in order', async () => {
        const { probe, session } = await openProbe()
        const events = traced()
        probe.begin(0, hide())
        probe.turn('hi')
        const reply = model(session)
        reply.say(`${CANARY}\nBefore <hide>x</hide> after`)
        reply.end()
        expect(entries(events)).toEqual([
            { type: 'input', spans: [{ kind: 'system', text: 'hi' }] },
            {
                type: 'output',
                spans: [
                    { kind: 'hidden', text: `${CANARY}\n` },
                    { kind: 'shown', text: 'Before ' },
                    { kind: 'hidden', text: '<hide>x</hide>' },
                    { kind: 'shown', text: ' after' },
                ],
            },
        ])
    })

    it('marks a reply streamed a character at a time the same as one sent whole', async () => {
        const text = `${CANARY} Hi <hide>a</hide> <hi <hide>b`
        const run = async (chunks: string[]) => {
            const { probe, session } = await openProbe()
            const events = traced()
            probe.begin(0, hide())
            probe.turn('hi')
            const reply = model(session)
            reply.say(...chunks)
            reply.end()
            return entries(events)
        }
        const whole = await run([text])
        expect(await run([...text])).toEqual(whole)
        // A tail that looked like half a tag is let go at the end; a block left open stays hidden.
        expect(whole[1]!.spans).toEqual([
            { kind: 'hidden', text: `${CANARY} ` },
            { kind: 'shown', text: 'Hi ' },
            { kind: 'hidden', text: '<hide>a</hide>' },
            { kind: 'shown', text: ' <hi ' },
            { kind: 'hidden', text: '<hide>b' },
        ])
    })

    it('sends a piece only once the filters have settled it', async () => {
        const { probe, session } = await openProbe()
        const events = traced()
        probe.begin(0, hide())
        probe.turn('hi')
        model(session).say(`${CANARY}\nOn it. <hi`)
        // "<hi" may open a block, so the filter holds it and the trace waits with it.
        expect(entries(events)[1]!.spans).toEqual([
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'On it. ' },
        ])
    })

    it('hides all of a reply with no canary', async () => {
        const { probe, session } = await openProbe()
        const events = traced()
        probe.begin(0, hide())
        probe.turn('hi')
        const reply = model(session)
        reply.say('Sure! ', '<hide>x</hide>')
        reply.end()
        expect(entries(events)[1]!.spans).toEqual([
            { kind: 'hidden', text: 'Sure! <hide>x</hide>' },
        ])
    })

    it('sends a reply before the fix-up turn that follows it', async () => {
        const { probe, session } = await openProbe()
        const events = traced()
        probe.begin(0, hide())
        probe.turn('hi')
        const reply = model(session)
        reply.say(`${CANARY}\nDone <hi`)
        reply.end()
        probe.turn('Fix it.')
        expect(entries(events).map((e) => e.type)).toEqual(['input', 'output', 'input'])
        expect(entries(events)[1]!.spans.at(-1)).toEqual({ kind: 'shown', text: 'Done <hi' })
    })

    it('marks text outside a reply as shown, since no filter took it', async () => {
        const { session } = await openProbe()
        const events = traced()
        const reply = model(session)
        reply.say(`${CANARY}\nLate <hide>x</hide>`)
        reply.end()
        expect(entries(events)).toEqual([
            {
                type: 'output',
                spans: [
                    { kind: 'hidden', text: `${CANARY}\n` },
                    { kind: 'shown', text: 'Late <hide>x</hide>' },
                ],
            },
        ])
    })
})

describe('AI_CONVERSATION_TRANSITIONS', () => {
    /** Every move a set of whole conversations makes, as "from>to". */
    async function movesSeen() {
        const seen = new Set<string>()
        const step = async (probe: Probe, act: () => unknown) => {
            const from: AiConversationPhaseName = probe.phaseName
            try {
                await act()
            } catch {
                // A failed start still moves; the move is what this records.
            }
            seen.add(`${from}>${probe.phaseName}`)
        }

        // Open, reply with a fix-up turn, end, reply again, stop mid-reply.
        const a = new Probe()
        await step(a, () => a.open(handTask().task))
        await step(a, () => a.begin())
        await step(a, () => a.turn('fix it'))
        await step(a, () => a.end())
        await step(a, () => a.begin())
        await step(a, () => a.stop())

        // Stopped while waiting.
        const b = new Probe()
        await step(b, () => b.open(handTask().task))
        await step(b, () => b.stop())

        // A start that fails.
        const c = new Probe()
        const failing = { start: () => Promise.reject(new Error('no')) } as unknown as AiTask
        await step(c, () => c.open(failing))
        return seen
    }

    it('lets whole conversations through, and every move it lists happens', async () => {
        const seen = await movesSeen()
        const listed = Object.entries(AI_CONVERSATION_TRANSITIONS).flatMap(([from, tos]) =>
            tos.map((to) => `${from}>${to}`),
        )
        for (const move of seen) expect(listed).toContain(move)
        expect(listed.filter((m) => !seen.has(m))).toEqual([])
    })

    it('is gone after a start that fails, and passes the failure on', async () => {
        const probe = new Probe()
        const failing = { start: () => Promise.reject(new Error('no')) } as unknown as AiTask
        await expect(probe.open(failing)).rejects.toThrow('no')
        expect(probe.phaseName).toBe('gone')
    })

    it('has no way out of gone', () => {
        expect(AI_CONVERSATION_TRANSITIONS.gone).toEqual([])
    })

    it('throws on a move the table lacks', async () => {
        const { session } = await openProbe()
        session.handlers.onExit(null)
        // A second exit would move gone to gone.
        expect(() => session.handlers.onExit(null)).toThrow(
            "An AI conversation can't go from gone to gone.",
        )
    })

    it('never reopens a session that exited during the start', async () => {
        const probe = new Probe()
        const hand = handTask({ held: true })
        const opening = probe.open(hand.task)
        await Promise.resolve()
        hand.session().handlers.onExit(null)
        hand.release()
        await expect(opening).resolves.toBeUndefined()
        expect(probe.phaseName).toBe('gone')
    })
})
