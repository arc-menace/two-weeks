// The renderer's store of the dev trace: what it keeps of each session, when it listens
// to main at all, and the switch that shows it. A wrong fold shows a reply under the
// wrong turn; a collector left on sends every chat's raw text across with nobody asking.
import { effectScope, nextTick, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiTraceEvent, AiTraceEventBody, AiTraceKind } from '../../../src/shared/aiTrace'
import { fakeApi, type FakeApi } from '../helpers/api'

// Both hold module state read at load, so each test gets fresh copies of the pair.
async function load() {
    vi.resetModules()
    const dev = await import('../../../src/composables/devFeatures')
    const trace = await import('../../../src/composables/aiTrace')
    return { ...trace, devFeaturesEnabled: dev.devFeaturesEnabled }
}

const START: AiTraceEventBody = {
    type: 'start',
    systemPrompt: 'Be brief.',
    model: 'Fake Large',
}

const event = (body: AiTraceEventBody, sessionId = 'a'): AiTraceEvent => ({ ...body, sessionId })

/** A turn of the app's own text. */
const input = (text: string) => ({ type: 'input', spans: [{ kind: 'system', text }] }) as const
/** A piece of a reply of one kind. */
const output = (text: string, kind: AiTraceKind = 'shown') =>
    ({ type: 'output', spans: [{ kind, text }] }) as const

let api: FakeApi
let scope: EffectScope

beforeEach(() => {
    localStorage.clear()
    api = fakeApi()
    api.setAiTrace.mockResolvedValue(undefined)
    scope = effectScope()
})

afterEach(() => scope.stop())

describe('recording', () => {
    it('opens a session on its start and appends turns and replies in order', async () => {
        const trace = await load()
        trace.recordAiTrace(event(START))
        const turn = {
            type: 'input',
            spans: [
                { kind: 'system', text: 'Context.\n\n' },
                { kind: 'shown', text: 'hi' },
            ],
        } as const
        trace.recordAiTrace(event(turn))
        trace.recordAiTrace(event(output('Hello')))
        trace.recordAiTrace(event(input('Fix it.')))
        expect(trace.aiTraceSessions(['a'])).toEqual([
            {
                id: 'a',
                systemPrompt: 'Be brief.',
                model: 'Fake Large',
                entries: [turn, output('Hello'), input('Fix it.')],
            },
        ])
    })

    it('joins the pieces of a reply into one entry until the next turn', async () => {
        const trace = await load()
        trace.recordAiTrace(event(START))
        trace.recordAiTrace(event(input('hi')))
        trace.recordAiTrace(event(output('🐤\n', 'hidden')))
        trace.recordAiTrace(event(output('Hel')))
        trace.recordAiTrace(event(output('lo')))
        trace.recordAiTrace(event(input('again')))
        trace.recordAiTrace(event(output('Yes')))
        expect(trace.aiTraceSessions(['a'])[0].entries).toEqual([
            input('hi'),
            {
                type: 'output',
                spans: [
                    { kind: 'hidden', text: '🐤\n' },
                    { kind: 'shown', text: 'Hello' },
                ],
            },
            input('again'),
            output('Yes'),
        ])
    })

    it('drops events for a session whose start it never saw', async () => {
        const trace = await load()
        trace.recordAiTrace(event(input('hi')))
        trace.recordAiTrace(event(output('Hello')))
        expect(trace.aiTraceSessions(['a'])).toEqual([])
    })

    it("gives a chat's sessions in the order asked, skipping any not traced", async () => {
        const trace = await load()
        trace.recordAiTrace(event(START, 'a'))
        trace.recordAiTrace(event(START, 'b'))
        expect(trace.aiTraceSessions(['b', 'missing', 'a']).map((s) => s.id)).toEqual(['b', 'a'])
    })

    it('drops the oldest session past the cap', async () => {
        const trace = await load()
        for (let i = 0; i <= trace.MAX_AI_TRACE_SESSIONS; i++) {
            trace.recordAiTrace(event(START, `s${i}`))
        }
        expect(trace.aiTraceSessions(['s0'])).toEqual([])
        expect(trace.aiTraceSessions(['s1', `s${trace.MAX_AI_TRACE_SESSIONS}`])).toHaveLength(2)
    })

    it('reports growth with each entry and each piece of a reply', async () => {
        const trace = await load()
        trace.recordAiTrace(event(START))
        const size = () => trace.aiTraceGrowth(trace.aiTraceSessions(['a']))
        const sizes = [size()]
        for (const body of [input('hi'), output('Hel'), output('lo')]) {
            trace.recordAiTrace(event(body))
            sizes.push(size())
        }
        expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
        expect(new Set(sizes).size).toBe(sizes.length)
    })

    it('reports growth when a reply starts shorter than the turn before it', async () => {
        const trace = await load()
        trace.recordAiTrace(event(START))
        const size = () => trace.aiTraceGrowth(trace.aiTraceSessions(['a']))
        trace.recordAiTrace(event(input('hi')))
        const before = size()
        trace.recordAiTrace(event(output('H')))
        expect(size()).toBeGreaterThan(before)
    })
})

describe('the collector', () => {
    it('asks main for the trace and records what arrives while developer features are on', async () => {
        const trace = await load()
        trace.devFeaturesEnabled.value = true
        scope.run(() => trace.useAiTraceCollector())
        expect(api.setAiTrace).toHaveBeenCalledExactlyOnceWith(true)
        api.emit('onAiTrace', event(START))
        expect(trace.aiTraceSessions(['a'])).toHaveLength(1)
    })

    it('tells main to stop and listens to nothing while they are off', async () => {
        const trace = await load()
        trace.devFeaturesEnabled.value = false
        scope.run(() => trace.useAiTraceCollector())
        expect(api.setAiTrace).toHaveBeenCalledExactlyOnceWith(false)
        expect(api.onAiTrace).not.toHaveBeenCalled()
    })

    it('stops listening, forgets what it kept and tells main when they turn off', async () => {
        const trace = await load()
        trace.devFeaturesEnabled.value = true
        scope.run(() => trace.useAiTraceCollector())
        api.emit('onAiTrace', event(START))
        trace.devFeaturesEnabled.value = false
        await nextTick()
        expect(api.setAiTrace).toHaveBeenLastCalledWith(false)
        expect(trace.aiTraceSessions(['a'])).toEqual([])
        api.emit('onAiTrace', event(START))
        expect(trace.aiTraceSessions(['a'])).toEqual([])
    })

    it('stops listening when its scope ends', async () => {
        const trace = await load()
        trace.devFeaturesEnabled.value = true
        scope.run(() => trace.useAiTraceCollector())
        scope.stop()
        api.emit('onAiTrace', event(START))
        expect(trace.aiTraceSessions(['a'])).toEqual([])
    })

    it('carries on when main refuses', async () => {
        api.setAiTrace.mockRejectedValue(new Error('no'))
        const trace = await load()
        trace.devFeaturesEnabled.value = true
        scope.run(() => trace.useAiTraceCollector())
        await nextTick()
        api.emit('onAiTrace', event(START))
        expect(trace.aiTraceSessions(['a'])).toHaveLength(1)
    })
})

describe('the switch', () => {
    // covers DEV-16
    it('starts off and survives a reload', async () => {
        const first = await load()
        expect(first.showFullAiMessages.value).toBe(false)
        first.showFullAiMessages.value = true
        expect((await load()).showFullAiMessages.value).toBe(true)
    })

    // covers DEV-16
    it('shows the full messages only while developer features are on too', async () => {
        const trace = await load()
        trace.showFullAiMessages.value = true
        trace.devFeaturesEnabled.value = false
        expect(trace.fullAiMessagesShown.value).toBe(false)
        trace.devFeaturesEnabled.value = true
        expect(trace.fullAiMessagesShown.value).toBe(true)
        trace.showFullAiMessages.value = false
        expect(trace.fullAiMessagesShown.value).toBe(false)
    })
})
