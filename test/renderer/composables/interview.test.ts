// The renderer half of "interview me": folds the events main pushes over
// window.api into the conversation the user sees, and drives the turn-taking
// (whose turn it is decides what the buttons may do). A wrong fold shows the
// wrong transcript; a missed unsubscribe or stale-id check lets a dead
// session write into a live one.
import { effectScope, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cliMessage } from '../helpers/models'
import { useInterview } from '../../../src/composables/interview'
import type {
    InterviewEventBody,
    InterviewStartOptions,
    InterviewExperienceFields,
    InterviewWorkingCopy,
    SavedInterview,
} from '../../../src/shared/ai'
import { fakeApi, type FakeApi } from '../helpers/api'

const OPTIONS: InterviewStartOptions = {
    model: 'claude-sonnet-5-5',
    effort: 'low',
    target: { kind: 'job', id: null },
    draft: {
        title: 'Engineer',
        companyName: null,
        startMonth: null,
        endMonth: null,
        current: false,
        description: null,
        tags: [],
    },
}

const COPY: InterviewWorkingCopy<InterviewExperienceFields> = {
    subject: {
        title: 'Engineer',
        companyName: 'Acme',
        startMonth: '2020-03',
        endMonth: null,
        current: true,
        description: null,
        tags: [],
    },
    entries: [],
}

const copyEvent = (workingCopy = COPY, changed: string[] = []): InterviewEventBody => ({
    type: 'workingCopy',
    workingCopy,
    changed,
})

let api: FakeApi
let scope: EffectScope
let interview: ReturnType<typeof useInterview>

beforeEach(() => {
    api = fakeApi()
    api.startInterview.mockResolvedValue(undefined)
    api.sendInterviewMessage.mockResolvedValue(undefined)
    api.editInterview.mockResolvedValue({ workingCopy: COPY, note: 'You edited the job' })
    api.stopInterview.mockResolvedValue(undefined)
    api.finishInterview.mockResolvedValue(undefined)
    api.deleteInterview.mockResolvedValue(undefined)
    scope = effectScope()
    interview = scope.run(() => useInterview())!
})

afterEach(() => {
    scope.stop()
})

/** The id the composable generated for the most recent start(). */
const currentId = () => api.startInterview.mock.calls.at(-1)![0]

const emit = (body: InterviewEventBody, sessionId = currentId()) =>
    api.emit('onInterviewEvent', { ...body, sessionId })

async function startWaiting() {
    await interview.start(OPTIONS)
    emit({ type: 'text', text: 'Hello' })
    emit({ type: 'turnEnd' })
}

describe('before anything starts', () => {
    it('is idle and empty', () => {
        expect(interview.status.value).toBe('idle')
        expect(interview.messages.value).toEqual([])
        expect(interview.workingCopy.value).toBeNull()
        expect(interview.error.value).toBeNull()
    })

    it('does not subscribe to events yet', () => {
        expect(api.onInterviewEvent).not.toHaveBeenCalled()
    })

    it('ignores send and stop', async () => {
        await interview.send('hi')
        await interview.stop()
        expect(api.sendInterviewMessage).not.toHaveBeenCalled()
        expect(api.stopInterview).not.toHaveBeenCalled()
        expect(interview.status.value).toBe('idle')
    })
})

describe('start', () => {
    it('starts a session under a fresh id with the options and gives the model the turn', async () => {
        await interview.start(OPTIONS)
        expect(api.startInterview).toHaveBeenCalledTimes(1)
        const [, options] = api.startInterview.mock.calls[0]
        expect(options).toEqual({ ...OPTIONS, transcriptId: options.transcriptId })
        expect(options.transcriptId).toEqual(expect.any(String))
        expect(currentId()).not.toBe('')
        expect(interview.status.value).toBe('replying')
        expect(interview.error.value).toBeNull()
    })

    it('uses a new session id for each start', async () => {
        await interview.start(OPTIONS)
        const first = currentId()
        await interview.start(OPTIONS)
        expect(currentId()).not.toBe(first)
    })

    it('offers to sign in while the error showing is one signing in would fix (sc-391)', async () => {
        await startWaiting()
        emit({ type: 'error', message: cliMessage('Not signed in.'), signIn: true })
        emit({ type: 'ended' })
        expect(interview.signInNeeded.value).toBe(true)
        await interview.start(OPTIONS)
        expect(interview.signInNeeded.value).toBe(false)
    })

    it('clears the previous transcript, working copy and error', async () => {
        await startWaiting()
        emit(copyEvent())
        emit({ type: 'error', message: cliMessage('boom') })
        await interview.start(OPTIONS)
        expect(interview.messages.value).toEqual([])
        expect(interview.workingCopy.value).toBeNull()
        expect(interview.error.value).toBeNull()
    })

    it('stops a running session first, and ignores its late events', async () => {
        await startWaiting()
        const oldId = currentId()
        await interview.start(OPTIONS)
        expect(api.stopInterview).toHaveBeenCalledWith(oldId)
        emit({ type: 'text', text: 'ghost' }, oldId)
        expect(interview.messages.value).toEqual([])
    })

    it('listens through one subscription at a time', async () => {
        await interview.start(OPTIONS)
        await interview.start(OPTIONS)
        expect(api.onInterviewEvent).toHaveBeenCalledTimes(2)
        emit({ type: 'text', text: 'once' })
        expect(interview.messages.value).toHaveLength(1)
    })

    it.each([
        [
            "strips Electron's invoke prefix and error class",
            new Error(
                "Error invoking remote method 'ai:startInterview': AppError: Claude is not installed",
            ),
            'Claude is not installed',
        ],
        [
            'strips the prefix when there is no error class',
            new Error("Error invoking remote method 'ai:startInterview': Busy"),
            'Busy',
        ],
        ['keeps a plain error message', new Error('nope'), 'nope'],
        ['stringifies a non-Error rejection', 'plain string', 'plain string'],
    ])('on rejection %s', async (_, rejection, message) => {
        api.startInterview.mockRejectedValueOnce(rejection)
        await interview.start(OPTIONS)
        expect(interview.error.value).toBe(message)
        expect(interview.status.value).toBe('ended')
    })

    it('unsubscribes when start fails', async () => {
        api.startInterview.mockRejectedValueOnce(new Error('nope'))
        await interview.start(OPTIONS)
        emit({ type: 'text', text: 'late' })
        expect(interview.messages.value).toEqual([])
    })

    it('can start again after a failure', async () => {
        api.startInterview.mockRejectedValueOnce(new Error('nope'))
        await interview.start(OPTIONS)
        await interview.start(OPTIONS)
        expect(interview.status.value).toBe('replying')
        expect(interview.error.value).toBeNull()
    })
})

describe('folding events', () => {
    beforeEach(async () => {
        await interview.start(OPTIONS)
    })

    it('starts an assistant message on the first text', () => {
        emit({ type: 'text', text: 'Hello' })
        expect(interview.messages.value).toEqual([{ id: 0, role: 'assistant', text: 'Hello' }])
    })

    it('appends consecutive text to the same assistant message', () => {
        emit({ type: 'text', text: 'Hel' })
        emit({ type: 'text', text: 'lo, ' })
        emit({ type: 'text', text: 'world' })
        expect(interview.messages.value).toEqual([
            { id: 0, role: 'assistant', text: 'Hello, world' },
        ])
    })

    it('starts a new assistant message after a user message', async () => {
        emit({ type: 'text', text: 'Q1' })
        emit({ type: 'turnEnd' })
        await interview.send('A1')
        emit({ type: 'text', text: 'Q2' })
        expect(interview.messages.value.map((m) => [m.role, m.text])).toEqual([
            ['assistant', 'Q1'],
            ['user', 'A1'],
            ['assistant', 'Q2'],
        ])
    })

    it('starts a new assistant message after a note', async () => {
        emit({ type: 'text', text: 'Q1' })
        emit(copyEvent())
        emit({ type: 'turnEnd' })
        await interview.edit({ op: 'set', fields: COPY.subject })
        await interview.send('A1')
        emit({ type: 'text', text: 'Q2' })
        expect(interview.messages.value.map((m) => [m.role, m.text])).toEqual([
            ['assistant', 'Q1'],
            ['note', 'You edited the job'],
            ['user', 'A1'],
            ['assistant', 'Q2'],
        ])
    })

    it('gives every message a distinct, increasing id', async () => {
        emit({ type: 'text', text: 'Q1' })
        emit({ type: 'turnEnd' })
        await interview.send('A1')
        emit({ type: 'text', text: 'Q2' })
        expect(interview.messages.value.map((m) => m.id)).toEqual([0, 1, 2])
    })

    it('hands the turn to the user on turnEnd', () => {
        emit({ type: 'turnEnd' })
        expect(interview.status.value).toBe('waiting')
    })

    it('leaves a waiting interview waiting on a further turnEnd', () => {
        emit({ type: 'turnEnd' })
        emit({ type: 'turnEnd' })
        expect(interview.status.value).toBe('waiting')
    })

    it('flags a hidden update being written until the turn ends', () => {
        expect(interview.updating.value).toBe(false)
        emit({ type: 'updating' })
        expect(interview.updating.value).toBe(true)
        emit({ type: 'turnEnd' })
        expect(interview.updating.value).toBe(false)
    })

    it('clears the flag when text or a working copy arrives', () => {
        emit({ type: 'updating' })
        emit({ type: 'text', text: 'Next?' })
        expect(interview.updating.value).toBe(false)
        emit({ type: 'updating' })
        emit(copyEvent())
        expect(interview.updating.value).toBe(false)
    })

    it('clears the flag when the interview ends or is reset', async () => {
        emit({ type: 'updating' })
        emit({ type: 'ended' })
        expect(interview.updating.value).toBe(false)
        await interview.start(OPTIONS)
        emit({ type: 'updating' })
        await interview.reset()
        expect(interview.updating.value).toBe(false)
    })

    it('does not revive an ended interview on a late turnEnd', () => {
        emit({ type: 'ended' })
        emit({ type: 'turnEnd' })
        expect(interview.status.value).toBe('ended')
    })

    it('keeps the working copy when one arrives and replaces it with a later one', () => {
        emit(copyEvent())
        expect(interview.workingCopy.value).toEqual(COPY)
        const later = { ...COPY, subject: { ...COPY.subject, title: 'Lead' } }
        emit(copyEvent(later))
        expect(interview.workingCopy.value).toEqual(later)
    })

    it('collects what the model changed until the user next sends something', async () => {
        emit(copyEvent(COPY, ['subject']))
        emit(copyEvent(COPY, ['new-1', 'subject']))
        expect([...interview.changed.value]).toEqual(['subject', 'new-1'])
        emit({ type: 'turnEnd' })
        expect([...interview.changed.value]).toEqual(['subject', 'new-1'])
        await interview.send('next')
        expect(interview.changed.value.size).toBe(0)
    })

    it('leaves the changes alone for a working copy that changed nothing', () => {
        emit(copyEvent(COPY, ['subject']))
        emit(copyEvent())
        expect([...interview.changed.value]).toEqual(['subject'])
    })

    it('records an error without ending the interview', () => {
        emit({ type: 'error', message: cliMessage('The CLI said no') })
        expect(interview.error.value).toBe('The CLI said no')
        expect(interview.status.value).toBe('replying')
    })

    it('pauses on ended when there is a reply to carry on from, and stops listening', () => {
        emit({ type: 'text', text: 'Bye' })
        emit({ type: 'ended' })
        expect(interview.status.value).toBe('paused')
        emit({ type: 'text', text: ' again' })
        expect(interview.messages.value).toEqual([{ id: 0, role: 'assistant', text: 'Bye' }])
    })

    it('folds a whole conversation in order', async () => {
        emit({ type: 'text', text: 'Tell me about it.' })
        emit({ type: 'turnEnd' })
        await interview.send('  It was fun.  ')
        emit({ type: 'text', text: 'Thanks. ' })
        emit({ type: 'text', text: 'Done.' })
        emit(copyEvent())
        emit({ type: 'turnEnd' })
        emit({ type: 'ended' })
        expect(interview.messages.value.map((m) => [m.role, m.text])).toEqual([
            ['assistant', 'Tell me about it.'],
            ['user', 'It was fun.'],
            ['assistant', 'Thanks. Done.'],
        ])
        expect(interview.workingCopy.value).toEqual(COPY)
        expect(interview.status.value).toBe('paused')
    })
})

describe('events for another session', () => {
    beforeEach(async () => {
        await interview.start(OPTIONS)
    })

    it.each<[string, InterviewEventBody]>([
        ['text', { type: 'text', text: 'stray' }],
        ['turnEnd', { type: 'turnEnd' }],
        ['workingCopy', copyEvent()],
        ['error', { type: 'error', message: cliMessage('stray') }],
        ['ended', { type: 'ended' }],
    ])('are ignored for %s', (_, body) => {
        emit(body, 'some-other-session')
        expect(interview.messages.value).toEqual([])
        expect(interview.workingCopy.value).toBeNull()
        expect(interview.error.value).toBeNull()
        expect(interview.status.value).toBe('replying')
    })

    it('are still ignored after the interview ends, and a later start is unaffected', async () => {
        const oldId = currentId()
        emit({ type: 'ended' })
        await interview.start(OPTIONS)
        emit({ type: 'text', text: 'stale' }, oldId)
        emit({ type: 'text', text: 'fresh' })
        expect(interview.messages.value.map((m) => m.text)).toEqual(['fresh'])
    })
})

describe('send', () => {
    it('adds the trimmed text as a user message, sends it and gives the model the turn', async () => {
        await startWaiting()
        await interview.send('  my answer \n')
        expect(api.sendInterviewMessage).toHaveBeenCalledWith(currentId(), 'my answer', undefined)
        expect(interview.messages.value.at(-1)).toMatchObject({ role: 'user', text: 'my answer' })
        expect(interview.status.value).toBe('replying')
    })

    it('clears an earlier error', async () => {
        await startWaiting()
        emit({ type: 'error', message: cliMessage('old') })
        await interview.send('go')
        expect(interview.error.value).toBeNull()
    })

    it.each(['', '   ', '\n\t'])('ignores blank text %j', async (text) => {
        await startWaiting()
        await interview.send(text)
        expect(api.sendInterviewMessage).not.toHaveBeenCalled()
        expect(interview.status.value).toBe('waiting')
        expect(interview.messages.value).toHaveLength(1)
    })

    it('ignores a send while the model has the turn', async () => {
        await interview.start(OPTIONS)
        await interview.send('too soon')
        expect(api.sendInterviewMessage).not.toHaveBeenCalled()
        expect(interview.messages.value).toEqual([])
    })

    it('ignores a send after the interview ended', async () => {
        await startWaiting()
        emit({ type: 'ended' })
        await interview.send('too late')
        expect(api.sendInterviewMessage).not.toHaveBeenCalled()
    })

    it('reports a rejection cleaned of Electron noise and hands the turn back', async () => {
        await startWaiting()
        api.sendInterviewMessage.mockRejectedValueOnce(
            new Error("Error invoking remote method 'ai:sendInterviewMessage': AppError: Too long"),
        )
        const before = interview.messages.value.length
        expect(await interview.send('long')).toBe(false)
        expect(interview.error.value).toBe('Too long')
        expect(interview.status.value).toBe('waiting')
        expect(interview.messages.value).toHaveLength(before)
        expect(interview.messages.value.some((m) => m.role === 'user' && m.text === 'long')).toBe(
            false,
        )
    })
})

describe('edit', () => {
    const EDIT = { op: 'set', fields: COPY.subject } as const

    it('sends the edit for the transcript, takes the copy back and adds the note', async () => {
        await startWaiting()
        emit(copyEvent())
        const after = { ...COPY, subject: { ...COPY.subject, title: 'Lead' } }
        api.editInterview.mockResolvedValueOnce({ workingCopy: after, note: 'You edited the job' })
        expect(await interview.edit(EDIT)).toBe(true)
        expect(api.editInterview).toHaveBeenCalledWith(expect.any(String), EDIT)
        expect(api.editInterview.mock.calls[0][0]).not.toBe(currentId())
        expect(interview.workingCopy.value).toEqual(after)
        expect(interview.messages.value.at(-1)).toMatchObject({
            role: 'note',
            text: 'You edited the job',
        })
        expect(interview.status.value).toBe('waiting')
    })

    it('is refused while the model has the turn, or before there is a working copy', async () => {
        await interview.start(OPTIONS)
        emit(copyEvent())
        expect(await interview.edit(EDIT)).toBe(false)
        await interview.reset()
        expect(await interview.edit(EDIT)).toBe(false)
        expect(api.editInterview).not.toHaveBeenCalled()
    })

    it('works on a paused interview', async () => {
        await interview.restore({
            id: '0d6e3f1a-2b4c-4d5e-8f90-a1b2c3d4e5f6',
            draft: null,
            messages: [{ role: 'assistant', text: 'Hi' }],
            workingCopy: COPY,
            startCopy: null,
            usage: null,
        })
        expect(await interview.edit(EDIT)).toBe(true)
        expect(api.editInterview).toHaveBeenCalledWith('0d6e3f1a-2b4c-4d5e-8f90-a1b2c3d4e5f6', EDIT)
    })

    it('reports a refusal and leaves the copy and chat as they were', async () => {
        await startWaiting()
        emit(copyEvent())
        const before = interview.messages.value.length
        api.editInterview.mockRejectedValueOnce(new Error('"title" can\'t be empty.'))
        expect(await interview.edit(EDIT)).toBe(false)
        expect(interview.error.value).toBe('"title" can\'t be empty.')
        expect(interview.workingCopy.value).toEqual(COPY)
        expect(interview.messages.value).toHaveLength(before)
    })
})

describe('stop', () => {
    it('ends the session, tells main and keeps the transcript, paused', async () => {
        await startWaiting()
        const id = currentId()
        await interview.stop()
        expect(api.stopInterview).toHaveBeenCalledWith(id)
        expect(interview.status.value).toBe('paused')
        expect(interview.messages.value).toHaveLength(1)
    })

    it('can stop a session that is still replying', async () => {
        await interview.start(OPTIONS)
        await interview.stop()
        expect(api.stopInterview).toHaveBeenCalledTimes(1)
        expect(interview.status.value).toBe('ended')
    })

    it('stops listening', async () => {
        await startWaiting()
        await interview.stop()
        emit({ type: 'text', text: ' more' })
        expect(interview.messages.value[0].text).toBe('Hello')
    })

    it('does nothing the second time', async () => {
        await startWaiting()
        await interview.stop()
        await interview.stop()
        expect(api.stopInterview).toHaveBeenCalledTimes(1)
    })

    it('does nothing once the process ended on its own', async () => {
        await interview.start(OPTIONS)
        emit({ type: 'ended' })
        await interview.stop()
        expect(api.stopInterview).not.toHaveBeenCalled()
    })

    it('swallows a rejection from main', async () => {
        await startWaiting()
        api.stopInterview.mockRejectedValueOnce(new Error('already gone'))
        await expect(interview.stop()).resolves.toBeUndefined()
        expect(interview.status.value).toBe('paused')
        expect(interview.error.value).toBeNull()
    })
})

describe('token usage', () => {
    const U = { inputTokens: 1200, outputTokens: 80 }

    it('follows the running total, and is cleared by a fresh start', async () => {
        await interview.start(OPTIONS)
        expect(interview.usage.value).toBeNull()
        emit({ type: 'usage', usage: U })
        expect(interview.usage.value).toEqual(U)
        await interview.start(OPTIONS)
        expect(interview.usage.value).toBeNull()
    })

    it("puts a reply's tokens on its own text", async () => {
        await startWaiting()
        await interview.send('answer')
        emit({ type: 'text', text: 'Next?' })
        emit({ type: 'turnEnd', usage: U })
        expect(interview.messages.value.at(-1)).toMatchObject({ text: 'Next?', usage: U })
    })

    it('does not put them on an earlier reply when this one showed no text', async () => {
        await startWaiting()
        await interview.send('answer')
        emit({ type: 'turnEnd', usage: U })
        expect(interview.messages.value.some((m) => m.usage)).toBe(false)
    })

    it("restores a kept transcript's total and each reply's tokens", async () => {
        await interview.restore({
            id: '0d6e3f1a-2b4c-4d5e-8f90-a1b2c3d4e5f6',
            draft: null,
            messages: [{ role: 'assistant', text: 'Hi?', usage: U }],
            workingCopy: COPY,
            startCopy: null,
            usage: U,
        })
        expect(interview.usage.value).toEqual(U)
        expect(interview.messages.value[0]).toMatchObject({ usage: U })
    })
})

describe('a kept transcript', () => {
    const SAVED: SavedInterview = {
        id: '0d6e3f1a-2b4c-4d5e-8f90-a1b2c3d4e5f6',
        draft: null,
        messages: [
            { role: 'assistant', text: 'What did you build?' },
            { role: 'user', text: 'Billing' },
        ],
        workingCopy: COPY,
        startCopy: null,
        usage: null,
    }

    it('restores paused, with its messages and working copy, and starts nothing', async () => {
        await interview.restore(SAVED)
        expect(interview.status.value).toBe('paused')
        expect(interview.messages.value.map((m) => [m.role, m.text])).toEqual([
            ['assistant', 'What did you build?'],
            ['user', 'Billing'],
        ])
        expect(interview.workingCopy.value).toEqual(COPY)
        expect(api.startInterview).not.toHaveBeenCalled()
    })

    it('restores as ended when there was no reply yet', async () => {
        await interview.restore({ ...SAVED, messages: [] })
        expect(interview.status.value).toBe('ended')
    })

    it('resumes with the next message in a new session on the same transcript', async () => {
        await interview.restore(SAVED)
        expect(await interview.resume(OPTIONS, { message: ' More ' })).toBe(true)
        expect(api.startInterview).toHaveBeenCalledWith(expect.any(String), {
            ...OPTIONS,
            transcriptId: SAVED.id,
            resume: { message: ' More ' },
        })
        expect(interview.messages.value.at(-1)).toMatchObject({ role: 'user', text: 'More' })
        expect(interview.status.value).toBe('replying')
        emit({ type: 'text', text: 'Next?' })
        emit({ type: 'turnEnd' })
        expect(interview.status.value).toBe('waiting')
    })

    it('stays paused and drops the bubble when the resume fails', async () => {
        await interview.restore(SAVED)
        api.startInterview.mockRejectedValueOnce(
            new Error('This interview can no longer be continued.'),
        )
        expect(await interview.resume(OPTIONS, { message: 'More' })).toBe(false)
        expect(interview.status.value).toBe('paused')
        expect(interview.messages.value).toHaveLength(2)
        expect(interview.error.value).toContain('can no longer be continued')
    })

    it('only resumes a paused interview, with a non-blank message', async () => {
        expect(await interview.resume(OPTIONS, { message: 'hi' })).toBe(false)
        await interview.restore(SAVED)
        expect(await interview.resume(OPTIONS, { message: '   ' })).toBe(false)
        expect(api.startInterview).not.toHaveBeenCalled()
    })

    it('uses a new transcript for a fresh start', async () => {
        await interview.restore(SAVED)
        await interview.start(OPTIONS)
        const [, options] = api.startInterview.mock.calls.at(-1)!
        expect(options.transcriptId).not.toBe(SAVED.id)
        expect(interview.messages.value).toEqual([])
    })

    it('finishes onto a job and goes back to idle', async () => {
        await interview.restore(SAVED)
        await interview.finish('job-1')
        expect(api.finishInterview).toHaveBeenCalledWith(SAVED.id, 'job-1')
        expect(interview.status.value).toBe('idle')
    })

    it('deletes on discard and goes back to idle', async () => {
        await interview.restore(SAVED)
        await interview.discard()
        expect(api.deleteInterview).toHaveBeenCalledWith(SAVED.id)
        expect(interview.status.value).toBe('idle')
    })

    it('tells main nothing on finish or discard when nothing was started', async () => {
        await interview.finish('job-1')
        await interview.discard()
        expect(api.finishInterview).not.toHaveBeenCalled()
        expect(api.deleteInterview).not.toHaveBeenCalled()
    })
})

describe('reset', () => {
    it('stops the session and returns to a blank idle state', async () => {
        await startWaiting()
        emit(copyEvent())
        emit({ type: 'error', message: cliMessage('x') })
        await interview.reset()
        expect(api.stopInterview).toHaveBeenCalledTimes(1)
        expect(interview.status.value).toBe('idle')
        expect(interview.messages.value).toEqual([])
        expect(interview.workingCopy.value).toBeNull()
        expect(interview.error.value).toBeNull()
    })

    it('clears the conversation before main finishes stopping', async () => {
        await startWaiting()
        let finishStop!: () => void
        api.stopInterview.mockReturnValueOnce(new Promise<void>((r) => (finishStop = r)))
        const resetting = interview.reset()
        expect(interview.status.value).toBe('idle')
        expect(interview.messages.value).toEqual([])
        finishStop()
        await resetting
    })

    it('ignores events from the discarded session', async () => {
        await startWaiting()
        const id = currentId()
        await interview.reset()
        emit({ type: 'text', text: 'ghost' }, id)
        expect(interview.messages.value).toEqual([])
        expect(interview.status.value).toBe('idle')
    })

    it('does not call main when nothing ever started', async () => {
        await interview.reset()
        expect(api.stopInterview).not.toHaveBeenCalled()
    })
})

describe('the sessions it ran in', () => {
    it('keeps each session of one interview in order, resumes included', async () => {
        await startWaiting()
        const first = currentId()
        await interview.stop()
        await interview.resume(OPTIONS, { message: 'Billing' })
        expect(interview.sessionIds.value).toEqual([first, currentId()])
    })

    it('starts over with a fresh interview, and is empty after a reset', async () => {
        await startWaiting()
        await interview.start(OPTIONS)
        expect(interview.sessionIds.value).toEqual([currentId()])
        await interview.reset()
        expect(interview.sessionIds.value).toEqual([])
    })
})

describe('when its scope is disposed', () => {
    it('stops a running session and unsubscribes', async () => {
        await startWaiting()
        const id = currentId()
        scope.stop()
        expect(api.stopInterview).toHaveBeenCalledWith(id)
        emit({ type: 'text', text: ' late' })
        expect(interview.messages.value[0].text).toBe('Hello')
    })

    it('does nothing for an interview that never started', () => {
        scope.stop()
        expect(api.stopInterview).not.toHaveBeenCalled()
    })

    it('does not throw when main rejects the stop', async () => {
        await startWaiting()
        api.stopInterview.mockRejectedValueOnce(new Error('gone'))
        expect(() => scope.stop()).not.toThrow()
        await Promise.resolve()
    })
})
