// The resume chat with review on (sc-291): a reply's edits wait in a proposal instead of the
// buffer. The rules that matter are that nothing reaches the buffer but what the user accepts,
// that the model hears what was rejected, that a message while edits wait refines them, and
// that an edit on text the user changed since can't be accepted.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
    createResumeChat,
    savedChat,
    type ResumeChat,
    type SavedChat,
} from '../../../src/composables/resumeChat'
import { lineHunks, type Hunk } from '../../../src/composables/editProposal'
import type { ResumeChatEventBody, SavedChatReview } from '../../../src/shared/resumeChat'
import { fakeApi, type FakeApi } from '../helpers/api'
import { t } from '../../../src/i18n'

const DOC = [
    '# Ada',
    'intro',
    '## Work',
    '- built tools',
    '- led a team',
    '## School',
    'BSc',
    '',
].join('\n')
const INTRO = DOC.replace('intro', 'A sharper intro')
// Two hunks apart: the intro and the second bullet.
const EDITED = INTRO.replace('- led a team', '- led a team of five')
const STYLE = '#set page(margin: 1in)\n'
const STYLED = '#set page(margin: 0.5in)\n'

let api: FakeApi
let chat: ResumeChat
let buffer: string
let styleBuffer: string | null
let review: boolean
let writes: number
/** Per write, whether it took in reviewed edits, which the page writes line by line. */
let accepted: boolean[]
let shown: number
/** Per save, the file and what it read when saved. */
let saves: [string, string | null][]

function makeChat(saved?: SavedChat) {
    return createResumeChat({
        read: () => ({ path: 'jobs/Acme/Resume', text: buffer, trackerId: null }),
        write: (text, how) => {
            writes++
            accepted.push(!!how?.accepted)
            type(text)
        },
        save: () => saves.push(['document', buffer]),
        focused: () => true,
        review: () => review,
        saved,
        style: {
            prepare: () => {
                styleBuffer ??= STYLE
                return Promise.resolve({ name: 'style.typ', text: styleBuffer })
            },
            read: () => styleBuffer,
            write: (text) => {
                styleBuffer = text
                chat.bufferChanged()
            },
            save: () => saves.push(['style', styleBuffer]),
            show: () => shown++,
        },
    })
}

beforeEach(() => {
    api = fakeApi()
    api.startResumeChat.mockResolvedValue({ liveChats: 1 })
    api.sendResumeChatMessage.mockResolvedValue(undefined)
    api.stopResumeChat.mockResolvedValue(undefined)
    buffer = DOC
    styleBuffer = null
    review = true
    writes = 0
    accepted = []
    shown = 0
    saves = []
    chat = makeChat()
})

afterEach(() => chat.dispose())

/** The buffer changes, by the chat or by hand. */
function type(text: string) {
    buffer = text
    chat.bufferChanged()
}

const currentId = () => api.startResumeChat.mock.calls.at(-1)![0]

const emit = (body: ResumeChatEventBody) =>
    api.emit('onResumeChatEvent', { ...body, sessionId: currentId() })

/** A message answered with `text` as the document, so the proposal holds it. */
async function proposed(text = EDITED, message = 'Tighten it.') {
    await chat.send(message)
    emit({ type: 'text', text: 'Done.' })
    emit({ type: 'document', text })
    emit({ type: 'turnEnd' })
}

/** The proposal's hunks against the buffer, as the diff would show them. */
const hunks = (): Hunk[] => lineHunks(buffer, chat.proposal.value!.files.document!.text)

const lastReply = () => chat.messages.value.findLast((m) => m.role === 'assistant')!
/** The last message's turn, without the style every message carries here. */
function lastSent() {
    const { style: _style, ...turn } = api.sendResumeChatMessage.mock.calls.at(-1)![1]
    return turn
}

describe('a reply with review on', () => {
    it('holds its edits in a proposal, leaving the buffer as it was', async () => {
        await proposed()
        expect(buffer).toBe(DOC)
        expect(writes).toBe(0)
        expect(chat.proposal.value!.files.document).toEqual({ base: DOC, text: EDITED, stale: [] })
        expect(chat.proposedFiles().document).toBe(EDITED)
    })

    it("marks the reply's edits as waiting, with no undo", async () => {
        await proposed()
        expect(lastReply().edit).toMatchObject({ before: DOC, after: EDITED, review: 'pending' })
        expect(chat.proposal.value!.messageIds).toEqual([lastReply().id])
        expect(chat.undoableId.value).toBeNull()
    })

    it('shows the page count the check rendered, until the proposal changes', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'checking' })
        emit({ type: 'checked', pages: 2 })
        emit({ type: 'turnEnd' })
        expect(chat.proposal.value!.pages).toBe(2)
        chat.rejectHunk('document', hunks()[0])
        expect(chat.proposal.value!.pages).toBeNull()
    })

    it('shows no proposal until the reply ends, then all of it at once', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'document', text: INTRO })
        emit({ type: 'document', text: EDITED })
        expect(chat.proposal.value!.files.document!.text).toBe(EDITED)
        expect(chat.shownProposal.value).toBeNull()
        emit({ type: 'turnEnd' })
        expect(chat.shownProposal.value!.files.document!.text).toBe(EDITED)
    })

    it('keeps showing the proposal a refining reply started from until it ends', async () => {
        await proposed(INTRO)
        await chat.send('Now the bullet.')
        emit({ type: 'document', text: EDITED })
        expect(chat.shownProposal.value!.files.document!.text).toBe(INTRO)
        emit({ type: 'turnEnd' })
        expect(chat.shownProposal.value!.files.document!.text).toBe(EDITED)
    })

    it('refuses review steps while the model is still editing', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'document', text: EDITED })
        expect(chat.acceptAll()).toBe(false)
        expect(chat.rejectHunk('document', hunks()[0])).toBe(false)
        expect(buffer).toBe(DOC)
    })
})

describe('accepting', () => {
    it('writes only the accepted hunk, keeping the rest proposed', async () => {
        await proposed()
        const [intro] = hunks()
        expect(chat.acceptHunk('document', intro)).toBe(true)
        expect(buffer).toBe(INTRO)
        expect(chat.proposal.value!.files.document!.text).toBe(EDITED)
        expect(hunks()).toHaveLength(1)
    })

    it('ends the review once every hunk is accepted, as accepted, telling the model nothing', async () => {
        await proposed()
        chat.acceptHunk('document', hunks()[1])
        chat.acceptHunk('document', hunks()[0])
        expect(buffer).toBe(EDITED)
        expect(chat.proposal.value).toBeNull()
        expect(lastReply().edit!.review).toBe('accepted')
        await chat.send('Thanks.')
        expect(lastSent()).toEqual({ message: 'Thanks.', text: EDITED })
    })

    it('"Accept all" writes the whole proposal in one write and ends the review', async () => {
        await proposed()
        expect(chat.acceptAll()).toBe(true)
        expect(buffer).toBe(EDITED)
        expect(writes).toBe(1)
        expect(chat.proposal.value).toBeNull()
        expect(lastReply().edit!.review).toBe('accepted')
    })

    it('saves the document once an accepted hunk is in it', async () => {
        await proposed()
        chat.acceptHunk('document', hunks()[0])
        expect(saves).toEqual([['document', INTRO]])
    })

    it('saves nothing on a reject', async () => {
        await proposed()
        chat.rejectHunk('document', hunks()[0])
        chat.rejectAll()
        expect(saves).toEqual([])
    })
})

describe('rejecting', () => {
    it('"Reject all" leaves the buffer, and the next message says the edits were rejected', async () => {
        await proposed()
        expect(chat.rejectAll()).toBe(true)
        expect(buffer).toBe(DOC)
        expect(writes).toBe(0)
        expect(chat.proposal.value).toBeNull()
        expect(lastReply().edit!.review).toBe('rejected')
        expect(chat.messages.value.at(-1)).toMatchObject({
            role: 'note',
            text: t('shared.resumeChat.rejectNote'),
        })
        await chat.send('Try again.')
        expect(lastSent()).toEqual({ message: 'Try again.', text: DOC, rejected: 'all' })
        // Told once.
        emit({ type: 'turnEnd' })
        await chat.send('And again.')
        expect(lastSent()).toEqual({ message: 'And again.', text: DOC })
    })

    it('rejecting one hunk takes it out of the proposal, leaving the buffer', async () => {
        await proposed()
        expect(chat.rejectHunk('document', hunks()[1])).toBe(true)
        expect(buffer).toBe(DOC)
        expect(chat.proposal.value!.files.document!.text).toBe(INTRO)
    })

    it('a review that accepted some and rejected the rest reads so, and the model hears of it', async () => {
        await proposed()
        chat.acceptHunk('document', hunks()[0])
        chat.rejectHunk('document', hunks()[0])
        expect(buffer).toBe(INTRO)
        expect(chat.proposal.value).toBeNull()
        expect(lastReply().edit!.review).toBe('partly')
        await chat.send('Fine.')
        expect(lastSent()).toEqual({ message: 'Fine.', text: INTRO, rejected: 'some' })
    })

    it('tells the model again when the message saying so is refused', async () => {
        await proposed()
        chat.rejectAll()
        api.sendResumeChatMessage.mockRejectedValueOnce(new Error('nope'))
        await chat.send('Try again.')
        await chat.send('Try again.')
        expect(lastSent()).toMatchObject({ rejected: 'all' })
    })
})

describe('a message while edits wait for review', () => {
    it('sends the proposal as the document, and stacks the new edits onto the same review', async () => {
        await proposed(INTRO)
        const first = lastReply().id
        await chat.send('Now the bullet.')
        // The model works from the proposal; nothing says it was the user's edit or an undo.
        expect(lastSent()).toEqual({ message: 'Now the bullet.', text: INTRO })
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        expect(buffer).toBe(DOC)
        expect(chat.proposal.value!.files.document).toEqual({ base: DOC, text: EDITED, stale: [] })
        expect(chat.proposal.value!.messageIds).toEqual([first, lastReply().id])
        chat.rejectAll()
        expect(chat.messages.value.find((m) => m.id === first)!.edit!.review).toBe('rejected')
    })

    it('sends the proposal less the hunks the user rejected, saying some were rejected', async () => {
        await proposed()
        chat.rejectHunk('document', hunks()[1])
        await chat.send('Keep going.')
        expect(lastSent()).toEqual({ message: 'Keep going.', text: INTRO, rejected: 'some' })
        expect(chat.messages.value.at(-2)).toMatchObject({
            role: 'note',
            text: t('shared.resumeChat.rejectSomeNote'),
        })
    })

    it('tells a rejection once: accepting the refined edits after says nothing more', async () => {
        await proposed()
        const edited = lastReply()
        chat.rejectHunk('document', hunks()[1])
        await chat.send('Keep going.')
        emit({ type: 'turnEnd' })
        const notes = () => chat.messages.value.filter((m) => m.role === 'note').length
        expect(notes()).toBe(1)
        chat.acceptAll()
        expect(chat.messages.value.find((m) => m.id === edited.id)!.edit!.review).toBe('partly')
        expect(notes()).toBe(1)
        await chat.send('Thanks.')
        expect(lastSent()).toEqual({ message: 'Thanks.', text: INTRO })
    })

    it('refines in review even with the setting turned off since', async () => {
        await proposed(INTRO)
        review = false
        await chat.send('Now the bullet.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        expect(buffer).toBe(DOC)
        expect(chat.proposal.value!.files.document!.text).toBe(EDITED)
    })
})

describe('a buffer that changes while edits wait', () => {
    it('moves the proposal past a change clear of its edits', async () => {
        await proposed()
        type(DOC.replace('BSc', 'BSc, MSc'))
        expect(chat.proposal.value!.files.document).toEqual({
            base: DOC.replace('BSc', 'BSc, MSc'),
            text: EDITED.replace('BSc', 'BSc, MSc'),
            stale: [],
        })
    })

    it('flags a hunk on text the user changed, which then can only be rejected', async () => {
        await proposed()
        type(DOC.replace('- led a team', '- led the platform team'))
        const [intro, bullet] = hunks()
        const { stale } = chat.proposal.value!.files.document!
        expect(stale).toHaveLength(1)
        expect(chat.acceptHunk('document', bullet)).toBe(false)
        expect(buffer).toBe(DOC.replace('- led a team', '- led the platform team'))
        expect(chat.acceptHunk('document', intro)).toBe(true)
        expect(chat.rejectHunk('document', hunks()[0])).toBe(true)
        expect(chat.proposal.value).toBeNull()
        expect(buffer).toBe(INTRO.replace('- led a team', '- led the platform team'))
    })

    it('"Accept all" leaves a stale hunk out, and reads as some accepted', async () => {
        await proposed()
        const typed = DOC.replace('- led a team', '- led the platform team')
        type(typed)
        chat.acceptAll()
        expect(buffer).toBe(typed.replace('intro', 'A sharper intro'))
        expect(lastReply().edit!.review).toBe('partly')
    })

    it('a message drops the stale hunks from what the model refines', async () => {
        await proposed()
        const typed = DOC.replace('- led a team', '- led the platform team')
        type(typed)
        await chat.send('Go on.')
        expect(lastSent()).toEqual({
            message: 'Go on.',
            text: typed.replace('intro', 'A sharper intro'),
            rejected: 'some',
        })
    })

    it('waits for the reply to end before lining the proposal up again', async () => {
        await chat.send('Tighten it.')
        emit({ type: 'document', text: EDITED })
        // The Style form wrote front matter while the model was replying.
        type(`---\nid: 1\n---\n${DOC}`)
        expect(chat.proposal.value!.files.document!.base).toBe(DOC)
        emit({ type: 'turnEnd' })
        expect(chat.proposal.value!.files.document).toEqual({
            base: `---\nid: 1\n---\n${DOC}`,
            text: `---\nid: 1\n---\n${EDITED}`,
            stale: [],
        })
        expect(chat.error.value).toBeNull()
    })
})

describe('style edits in review', () => {
    it('holds them in the proposal and shows the Style tab', async () => {
        await chat.send('Both.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'style', text: STYLED })
        emit({ type: 'style', text: `${STYLED}// more\n` })
        emit({ type: 'turnEnd' })
        expect(styleBuffer).toBe(STYLE)
        expect(shown).toBe(1)
        expect(chat.proposal.value!.files.style!.text).toBe(`${STYLED}// more\n`)
    })

    it('"Accept all" writes both files and "Reject all" neither', async () => {
        await chat.send('Both.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'style', text: STYLED })
        emit({ type: 'turnEnd' })
        chat.acceptAll()
        expect([buffer, styleBuffer]).toEqual([EDITED, STYLED])
        expect(saves).toEqual([
            ['document', EDITED],
            ['style', STYLED],
        ])

        await chat.send('Again.')
        emit({ type: 'style', text: STYLE })
        emit({ type: 'turnEnd' })
        chat.rejectAll()
        expect(styleBuffer).toBe(STYLED)
    })

    it('a closed Style tab takes its proposed edits with it', async () => {
        await chat.send('Both.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'style', text: STYLED })
        emit({ type: 'turnEnd' })
        styleBuffer = null
        chat.bufferChanged()
        expect(chat.proposal.value!.files.style).toBeUndefined()
        chat.acceptAll()
        expect(lastReply().edit!.review).toBe('partly')
    })
})

describe('with review off', () => {
    it('writes the edits straight into the buffer, with "Undo changes", as before', async () => {
        review = false
        await proposed()
        expect(buffer).toBe(EDITED)
        expect(chat.proposal.value).toBeNull()
        expect(lastReply().edit!.review).toBeUndefined()
        expect(chat.undoableId.value).toBe(lastReply().id)
        chat.undo(lastReply().id)
        // Only accepting reviewed edits saves; these stay unsaved, as typed.
        expect(saves).toEqual([])
        // As one span, as before: only accepted review edits are written line by line.
        expect(accepted).toEqual([false, false])
    })

    it('writes accepted edits as accepted, for the page to write them line by line', async () => {
        await proposed()
        chat.acceptHunk('document', hunks()[0])
        chat.acceptAll()
        expect(accepted).toEqual([true, true])
    })

    it('writes a message sent `direct` straight in with review on, as a new resume is built', async () => {
        await chat.send('Build it.', { direct: true })
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        expect(buffer).toBe(EDITED)
        expect(chat.proposal.value).toBeNull()
    })
})

describe('while no page shows the chat (sc-427)', () => {
    let reopened: string
    const reopen = (text: string) => {
        reopened = text
        return chat.attach({
            read: () => ({ path: 'jobs/Acme/Resume', text: reopened, trackerId: null }),
            write: (text) => {
                reopened = text
                chat.bufferChanged()
            },
        })
    }

    it('keeps a proposal made while away for the page to show on return', async () => {
        await chat.send('Tighten it.')
        chat.detach()
        emit({ type: 'document', text: EDITED })
        emit({ type: 'turnEnd' })
        await flushPromises()
        await reopen(DOC)
        expect(reopened).toBe(DOC)
        expect(chat.proposal.value!.files.document).toEqual({ base: DOC, text: EDITED, stale: [] })
        expect(chat.error.value).toBeNull()
        chat.acceptAll()
        expect(reopened).toBe(EDITED)
    })

    it('lines the proposal up with a file that changed while away, flagging what it meets', async () => {
        await proposed()
        chat.detach()
        const changed = DOC.replace('- led a team', '- led a large team')
        await reopen(changed)
        expect(chat.proposal.value!.files.document!.base).toBe(changed)
        expect(chat.proposal.value!.files.document!.stale).toHaveLength(1)
    })
})

describe('after a restart', () => {
    const DOC_ID = '11111111-1111-4111-8111-111111111111'
    const SAVED = [
        { role: 'user' as const, text: 'Tighten it.' },
        { role: 'assistant' as const, text: 'Done.' },
    ]
    const KEPT: SavedChatReview = {
        files: { document: { base: DOC, text: EDITED, stale: [] } },
        accepted: false,
        rejected: false,
        untold: false,
        pages: null,
    }

    /** The chat as the page makes it on a fresh start, with what was saved for the document. */
    async function restarted(review: SavedChatReview | null) {
        api.getChatTranscript.mockResolvedValue(SAVED)
        api.getChatReview.mockResolvedValue(review)
        chat.dispose()
        chat = makeChat(savedChat('resume', () => DOC_ID, window.api, new Set()))
        await flushPromises()
    }

    it('keeps the edits waiting as they change, and forgets them when the review ends', async () => {
        await restarted(null)
        await proposed()
        expect(api.saveChatReview).toHaveBeenLastCalledWith('resume', DOC_ID, KEPT)
        chat.rejectHunk('document', hunks()[0])
        expect(api.saveChatReview.mock.lastCall![2]).toMatchObject({ rejected: true, untold: true })
        chat.acceptAll()
        expect(api.saveChatReview).toHaveBeenLastCalledWith('resume', DOC_ID, null)
    })

    it('brings the edits back for review, answered for by the last reply', async () => {
        await restarted(KEPT)
        expect(chat.status.value).toBe('stopped')
        expect(buffer).toBe(DOC)
        expect(chat.proposal.value!.files.document).toEqual(KEPT.files.document)
        expect(chat.proposal.value!.messageIds).toEqual([lastReply().id])
        expect(lastReply().edit).toMatchObject({ review: 'pending', before: DOC, after: EDITED })
        chat.acceptAll()
        expect(buffer).toBe(EDITED)
        expect(lastReply().edit!.review).toBe('accepted')
    })

    it('lines them up with a document that changed since they were made', async () => {
        buffer = DOC.replace('- led a team', '- led a large team')
        await restarted(KEPT)
        expect(chat.proposal.value!.files.document!.base).toBe(buffer)
        expect(chat.proposal.value!.files.document!.stale).toHaveLength(1)
    })

    it("opens the Style tab's buffer for style edits, so they aren't dropped", async () => {
        await restarted({ ...KEPT, files: { style: { base: STYLE, text: STYLED, stale: [] } } })
        expect(styleBuffer).toBe(STYLE)
        expect(chat.proposal.value!.files.style!.text).toBe(STYLED)
        expect(lastReply().edit).toMatchObject({ style: { before: STYLE, after: STYLED } })
    })
})
