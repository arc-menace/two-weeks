// "Tailor with AI" (sc-293) over stand-ins for the chat and the claim check: the steps run
// in order, shortening only when the result is over the page limit, the claim check once at
// the end, and a stop or a failure at any step ends the run with the chat left usable.
// With review on (sc-291) the run is checked against the real chat: its turns build one proposal.
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import { createResumeChat, type ResumeChatStatus } from '../../../src/composables/resumeChat'
import type { ResumeChatEventBody } from '../../../src/shared/resumeChat'
import { fakeApi } from '../helpers/api'
import {
    createResumeTailor,
    startTailoring,
    whenRendered,
    TAILOR_MESSAGE,
    type RenderedState,
    type TailorChat,
    type TailorClaimCheck,
    type TailorOutcome,
} from '../../../src/composables/resumeTailor'

/** A chat whose replies the test ends; `calls` records what reached it, in order. */
function fakeChat(calls: string[]) {
    const status = ref<ResumeChatStatus>('idle')
    const error = ref<string | null>(null)
    let accept = true
    const chat: TailorChat = {
        status: computed(() => status.value),
        error: computed(() => error.value),
        send: vi.fn((text: string, { shorten = false } = {}) => {
            calls.push(shorten ? `send ${text} (shorten)` : `send ${text}`)
            if (!accept) {
                error.value = 'The AI tool could not start.'
                return Promise.resolve(false)
            }
            error.value = null
            status.value = 'replying'
            return Promise.resolve(true)
        }),
        stop: vi.fn(() => {
            calls.push('stop chat')
            status.value = 'stopped'
            return Promise.resolve()
        }),
        reset: vi.fn(() => {
            calls.push('reset')
            status.value = 'idle'
            error.value = null
            return Promise.resolve()
        }),
    }
    return {
        chat,
        status,
        /** The reply ends with the user's turn, showing `failure` if given. */
        answer(failure: string | null = null) {
            error.value = failure
            status.value = 'waiting'
        },
        /** The session ends mid-reply, as when the AI tool exits. */
        die(failure: string) {
            error.value = failure
            status.value = 'stopped'
        },
        refuse() {
            accept = false
        },
    }
}

/** A claim check whose run the test ends. */
function fakeCheck(calls: string[]) {
    const error = ref<string | null>(null)
    let finish: () => void = () => {}
    const check: TailorClaimCheck = {
        error: computed(() => error.value),
        run: vi.fn(() => {
            calls.push('check claims')
            return new Promise<void>((resolve) => (finish = resolve))
        }),
        stop: vi.fn(() => {
            calls.push('stop check')
            finish()
        }),
        clear: vi.fn(() => void calls.push('clear check')),
    }
    return {
        check,
        done(failure: string | null = null) {
            error.value = failure
            finish()
        },
    }
}

function setup({ limit = null as number | null } = {}) {
    const calls: string[] = []
    const chat = fakeChat(calls)
    const check = fakeCheck(calls)
    let measured: (limit: number | null) => void = () => {}
    const signals: AbortSignal[] = []
    const overLimit = vi.fn((signal: AbortSignal) => {
        calls.push('measure')
        signals.push(signal)
        return new Promise<number | null>((resolve) => {
            measured = resolve
            signal.addEventListener('abort', () => resolve(null))
        })
    })
    const tailor = createResumeTailor({ chat: chat.chat, claimCheck: check.check, overLimit })
    let outcome: TailorOutcome | null | undefined
    const run = async () => {
        void tailor.start().then((o) => (outcome = o))
        await flushPromises()
    }
    return {
        calls,
        chat,
        check,
        tailor,
        signals,
        run,
        outcome: () => outcome,
        /** The measure step reports the limit, `limit` unless given. */
        async measure(over: number | null = limit) {
            measured(over)
            await flushPromises()
        },
        async answer(failure: string | null = null) {
            chat.answer(failure)
            await flushPromises()
        },
        async checked(failure: string | null = null) {
            check.done(failure)
            await flushPromises()
        },
    }
}

describe('the steps', () => {
    it('tailors in a fresh conversation, measures, then checks claims, skipping the shortening within the limit', async () => {
        const t = setup()
        await t.run()
        expect(t.tailor.step.value).toBe('tailoring')
        await t.answer()
        expect(t.tailor.step.value).toBe('length')
        await t.measure(null)
        expect(t.tailor.step.value).toBe('claims')
        await t.checked()
        expect(t.calls).toEqual([
            'clear check',
            'reset',
            `send ${TAILOR_MESSAGE}`,
            'measure',
            'check claims',
        ])
        expect(t.outcome()).toBe('done')
        expect(t.tailor.running.value).toBe(false)
        expect(t.tailor.step.value).toBeNull()
    })

    it('shortens to the limit when the result is over it, in the same conversation', async () => {
        const t = setup()
        await t.run()
        await t.answer()
        await t.measure(2)
        expect(t.tailor.step.value).toBe('length')
        expect(t.calls.at(-1)).toBe('send Shorten to 2 pages (shorten)')
        expect(t.chat.chat.reset).toHaveBeenCalledTimes(1)
        await t.answer()
        expect(t.tailor.step.value).toBe('claims')
        await t.checked()
        expect(t.outcome()).toBe('done')
    })

    it('says "page" for a one page limit', async () => {
        const t = setup()
        await t.run()
        await t.answer()
        await t.measure(1)
        expect(t.calls.at(-1)).toBe('send Shorten to 1 page (shorten)')
    })

    it('checks claims once, only after the last reply has ended', async () => {
        const t = setup()
        await t.run()
        await t.answer()
        await t.measure(2)
        expect(t.check.check.run).not.toHaveBeenCalled()
        await t.answer()
        await t.checked()
        expect(t.check.check.run).toHaveBeenCalledTimes(1)
        expect(t.check.check.run).toHaveBeenCalledWith('tailor')
    })

    it('locks the document while it is written and measured, not while claims are checked', async () => {
        const t = setup()
        await t.run()
        expect(t.tailor.locked.value).toBe(true)
        await t.answer()
        expect(t.tailor.locked.value).toBe(true)
        await t.measure(null)
        expect(t.tailor.locked.value).toBe(false)
        expect(t.tailor.running.value).toBe(true)
    })

    it("doesn't start while a run or a reply is going", async () => {
        const t = setup()
        await t.run()
        expect(await t.tailor.start()).toBeNull()
        await t.answer()
        await t.measure(null)
        await t.checked()

        t.chat.status.value = 'replying'
        expect(await t.tailor.start()).toBeNull()
        expect(t.chat.chat.send).toHaveBeenCalledTimes(1)
    })
})

describe('stopping', () => {
    it('while tailoring stops the reply, and goes no further', async () => {
        const t = setup()
        await t.run()
        t.tailor.stop()
        await flushPromises()
        expect(t.outcome()).toBe('stopped')
        expect(t.calls.at(-1)).toBe('stop chat')
        expect(t.check.check.run).not.toHaveBeenCalled()
        expect(t.tailor.running.value).toBe(false)
    })

    it('stops a reply that starts only after the Stop, as a send waiting on the style does', async () => {
        const t = setup()
        let started: (ok: boolean) => void = () => {}
        vi.mocked(t.chat.chat.send).mockImplementationOnce(
            () => new Promise<boolean>((resolve) => (started = resolve)),
        )
        await t.run()
        t.tailor.stop()
        expect(t.chat.chat.stop).not.toHaveBeenCalled()
        t.chat.status.value = 'replying'
        started(true)
        await flushPromises()
        expect(t.chat.chat.stop).toHaveBeenCalledTimes(1)
        expect(t.outcome()).toBe('stopped')
    })

    it('while measuring ends the measure and sends nothing', async () => {
        const t = setup()
        await t.run()
        await t.answer()
        t.tailor.stop()
        await flushPromises()
        expect(t.signals[0].aborted).toBe(true)
        expect(t.outcome()).toBe('stopped')
        expect(t.chat.chat.send).toHaveBeenCalledTimes(1)
        expect(t.chat.chat.stop).not.toHaveBeenCalled()
        expect(t.check.check.run).not.toHaveBeenCalled()
    })

    it('while shortening stops that reply', async () => {
        const t = setup()
        await t.run()
        await t.answer()
        await t.measure(2)
        t.tailor.stop()
        await flushPromises()
        expect(t.outcome()).toBe('stopped')
        expect(t.chat.chat.stop).toHaveBeenCalledTimes(1)
        expect(t.check.check.run).not.toHaveBeenCalled()
    })

    it('while checking claims stops the check', async () => {
        const t = setup()
        await t.run()
        await t.answer()
        await t.measure(null)
        t.tailor.stop()
        await flushPromises()
        expect(t.calls.at(-1)).toBe('stop check')
        expect(t.outcome()).toBe('stopped')
        expect(t.chat.chat.stop).not.toHaveBeenCalled()
    })

    it("ends when the chat's own Stop ends the reply", async () => {
        const t = setup()
        await t.run()
        await t.chat.chat.stop()
        await flushPromises()
        expect(t.outcome()).toBe('stopped')
        expect(t.chat.chat.send).toHaveBeenCalledTimes(1)
    })

    it('can run again after a stop', async () => {
        const t = setup()
        await t.run()
        t.tailor.stop()
        await flushPromises()
        await t.run()
        expect(t.tailor.step.value).toBe('tailoring')
        expect(t.chat.chat.send).toHaveBeenCalledTimes(2)
    })

    it('ends on dispose without stopping the reply, which runs on', async () => {
        const t = setup()
        await t.run()
        t.tailor.dispose()
        await flushPromises()
        expect(t.outcome()).toBe('stopped')
        expect(t.chat.chat.stop).not.toHaveBeenCalled()
        expect(t.tailor.running.value).toBe(false)
    })
})

describe('a failed step', () => {
    it('ends the run when the chat refuses the message', async () => {
        const t = setup()
        t.chat.refuse()
        await t.run()
        expect(t.outcome()).toBe('failed')
        expect(t.check.check.run).not.toHaveBeenCalled()
    })

    it('ends the run when the tailoring reply ends with an error', async () => {
        const t = setup()
        await t.run()
        await t.answer('Claude Code needs you to sign in again.')
        expect(t.outcome()).toBe('failed')
        expect(t.calls).not.toContain('measure')
    })

    it('ends the run when the session dies with an error', async () => {
        const t = setup()
        await t.run()
        await t.answer()
        await t.measure(2)
        t.chat.die('The AI tool exited.')
        await flushPromises()
        expect(t.outcome()).toBe('failed')
        expect(t.check.check.run).not.toHaveBeenCalled()
    })

    it('reports a failed claim check', async () => {
        const t = setup()
        await t.run()
        await t.answer()
        await t.measure(null)
        await t.checked('The check failed.')
        expect(t.outcome()).toBe('failed')
    })
})

describe('startTailoring', () => {
    it('copies the master for an application with no resume, then opens the copy', async () => {
        const calls: string[] = []
        const path = await startTailoring(
            { trackerId: 'app-1', path: null },
            {
                create: (id) => {
                    calls.push(`create ${id}`)
                    return Promise.resolve('jobs/Acme - Engineer/Resume')
                },
                open: (to) => Promise.resolve(void calls.push(`open ${to}`)),
            },
        )
        expect(calls).toEqual(['create app-1', 'open jobs/Acme - Engineer/Resume'])
        expect(path).toBe('jobs/Acme - Engineer/Resume')
    })

    it('opens a linked resume as it is', async () => {
        const create = vi.fn()
        const open = vi.fn().mockResolvedValue(undefined)
        await startTailoring({ trackerId: 'app-1', path: 'jobs/Acme/Resume' }, { create, open })
        expect(create).not.toHaveBeenCalled()
        expect(open).toHaveBeenCalledWith('jobs/Acme/Resume')
    })

    it('opens nothing when the copy fails', async () => {
        const open = vi.fn()
        const failing = startTailoring(
            { trackerId: 'app-1', path: null },
            { create: () => Promise.reject(new Error('No default resume template.')), open },
        )
        await expect(failing).rejects.toThrow('No default resume template.')
        expect(open).not.toHaveBeenCalled()
    })
})

describe('whenRendered', () => {
    function doc(state: RenderedState) {
        const rendered = reactive({ ...state, gone: false })
        const rerender = vi.fn(() => {
            rendered.rendering = true
        })
        const read = () => (rendered.gone ? null : rendered)
        return { rendered, rerender, read }
    }

    it('waits for the render in progress', async () => {
        const d = doc({ rendering: true, outOfDate: false })
        let done: boolean | undefined
        void whenRendered(d.read, d.rerender, new AbortController().signal).then(
            (ok) => (done = ok),
        )
        await flushPromises()
        expect(done).toBeUndefined()
        d.rendered.rendering = false
        await flushPromises()
        expect(done).toBe(true)
        expect(d.rerender).not.toHaveBeenCalled()
    })

    it('asks for a render when auto-render left the text out of date', async () => {
        const d = doc({ rendering: false, outOfDate: true })
        let done: boolean | undefined
        void whenRendered(d.read, d.rerender, new AbortController().signal).then(
            (ok) => (done = ok),
        )
        await flushPromises()
        expect(d.rerender).toHaveBeenCalledTimes(1)
        Object.assign(d.rendered, { rendering: false, outOfDate: false })
        await flushPromises()
        expect(done).toBe(true)
    })

    it('gives up when the document is gone or the run stops', async () => {
        const gone = doc({ rendering: true, outOfDate: false })
        const waiting = whenRendered(gone.read, gone.rerender, new AbortController().signal)
        gone.rendered.gone = true
        gone.rendered.rendering = false
        expect(await waiting).toBe(false)

        const stopped = doc({ rendering: true, outOfDate: false })
        const controller = new AbortController()
        const aborting = whenRendered(stopped.read, stopped.rerender, controller.signal)
        controller.abort()
        expect(await aborting).toBe(false)
    })
})

describe('with review on (sc-291)', () => {
    const DOC = '# Ada\n\n- built tools\n- led a team\n'
    const TAILORED = '# Ada\n\n- built triage tools\n- led a team of five\n'
    const SHORT = '# Ada\n\n- built triage tools\n'

    it('builds one proposal, shortens it by its checked page count, and checks its claims', async () => {
        const api = fakeApi()
        api.startResumeChat.mockResolvedValue({ liveChats: 1 })
        api.sendResumeChatMessage.mockResolvedValue(undefined)
        api.stopResumeChat.mockResolvedValue(undefined)
        let buffer = DOC
        const chat = createResumeChat({
            api,
            read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId: 'app-1' }),
            write: (text) => (buffer = text),
            focused: () => true,
            review: () => true,
        })
        const checked: string[] = []
        const tailor = createResumeTailor({
            chat,
            claimCheck: {
                error: computed(() => null),
                // As the tabs read it: the document with the waiting edits laid over it.
                run: () => Promise.resolve(void checked.push(chat.proposedFiles().document)),
                stop: () => {},
                clear: () => {},
            },
            // As the tabs measure a proposal: by the page count main's check rendered for it.
            overLimit: () => Promise.resolve((chat.proposal.value?.pages ?? 0) > 1 ? 1 : null),
        })
        const emit = (body: ResumeChatEventBody) =>
            api.emit('onResumeChatEvent', {
                ...body,
                sessionId: api.startResumeChat.mock.calls.at(-1)![0],
            })

        let outcome: TailorOutcome | null = null
        void tailor.start().then((o) => (outcome = o))
        await flushPromises()
        emit({ type: 'document', text: TAILORED })
        emit({ type: 'checked', pages: 2 })
        emit({ type: 'turnEnd' })
        await flushPromises()

        expect(api.sendResumeChatMessage).toHaveBeenCalledTimes(1)
        expect(api.sendResumeChatMessage.mock.calls[0][1]).toMatchObject({
            message: 'Shorten to 1 page',
            text: TAILORED,
            shorten: true,
        })
        emit({ type: 'document', text: SHORT })
        emit({ type: 'turnEnd' })
        await flushPromises()

        expect(checked).toEqual([SHORT])
        expect(buffer).toBe(DOC)
        expect(chat.proposal.value?.files.document?.text).toBe(SHORT)
        expect(outcome).toBe('done')
        chat.dispose()
    })
})
