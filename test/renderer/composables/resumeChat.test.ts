// The renderer half of the resume chat: folds the events main pushes into the
// conversation, and puts the model's edits in the editor's buffer. The buffer is
// the user's unsaved work, so the rules that matter are that an edit never lands
// on text main didn't see, that an undo puts back exactly what was there, and
// that the model hears about an undo once.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cliMessage } from '../helpers/models'
import { flushPromises } from '@vue/test-utils'
import {
    createResumeChat,
    EDITS_SKIPPED,
    savedChat,
    STYLE_EDITS_SKIPPED,
    type ResumeChat,
    type WriteHow,
} from '../../../src/composables/resumeChat'
import type { ResumeChatEventBody } from '../../../src/shared/resumeChat'
import { fakeApi, type FakeApi } from '../helpers/api'
import { t } from '../../../src/i18n'

const DOC = '## Experience\n\n- Built internal tools\n'
const EDITED = '## Experience\n\n- Built a triage tool\n'

let api: FakeApi
let chat: ResumeChat
/** The editor's text, as the chat reads and writes it. */
let buffer: string
let windowFocused: boolean
let trackerId: string | null

beforeEach(() => {
    api = fakeApi()
    api.startResumeChat.mockResolvedValue({ liveChats: 1 })
    api.sendResumeChatMessage.mockResolvedValue(undefined)
    api.stopResumeChat.mockResolvedValue(undefined)
    buffer = DOC
    windowFocused = true
    trackerId = null
    chat = createResumeChat({
        read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId }),
        // The owner tells the chat about every change to the model, the chat's own included.
        write: (text) => type(text),
        focused: () => windowFocused,
    })
})

afterEach(() => {
    chat.dispose()
    vi.useRealTimers()
})

/** The buffer changes, by the chat or by hand. */
function type(text: string) {
    buffer = text
    chat.bufferChanged()
}

/** The id the chat picked for its most recent session. */
const currentId = () => api.startResumeChat.mock.calls.at(-1)![0]

const emit = (body: ResumeChatEventBody, sessionId = currentId()) =>
    api.emit('onResumeChatEvent', { ...body, sessionId })

/** A first message answered with `text`, leaving the user the turn. */
async function exchange(text = 'Which bullet?') {
    await chat.send('Tighten it.')
    emit({ type: 'text', text })
    emit({ type: 'turnEnd' })
}

/** A message answered with an edit to the buffer. */
async function editedExchange() {
    await chat.send('Tighten it.')
    emit({ type: 'text', text: 'Done.' })
    emit({ type: 'document', text: EDITED })
    emit({ type: 'turnEnd' })
}

const roles = () => chat.messages.value.map((m) => m.role)
const lastReply = () => chat.messages.value.findLast((m) => m.role === 'assistant')!

describe('before anything is sent', () => {
    it('is idle and empty, with no session and no subscription', () => {
        expect(chat.status.value).toBe('idle')
        expect(chat.messages.value).toEqual([])
        expect(api.onResumeChatEvent).not.toHaveBeenCalled()
        expect(api.startResumeChat).not.toHaveBeenCalled()
    })

    it.each(['', '   \n'])('does not send %j', async (text) => {
        await expect(chat.send(text)).resolves.toBe(false)
        expect(chat.messages.value).toEqual([])
    })
})

describe('sending', () => {
    it('starts a session with the first message, the buffer and the linked application', async () => {
        trackerId = 'tracker-1'
        await expect(chat.send('  Tighten it.  ')).resolves.toBe(true)
        expect(api.startResumeChat).toHaveBeenCalledExactlyOnceWith(expect.any(String), {
            message: 'Tighten it.',
            text: DOC,
            path: 'jobs/Acme/Resume',
            trackerId: 'tracker-1',
            history: [],
        })
        expect(chat.status.value).toBe('replying')
        expect(chat.messages.value).toMatchObject([{ role: 'user', text: 'Tighten it.' }])
    })

    it('sends later messages to the same session, with the buffer as it is then', async () => {
        await exchange()
        type(`${DOC}- Mentored interns\n`)
        await chat.send('The first one.')
        expect(api.startResumeChat).toHaveBeenCalledTimes(1)
        expect(api.sendResumeChatMessage).toHaveBeenCalledExactlyOnceWith(currentId(), {
            message: 'The first one.',
            text: `${DOC}- Mentored interns\n`,
        })
    })

    it('does not send while the model has the turn', async () => {
        await chat.send('One.')
        await expect(chat.send('Two.')).resolves.toBe(false)
        expect(roles()).toEqual(['user'])
    })

    it('takes back the bubble and shows why when the start is refused', async () => {
        api.startResumeChat.mockRejectedValue(
            new Error(
                "Error invoking remote method 'ai:startResumeChat': AppError: Fake AI is not installed",
            ),
        )
        await expect(chat.send('Tighten it.')).resolves.toBe(false)
        expect(chat.messages.value).toEqual([])
        expect(chat.error.value).toBe('Fake AI is not installed')
        expect(chat.status.value).toBe('idle')
    })

    it('starts a fresh session after a refused start', async () => {
        api.startResumeChat.mockRejectedValueOnce(new Error('nope'))
        await chat.send('Tighten it.')
        const first = currentId()
        await chat.send('Tighten it.')
        expect(currentId()).not.toBe(first)
        expect(chat.error.value).toBeNull()
    })

    it('gives the turn back when a later message is refused', async () => {
        await exchange()
        api.sendResumeChatMessage.mockRejectedValue(new Error('The message is too long.'))
        await expect(chat.send('Again.')).resolves.toBe(false)
        expect(chat.status.value).toBe('waiting')
        expect(roles()).toEqual(['user', 'assistant'])
        expect(chat.error.value).toBe('The message is too long.')
    })
})

// The user's own chats are never refused; past the recommended number they are warned (sc-290).
describe('the live chat warning', () => {
    it('is off up to the recommended number of live chats', async () => {
        api.startResumeChat.mockResolvedValue({ liveChats: 3 })
        await chat.send('Tighten it.')
        expect(chat.crowded.value).toBeNull()
    })

    it('says how many are running past it, and still sends', async () => {
        api.startResumeChat.mockResolvedValue({ liveChats: 4 })
        await expect(chat.send('Tighten it.')).resolves.toBe(true)
        expect(chat.crowded.value).toBe(4)
        expect(chat.status.value).toBe('replying')
    })

    it('goes with the next message and with New chat', async () => {
        api.startResumeChat.mockResolvedValue({ liveChats: 4 })
        await exchange()
        await chat.send('Again.')
        expect(chat.crowded.value).toBeNull()
        await chat.stop()
        await chat.send('Once more.')
        expect(chat.crowded.value).toBe(4)
        await chat.reset()
        expect(chat.crowded.value).toBeNull()
    })
})

describe('replies', () => {
    it('folds streamed text into one message', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'text', text: 'Which ' })
        emit({ type: 'text', text: 'bullet?' })
        expect(chat.messages.value.at(-1)).toMatchObject({
            role: 'assistant',
            text: 'Which bullet?',
        })
    })

    it("gives the user the turn at the reply's end, with its tokens and time", async () => {
        vi.useFakeTimers()
        await chat.send('Tighten it.')
        emit({ type: 'text', text: 'Done.' })
        vi.advanceTimersByTime(4000)
        expect(chat.elapsed.value).toBe(4)
        emit({ type: 'turnEnd', usage: { inputTokens: 900, outputTokens: 40 } })
        expect(chat.status.value).toBe('waiting')
        expect(lastReply()).toMatchObject({
            seconds: 4,
            usage: { inputTokens: 900, outputTokens: 40 },
        })
    })

    it('keeps the running token count', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'usage', usage: { inputTokens: 5, outputTokens: 1 } })
        expect(chat.usage.value).toEqual({ inputTokens: 5, outputTokens: 1 })
    })

    it('says an edit is being written until text or the document arrives', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'editing' })
        expect(chat.editing.value).toBe(true)
        emit({ type: 'document', text: EDITED })
        expect(chat.editing.value).toBe(false)
    })

    it('shows an error and still hands the turn back', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'error', message: cliMessage('Rate limited.') })
        emit({ type: 'turnEnd' })
        expect(chat.error.value).toBe('Rate limited.')
        expect(chat.status.value).toBe('waiting')
        expect(roles()).toEqual(['user'])
    })

    it("ignores another session's events", async () => {
        await chat.send('Tighten it.')
        emit({ type: 'text', text: 'Not mine.' }, 'someone-else')
        emit({ type: 'document', text: 'Not mine.' }, 'someone-else')
        expect(roles()).toEqual(['user'])
        expect(buffer).toBe(DOC)
    })

    it('clears the last error with the next message', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'error', message: cliMessage('Rate limited.') })
        emit({ type: 'turnEnd' })
        await chat.send('Again.')
        expect(chat.error.value).toBeNull()
    })

    it('offers to sign in while the error showing is one signing in would fix (sc-391)', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'error', message: cliMessage('Rate limited.') })
        expect(chat.signInNeeded.value).toBe(false)
        emit({ type: 'error', message: cliMessage('Not signed in.'), signIn: true })
        emit({ type: 'turnEnd' })
        expect(chat.signInNeeded.value).toBe(true)
        await chat.send('Again.')
        expect(chat.signInNeeded.value).toBe(false)
    })
})

describe('edits', () => {
    it("writes the model's edit into the buffer and marks the reply as having edited", async () => {
        await editedExchange()
        expect(buffer).toBe(EDITED)
        expect(lastReply().edit).toEqual({ before: DOC, after: EDITED, undone: false })
        expect(chat.undoableId.value).toBe(lastReply().id)
    })

    it('keeps one before and after over several edits in a reply', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'document', text: `${EDITED}- More\n` })
        emit({ type: 'turnEnd' })
        expect(lastReply().edit).toMatchObject({ before: DOC, after: `${EDITED}- More\n` })
    })

    it('gives a reply that only edited a message of its own to hang the undo on', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        expect(chat.messages.value.at(-1)).toMatchObject({ role: 'assistant', text: '' })
        expect(chat.messages.value.at(-1)!.edit).toBeDefined()
    })

    it('skips an edit when the buffer changed while the model was replying', async () => {
        await chat.send('Tighten it.')
        type(`${DOC}- Typed meanwhile\n`)
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        expect(buffer).toBe(`${DOC}- Typed meanwhile\n`)
        expect(chat.error.value).toBe(t(EDITS_SKIPPED))
        expect(chat.messages.value.some((m) => m.edit)).toBe(false)
    })

    it("skips the rest of a reply's edits once one was skipped", async () => {
        await chat.send('Tighten it.')
        type('Changed by hand.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'document', text: `${EDITED}- More\n` })
        expect(buffer).toBe('Changed by hand.')
    })
})

describe('what a write is, for usage', () => {
    it("tells a new resume's first draft and an undo from the AI's edits to a document", async () => {
        const write = vi.fn((text: string, _how?: WriteHow) => type(text))
        chat.dispose()
        chat = createResumeChat({
            read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId }),
            write,
        })
        await chat.send('Build it.', { direct: true })
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        expect(write.mock.lastCall![1]).toMatchObject({ draft: true })

        await chat.send('Tighten it.')
        emit({ type: 'document', text: DOC })
        emit({ type: 'turnEnd' })
        expect(write.mock.lastCall![1]).toMatchObject({ draft: false })

        chat.undo(lastReply().id)
        expect(write).toHaveBeenLastCalledWith(EDITED, { undo: true })
    })

    it('still tells a first draft that landed while the page was away', async () => {
        await chat.send('Build it.', { direct: true })
        chat.detach()
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        const write = vi.fn((text: string, _how?: WriteHow) => type(text))
        await chat.attach({
            read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId }),
            write,
        })
        expect(write).toHaveBeenCalledExactlyOnceWith(EDITED, { draft: true })
    })
})

describe('undo', () => {
    it('puts the document back, notes it and marks the edits undone', async () => {
        await editedExchange()
        const { id } = lastReply()
        expect(chat.undo(id)).toBe(true)
        expect(buffer).toBe(DOC)
        expect(lastReply().edit!.undone).toBe(true)
        expect(chat.messages.value.at(-1)).toMatchObject({
            role: 'note',
            text: "You undid the AI's edits",
        })
        expect(chat.undoableId.value).toBeNull()
    })

    it('tells the model with the next message, once', async () => {
        await editedExchange()
        chat.undo(lastReply().id)
        await chat.send('Different wording.')
        expect(api.sendResumeChatMessage).toHaveBeenLastCalledWith(currentId(), {
            message: 'Different wording.',
            text: DOC,
            undid: true,
        })
        emit({ type: 'turnEnd' })
        await chat.send('And again.')
        expect(api.sendResumeChatMessage).toHaveBeenLastCalledWith(currentId(), {
            message: 'And again.',
            text: DOC,
        })
    })

    it('does not report an undo the user reversed before the next message', async () => {
        await editedExchange()
        chat.undo(lastReply().id)
        type(EDITED)
        await chat.send('Keep it after all.')
        expect(api.sendResumeChatMessage.mock.calls.at(-1)![1]).not.toHaveProperty('undid')
    })

    it('reports the undo with a message that failed the first time', async () => {
        await editedExchange()
        chat.undo(lastReply().id)
        api.sendResumeChatMessage.mockRejectedValueOnce(new Error('Busy'))
        await chat.send('Different wording.')
        await chat.send('Different wording.')
        expect(api.sendResumeChatMessage.mock.calls.at(-1)![1]).toMatchObject({ undid: true })
    })

    it('is not offered once the document has changed since the reply', async () => {
        await editedExchange()
        const { id } = lastReply()
        type(`${EDITED}- Typed after\n`)
        expect(chat.undoableId.value).toBeNull()
        expect(chat.undo(id)).toBe(false)
        expect(buffer).toBe(`${EDITED}- Typed after\n`)
    })

    it('is offered again when the document is back as the reply left it', async () => {
        await editedExchange()
        type('Something else.')
        type(EDITED)
        expect(chat.undoableId.value).toBe(lastReply().id)
    })

    it('is only offered for the latest reply that edited', async () => {
        await editedExchange()
        const first = lastReply().id
        await chat.send('And the heading.')
        emit({ type: 'document', text: `# Ann\n\n${EDITED}` })
        emit({ type: 'turnEnd' })
        expect(chat.undoableId.value).toBe(lastReply().id)
        expect(chat.undo(first)).toBe(false)
    })

    it('is refused while the model has the turn', async () => {
        await editedExchange()
        const { id } = lastReply()
        await chat.send('More.')
        expect(chat.undo(id)).toBe(false)
        expect(buffer).toBe(EDITED)
    })

    it('does nothing for a message that made no edit', async () => {
        await exchange()
        expect(chat.undo(lastReply().id)).toBe(false)
    })
})

describe('stopping', () => {
    it('ends the session in main and keeps what the reply had said and edited', async () => {
        await chat.send('Tighten it.')
        const id = currentId()
        emit({ type: 'text', text: 'Working on' })
        emit({ type: 'document', text: EDITED })
        await chat.stop()
        expect(api.stopResumeChat).toHaveBeenCalledExactlyOnceWith(id)
        expect(chat.status.value).toBe('stopped')
        expect(lastReply()).toMatchObject({
            text: 'Working on',
            edit: { before: DOC, after: EDITED },
        })
        expect(chat.undoableId.value).toBe(lastReply().id)
    })

    it('stops listening, so a late event changes nothing', async () => {
        await chat.send('Tighten it.')
        const id = currentId()
        await chat.stop()
        emit({ type: 'text', text: 'Too late.' }, id)
        expect(roles()).toEqual(['user'])
    })

    it('carries the conversation on in a new session with the next message', async () => {
        await editedExchange()
        chat.undo(lastReply().id)
        const first = currentId()
        await chat.stop()
        await chat.send('Try again.')
        expect(currentId()).not.toBe(first)
        expect(api.startResumeChat).toHaveBeenLastCalledWith(currentId(), {
            message: 'Try again.',
            text: DOC,
            undid: true,
            path: 'jobs/Acme/Resume',
            trackerId: null,
            history: [
                { role: 'user', text: 'Tighten it.' },
                { role: 'assistant', text: 'Done.' },
                { role: 'note', text: "You undid the AI's edits" },
            ],
        })
    })

    it('leaves a reply that only edited out of the history, having no words', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        await chat.stop()
        await chat.send('Thanks.')
        expect(api.startResumeChat.mock.calls.at(-1)![1].history).toEqual([
            { role: 'user', text: 'Tighten it.' },
        ])
    })

    it('reads as stopped when the process ends on its own', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'text', text: 'Half a rep' })
        emit({ type: 'error', message: cliMessage('The CLI crashed.') })
        emit({ type: 'ended' })
        expect(chat.status.value).toBe('stopped')
        expect(chat.error.value).toBe('The CLI crashed.')
        expect(lastReply().text).toBe('Half a rep')
        expect(api.stopResumeChat).not.toHaveBeenCalled()
    })

    it('takes back a message sent to a session that had just ended', async () => {
        await exchange()
        api.sendResumeChatMessage.mockImplementation(() => {
            emit({ type: 'ended' })
            return Promise.reject(new Error('This chat has ended.'))
        })
        await expect(chat.send('Hello?')).resolves.toBe(false)
        expect(roles()).toEqual(['user', 'assistant'])
        expect(chat.status.value).toBe('stopped')
        expect(chat.error.value).toBe('This chat has ended.')
    })

    it('does nothing with no session', async () => {
        await chat.stop()
        expect(api.stopResumeChat).not.toHaveBeenCalled()
    })
})

describe('new chat', () => {
    it('clears the conversation and stops the session', async () => {
        await editedExchange()
        const id = currentId()
        await chat.reset()
        expect(chat.messages.value).toEqual([])
        expect(chat.status.value).toBe('idle')
        expect(chat.undoableId.value).toBeNull()
        expect(api.stopResumeChat).toHaveBeenCalledExactlyOnceWith(id)
        // The edits stay in the document; only the conversation goes.
        expect(buffer).toBe(EDITED)
    })

    it('forgets the sessions it ran in, which a carried-on chat had kept in order', async () => {
        await exchange()
        const first = currentId()
        await chat.stop()
        await chat.send('And the second?')
        expect(chat.sessionIds.value).toEqual([first, currentId()])
        await chat.reset()
        expect(chat.sessionIds.value).toEqual([])
    })

    it('starts the next message with no history and no undo to report', async () => {
        await editedExchange()
        chat.undo(lastReply().id)
        await chat.reset()
        await chat.send('Hello.')
        expect(api.startResumeChat.mock.calls.at(-1)![1]).toEqual({
            message: 'Hello.',
            text: DOC,
            path: 'jobs/Acme/Resume',
            trackerId: null,
            history: [],
        })
    })

    it('drops a message whose start fails after the reset', async () => {
        let fail!: (err: Error) => void
        api.startResumeChat.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)))
        const sending = chat.send('Tighten it.')
        await chat.reset()
        fail(new Error('Too slow.'))
        await expect(sending).resolves.toBe(false)
        expect(chat.error.value).toBeNull()
        expect(chat.status.value).toBe('idle')
    })
})

describe('the unseen reply', () => {
    it('is flagged when a reply finishes with the window unfocused', async () => {
        windowFocused = false
        await exchange()
        expect(chat.unseen.value).toBe(true)
        chat.seen()
        expect(chat.unseen.value).toBe(false)
    })

    it('is not flagged with the window focused', async () => {
        await exchange()
        expect(chat.unseen.value).toBe(false)
    })
})

describe('dispose', () => {
    it('stops a running session', async () => {
        await chat.send('Tighten it.')
        chat.dispose()
        expect(api.stopResumeChat).toHaveBeenCalledExactlyOnceWith(currentId())
    })
})

describe('what the review found', () => {
    it('still reports an undo after the user typed more', async () => {
        await editedExchange()
        chat.undo(lastReply().id)
        type(`${DOC}- Typed after the undo\n`)
        await chat.send('Different wording.')
        expect(api.sendResumeChatMessage.mock.calls.at(-1)![1]).toMatchObject({ undid: true })
    })

    it("takes the editor's own undo of the edits as an undo", async () => {
        await editedExchange()
        type(DOC)
        expect(lastReply().edit!.undone).toBe(true)
        expect(chat.messages.value.at(-1)).toMatchObject({
            role: 'note',
            text: "You undid the AI's edits",
        })
        await chat.send('Different wording.')
        expect(api.sendResumeChatMessage.mock.calls.at(-1)![1]).toMatchObject({ undid: true })
    })

    it('notes an undo once, however often the text passes through the old one', async () => {
        await editedExchange()
        type(DOC)
        type('Something else.')
        type(DOC)
        expect(roles().filter((r) => r === 'note')).toHaveLength(1)
    })

    it('does not take a mid-reply buffer for an undo of the reply before', async () => {
        await editedExchange()
        await chat.send('Put it back.')
        emit({ type: 'document', text: DOC })
        expect(roles()).not.toContain('note')
        emit({ type: 'turnEnd' })
        expect(lastReply().edit).toEqual({ before: EDITED, after: DOC, undone: false })
    })

    it('hangs no undo on a reply whose edits cancelled out', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'text', text: 'Changed my mind.' })
        emit({ type: 'document', text: EDITED })
        emit({ type: 'document', text: DOC })
        emit({ type: 'turnEnd' })
        expect(lastReply().edit).toBeUndefined()
        expect(roles()).toEqual(['user', 'assistant'])
    })

    it('flags a reply cut short by the process dying while the window was unfocused', async () => {
        windowFocused = false
        await chat.send('Tighten it.')
        emit({ type: 'text', text: 'Half' })
        emit({ type: 'ended' })
        expect(chat.unseen.value).toBe(true)
    })

    it('does not flag a session that ends while the user has the turn', async () => {
        await exchange()
        windowFocused = false
        emit({ type: 'ended' })
        expect(chat.unseen.value).toBe(false)
    })

    it('starts a new session, with the conversation so far, once the model or thinking changes', async () => {
        let label = 'Sonnet · low thinking'
        const picked = createResumeChat({
            read: () => ({ path: 'Resume', text: DOC, trackerId: null }),
            write: () => {},
            focused: () => true,
            runLabel: () => label,
        })
        await picked.send('One.')
        const first = currentId()
        emit({ type: 'text', text: 'Reply one.' }, first)
        emit({ type: 'turnEnd' }, first)
        await picked.send('Two.')
        expect(api.sendResumeChatMessage).toHaveBeenCalledTimes(1)

        emit({ type: 'turnEnd' }, first)
        label = 'Opus · high thinking'
        await picked.send('Three.')
        expect(api.stopResumeChat).toHaveBeenCalledExactlyOnceWith(first)
        expect(currentId()).not.toBe(first)
        expect(api.startResumeChat.mock.calls.at(-1)![1]).toMatchObject({
            message: 'Three.',
            history: [
                { role: 'user', text: 'One.' },
                { role: 'assistant', text: 'Reply one.' },
                { role: 'user', text: 'Two.' },
            ],
        })
        picked.dispose()
    })
})

describe('style edits', () => {
    const STYLE = '#set page(margin: 1in)\n'
    const STYLED = '#set page(margin: 0.5in)\n'
    /** The Style tab's buffer; null while it isn't open. */
    let styleBuffer: string | null
    let prepared: boolean

    function typeStyle(text: string) {
        styleBuffer = text
        chat.bufferChanged()
    }

    beforeEach(() => {
        chat.dispose()
        styleBuffer = null
        prepared = false
        chat = createResumeChat({
            read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId }),
            write: (text) => type(text),
            focused: () => true,
            style: {
                prepare: () => {
                    prepared = true
                    styleBuffer ??= STYLE
                    return Promise.resolve({ name: 'style.typ', text: styleBuffer })
                },
                read: () => styleBuffer,
                write: (text) => typeStyle(text),
            },
        })
    })

    async function styledExchange() {
        await chat.send('Narrower margins.')
        emit({ type: 'style', text: STYLED })
        emit({ type: 'turnEnd' })
    }

    it('opens the style first and sends it with the message', async () => {
        await chat.send('Hello.')
        expect(prepared).toBe(true)
        expect(api.startResumeChat.mock.calls[0][1]).toMatchObject({
            style: { name: 'style.typ', text: STYLE },
        })
    })

    it("writes the model's style edit into the style buffer, leaving the document", async () => {
        await styledExchange()
        expect(styleBuffer).toBe(STYLED)
        expect(buffer).toBe(DOC)
        expect(lastReply().edit).toEqual({
            before: DOC,
            after: DOC,
            style: { before: STYLE, after: STYLED },
            undone: false,
        })
    })

    it('skips a style edit when the style changed while the model was replying', async () => {
        await chat.send('Narrower margins.')
        typeStyle('#set page(margin: 2in)\n')
        emit({ type: 'style', text: STYLED })
        emit({ type: 'turnEnd' })
        expect(styleBuffer).toBe('#set page(margin: 2in)\n')
        expect(chat.error.value).toBe(t(STYLE_EDITS_SKIPPED))
        expect(lastReply()?.edit).toBeUndefined()
    })

    it('puts both files back with one undo', async () => {
        await chat.send('Both.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'style', text: STYLED })
        emit({ type: 'turnEnd' })
        expect(chat.undo(lastReply().id)).toBe(true)
        expect(buffer).toBe(DOC)
        expect(styleBuffer).toBe(STYLE)
        expect(lastReply().edit!.undone).toBe(true)
    })

    it('is not undoable once the style has changed since the reply, or its tab closed', async () => {
        await styledExchange()
        typeStyle(`${STYLED}// mine\n`)
        expect(chat.undoableId.value).toBeNull()
        typeStyle(STYLED)
        expect(chat.undoableId.value).toBe(lastReply().id)
        styleBuffer = null
        chat.bufferChanged()
        expect(chat.undoableId.value).toBeNull()
    })

    it("takes the style editor's own undo of the edits as an undo", async () => {
        await styledExchange()
        typeStyle(STYLE)
        expect(lastReply().edit!.undone).toBe(true)
        expect(roles().at(-1)).toBe('note')
    })
})

describe('the saved conversation (sc-298)', () => {
    const DOC_ID = '11111111-1111-4111-8111-111111111111'
    const SAVED = [
        { role: 'user' as const, text: 'Shorten it.' },
        { role: 'assistant' as const, text: 'Cut two bullets.' },
    ]

    /** The chats opened since the app started; most tests reopen `DOC_ID`'s tab in the same run. */
    let opened: Set<string>
    beforeEach(() => {
        opened = new Set([`resume:${DOC_ID}`])
        api.getChatReview.mockResolvedValue(null)
        api.deleteChatTranscript.mockResolvedValue(undefined)
    })

    /** A chat on the document `DOC_ID`, as DocumentTabs makes one. */
    function savedChatOn(key: string | null = DOC_ID) {
        chat.dispose()
        chat = createResumeChat({
            read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId }),
            write: (text) => type(text),
            saved: savedChat('resume', () => key, window.api, opened),
        })
    }

    /** Lets the load's promise land. */
    const loaded = () => new Promise((resolve) => setTimeout(resolve))

    describe('after a restart', () => {
        beforeEach(() => opened.clear())

        it('starts a new chat, forgetting the saved one, when no edits wait for review', async () => {
            api.getChatTranscript.mockResolvedValue(SAVED)
            savedChatOn()
            await loaded()
            expect(chat.status.value).toBe('idle')
            expect(chat.messages.value).toEqual([])
            expect(api.deleteChatTranscript).toHaveBeenCalledExactlyOnceWith('resume', DOC_ID)
            await chat.send('Fresh start.')
            expect(api.startResumeChat.mock.calls[0][1].history).toEqual([])
        })

        it('carries the chat on when edits wait for review', async () => {
            api.getChatTranscript.mockResolvedValue(SAVED)
            api.getChatReview.mockResolvedValue({
                files: { document: { base: DOC, text: EDITED, stale: [] } },
                accepted: false,
                rejected: false,
                untold: false,
                pages: null,
            })
            savedChatOn()
            await loaded()
            expect(chat.messages.value).toMatchObject(SAVED)
            expect(chat.proposal.value).not.toBeNull()
            expect(api.deleteChatTranscript).not.toHaveBeenCalled()
        })

        it('carries on a chat started since, when its tab is closed and opened again', async () => {
            api.getChatTranscript.mockResolvedValue(SAVED)
            savedChatOn()
            await loaded()
            savedChatOn()
            await loaded()
            expect(chat.messages.value).toMatchObject(SAVED)
        })
    })

    it('shows the saved conversation as stopped, and the next message carries it on', async () => {
        api.getChatTranscript.mockResolvedValue(SAVED)
        savedChatOn()
        await loaded()
        expect(api.getChatTranscript).toHaveBeenCalledWith('resume', DOC_ID)
        expect(chat.messages.value).toMatchObject(SAVED)
        expect(chat.status.value).toBe('stopped')
        await chat.send('And the second.')
        expect(api.startResumeChat.mock.calls[0][1].history).toEqual(SAVED)
    })

    it('stays idle when nothing was saved, or the document has no id', async () => {
        api.getChatTranscript.mockResolvedValue([])
        savedChatOn()
        await loaded()
        expect(chat.status.value).toBe('idle')
        savedChatOn(null)
        await loaded()
        expect(api.getChatTranscript).toHaveBeenCalledTimes(1)
    })

    it('holds a message sent before the load lands, then carries the saved chat on', async () => {
        let land!: (messages: typeof SAVED) => void
        api.getChatTranscript.mockReturnValue(new Promise((resolve) => (land = resolve)))
        savedChatOn()
        const sending = chat.send('Tighten it.')
        await loaded()
        expect(api.startResumeChat).not.toHaveBeenCalled()
        land(SAVED)
        await sending
        expect(roles()).toEqual(['user', 'assistant', 'user'])
        expect(api.startResumeChat.mock.calls[0][1].history).toEqual(SAVED)
    })

    it('holds a message sent during an unfinished "New chat" until the delete is done', async () => {
        api.getChatTranscript.mockResolvedValue([])
        let deleted!: () => void
        api.deleteChatTranscript.mockReturnValue(
            new Promise<void>((resolve) => (deleted = resolve)),
        )
        savedChatOn()
        await exchange()
        void chat.reset()
        const sending = chat.send('Fresh start.')
        await loaded()
        expect(api.startResumeChat).toHaveBeenCalledTimes(1)
        deleted()
        await sending
        expect(api.startResumeChat).toHaveBeenCalledTimes(2)
        expect(api.startResumeChat.mock.calls[1][1].history).toEqual([])
    })

    it('"New chat" forgets it once the session has stopped', async () => {
        api.getChatTranscript.mockResolvedValue([])
        api.deleteChatTranscript.mockResolvedValue(undefined)
        savedChatOn()
        await exchange()
        await chat.reset()
        expect(api.deleteChatTranscript).toHaveBeenCalledExactlyOnceWith('resume', DOC_ID)
        expect(api.stopResumeChat.mock.invocationCallOrder[0]).toBeLessThan(
            api.deleteChatTranscript.mock.invocationCallOrder[0],
        )
    })

    it('"New chat" before the load lands keeps the chat empty', async () => {
        let land!: (messages: typeof SAVED) => void
        api.getChatTranscript.mockReturnValue(new Promise((resolve) => (land = resolve)))
        api.deleteChatTranscript.mockResolvedValue(undefined)
        savedChatOn()
        await chat.reset()
        land(SAVED)
        await loaded()
        expect(chat.messages.value).toEqual([])
    })
})

// The Resumes page drops its buffers when left; the chat outlives it (sc-427).
describe('while no page shows the chat', () => {
    /** The buffer the page opens again on return, read from the file. */
    let reopened: string
    const reopen = (text: string) => {
        reopened = text
        return chat.attach({
            read: () => ({ path: 'jobs/Acme/Resume', text: reopened, trackerId }),
            write: (text) => {
                reopened = text
                chat.bufferChanged()
            },
        })
    }

    it('stops an idle session, keeping the conversation for the next message', async () => {
        await exchange()
        chat.detach()
        await flushPromises()
        expect(api.stopResumeChat).toHaveBeenCalledExactlyOnceWith(currentId())
        expect(chat.status.value).toBe('stopped')
        expect(roles()).toEqual(['user', 'assistant'])
    })

    it('lets a reply in progress finish, then stops its session and marks it unseen', async () => {
        await chat.send('Tighten it.')
        chat.detach()
        await flushPromises()
        expect(api.stopResumeChat).not.toHaveBeenCalled()
        emit({ type: 'text', text: 'Done.' })
        emit({ type: 'turnEnd' })
        await flushPromises()
        expect(lastReply().text).toBe('Done.')
        expect(chat.unseen.value).toBe(true)
        expect(api.stopResumeChat).toHaveBeenCalledOnce()
        expect(chat.status.value).toBe('stopped')
    })

    it('holds an edit made while away, writing nothing to the gone buffer', async () => {
        await chat.send('Tighten it.')
        chat.detach()
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        expect(buffer).toBe(DOC)
        expect(chat.error.value).toBeNull()
    })

    it('puts held edits in the reopened buffer when it reads as it did on leaving', async () => {
        await chat.send('Tighten it.')
        chat.detach()
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        await reopen(DOC)
        expect(reopened).toBe(EDITED)
        expect(chat.error.value).toBeNull()
        expect(chat.undoableId.value).toBe(lastReply().id)
    })

    it('skips held edits, saying so, when the file is not as the buffer was on leaving', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'document', text: EDITED })
        // The page asked about the unsaved edit, and the user discarded it.
        chat.detach()
        emit({ type: 'document', text: `${EDITED}- More\n` })
        emit({ type: 'turnEnd' })
        expect(chat.error.value).toBeNull()
        await reopen(DOC)
        expect(reopened).toBe(DOC)
        expect(chat.error.value).toBe(t(EDITS_SKIPPED))
    })

    it('lands the rest of a reply still running on return in the reopened buffer', async () => {
        await chat.send('Tighten it.')
        chat.detach()
        emit({ type: 'document', text: EDITED })
        await reopen(DOC)
        expect(reopened).toBe(EDITED)
        emit({ type: 'document', text: `${EDITED}- More\n` })
        emit({ type: 'turnEnd' })
        expect(reopened).toBe(`${EDITED}- More\n`)
        expect(chat.status.value).toBe('waiting')
    })

    it('reads the document as it was on leaving for the saved conversation', async () => {
        const forgot: string[] = []
        const kept = createResumeChat({
            read: () => ({ path: 'p', text: '---\nid: abc\n---\n', trackerId: null }),
            write: () => {},
            saved: {
                load: () => Promise.resolve({ messages: [], review: null }),
                forget: (t) => (forgot.push(t), Promise.resolve()),
            },
        })
        kept.detach()
        await kept.reset()
        expect(forgot).toEqual(['---\nid: abc\n---\n'])
        kept.dispose()
    })
})

describe('style edits while away (sc-427)', () => {
    const STYLE = '#set page(margin: 1in)\n'
    const STYLED = '#set page(margin: 0.5in)\n'
    let styleBuffer: string | null

    function styled(start: string | null) {
        styleBuffer = start
        return {
            prepare: () => {
                styleBuffer ??= STYLE
                return Promise.resolve({ name: 'style.typ' as const, text: styleBuffer })
            },
            read: () => styleBuffer,
            write: (text: string) => {
                styleBuffer = text
                chat.bufferChanged()
            },
        }
    }

    beforeEach(() => {
        chat.dispose()
        chat = createResumeChat({
            read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId }),
            write: (text) => type(text),
            focused: () => true,
            style: styled(null),
        })
    })

    it('opens the style again on return and puts the held edit in when it is unchanged', async () => {
        await chat.send('Narrower margins.')
        chat.detach()
        emit({ type: 'style', text: STYLED })
        emit({ type: 'turnEnd' })
        await chat.attach({
            read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId }),
            write: (text) => type(text),
            style: styled(null),
        })
        expect(styleBuffer).toBe(STYLED)
        expect(chat.error.value).toBeNull()
    })

    it('skips it when the style file changed', async () => {
        await chat.send('Narrower margins.')
        chat.detach()
        emit({ type: 'style', text: STYLED })
        emit({ type: 'turnEnd' })
        await chat.attach({
            read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId }),
            write: (text) => type(text),
            style: styled('#set page(margin: 2in)\n'),
        })
        expect(styleBuffer).toBe('#set page(margin: 2in)\n')
        expect(chat.error.value).toBe(t(STYLE_EDITS_SKIPPED))
    })
})
