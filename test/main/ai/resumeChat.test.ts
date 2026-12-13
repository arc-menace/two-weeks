// The resume chat's session in main, on the fake AI provider the test drives.
// Guards what the renderer relies on: the events it receives, the document the
// model's edits build, the retry loop for edits that could not be applied, what
// the model is told when the document changed under it, and untrusted input
// checked at the door. The prompts are the real ones from the repo's prompts/ folder.
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CANARY } from '../../../src/main/ai/canary'
import { t } from '../../../src/i18n'
import {
    chatTranscriptsSettled,
    deleteChatTranscript,
    purgeChatTranscripts,
    readChatReview,
    readChatTranscript,
    writeChatReview,
    writeChatTranscript,
} from '../../../src/main/ai/chatTranscripts'
import { initPrompts } from '../../../src/main/ai/prompts'
import {
    findResumeChat,
    SendResumeChatMessage,
    StartResumeChat,
    StopResumeChat,
    setDraftRenderer,
} from '../../../src/main/ai/resumeChat'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import { setAiTraceSink } from '../../../src/main/ai/aiTrace'
import type { AiTraceEvent } from '../../../src/shared/aiTrace'
import { renderDraft, type Draft, type DraftRender } from '../../../src/main/ai/resumeChatChecks'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import { CreateStarter } from '../../../src/main/documents/documentTemplates'
import {
    MAX_RESUME_CHAT_MESSAGE_LENGTH,
    type ResumeChatEvent,
    type ResumeChatStartOptions,
    type ResumeChatTurn,
    type SavedChatReview,
    rejectNote,
    undoNote,
} from '../../../src/shared/resumeChat'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationTracker,
    makeCompany,
    makeJobListing,
    makeJournalEntry,
    makeSkill,
    makeUser,
    makeWorkExperience,
} from '../helpers/factories'
import {
    FAKE_NOT_INSTALLED,
    shown,
    tracedReplies,
    tracedTurns,
    useFakeProvider,
} from './fakeProvider'

setupTestDb()
const ai = useFakeProvider()

const ID = '3f0c7a52-9d1e-4b1a-8c55-0a1b2c3d4e5f'
const OTHER_ID = '9b2e6d10-4c3a-4f7e-9a8b-1c2d3e4f5a6b'

const DOC = `---
id: 11111111-1111-4111-8111-111111111111
name: Ann Lee
---

## Experience

- Built internal tools
- Led a team of four
`

const OPTIONS: ResumeChatStartOptions = {
    path: 'jobs/Acme - Engineer/Resume',
    trackerId: null,
    history: [],
    message: 'Tighten the first bullet.',
    text: DOC,
}

const edit = (find: string, replace: string) =>
    `<edit>\n<find>\n${find}\n</find>\n<replace>\n${replace}\n</replace>\n</edit>`
const GOOD_EDIT = edit('- Built internal tools', '- Built a triage tool')
const EDITED = DOC.replace('- Built internal tools', '- Built a triage tool')
const BAD_EDIT = edit('- Built external tools', '- Nope')

const STYLE =
    '#let resume(margin: 0.6in, ..rest, body) = {\n  set page(margin: margin)\n  body\n}\n'
const styleEdit = (find: string, replace: string) =>
    `<style-edit>\n<find>\n${find}\n</find>\n<replace>\n${replace}\n</replace>\n</style-edit>`
const GOOD_STYLE_EDIT = styleEdit(
    '  set page(margin: margin)',
    '  set page(margin: margin, columns: 2)',
)
const STYLED = STYLE.replace('margin: margin)', 'margin: margin, columns: 2)')
const WITH_STYLE = { style: { name: 'style.typ' as const, text: STYLE } }

const send = (id: string, turn: unknown) => SendResumeChatMessage(id, turn as ResumeChatTurn)

beforeEach(async () => {
    initPrompts(fileURLToPath(new URL('../../../prompts', import.meta.url)))
    // An empty resume folder: no master resume unless a test makes one.
    const root = path.join(testDir(), 'resumes')
    await rm(root, { recursive: true, force: true })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
    })
    // Off, so a reply's end stays synchronous; 'the check' turns it on with a fake.
    setDraftRenderer(null)
})

afterEach(() => {
    shutdownAi()
    setDraftRenderer(renderDraft)
    vi.restoreAllMocks()
})

/** Starts a chat for a user with AI on, and returns its events and fake session. */
async function begin(options: Partial<ResumeChatStartOptions> = {}, id = ID) {
    const events: ResumeChatEvent[] = []
    const opening = { ...OPTIONS, ...options }
    await StartResumeChat(id, opening, (event) => events.push(shown(event)))
    const cli = ai.last
    // Held here, since a stop forgets the chat while its check may still be running.
    const session = findResumeChat(/^id: (\S+)$/m.exec(opening.text)?.[1] ?? '')
    return {
        events,
        cli,
        /** Waits for the check after the reply's edits, if one is running. */
        checked: () => session?.checked,
        /** The model streams `text` and finishes the turn. */
        reply: (text: string) => cli.reply(text),
        types: () => events.map((e) => e.type),
        /** The documents sent to the renderer, in order. */
        documents: () => events.flatMap((e) => (e.type === 'document' ? [e.text] : [])),
        /** The look files sent to the renderer, in order. */
        styles: () => events.flatMap((e) => (e.type === 'style' ? [e.text] : [])),
        /** Everything the user was shown as chat text. */
        shown: () => events.flatMap((e) => (e.type === 'text' ? [e.text] : [])).join(''),
        errors: () => events.flatMap((e) => (e.type === 'error' ? [e.message] : [])),
    }
}

describe('starting', () => {
    it('is refused with AI features off, before any session starts', async () => {
        await makeUser({ aiFeaturesEnabled: false })
        await expect(begin()).rejects.toThrow('AI features are turned off.')
        expect(ai.starts).toBe(0)
    })

    it.each(['', 'not-a-uuid', 42])('refuses %j as a chat id', async (id) => {
        await makeUser({ aiFeaturesEnabled: true })
        await expect(begin({}, id as string)).rejects.toThrow('Invalid chat id.')
    })

    it('refuses an id that is already running', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        await begin()
        await expect(begin()).rejects.toThrow('Invalid chat id.')
    })

    it.each([
        ['an empty message', { message: '   ' }, 'The message is empty.'],
        [
            'a message over the limit',
            { message: 'x'.repeat(MAX_RESUME_CHAT_MESSAGE_LENGTH + 1) },
            'The message is too long.',
        ],
        [
            'a document that is not text',
            { text: 7 as unknown as string },
            'The document is too long for the AI chat.',
        ],
    ])('refuses %s', async (_name, options, message) => {
        await makeUser({ aiFeaturesEnabled: true })
        await expect(begin(options)).rejects.toThrow(message)
        expect(ai.starts).toBe(0)
    })

    it("reports a provider that isn't installed, and frees the id", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        ai.installed = false
        await expect(begin()).rejects.toThrow(FAKE_NOT_INSTALLED)
        ai.installed = true
        await expect(begin()).resolves.toBeDefined()
    })

    it("runs the model and thinking level from the user's resume chat settings", async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            resumeAiModel: 'fake-small',
            resumeAiEffort: 'high',
        })
        const { cli } = await begin()
        expect(cli.options).toMatchObject({
            model: 'fake-small',
            effort: 'high',
            feature: 'resume-chat',
        })
    })

    it("defaults to the provider's writing model at medium, whatever the interview runs", async () => {
        await makeUser({ aiFeaturesEnabled: true, aiModel: 'fake-small', aiEffort: 'low' })
        const { cli } = await begin()
        expect(cli.options).toMatchObject({ model: 'fake-large', effort: 'medium' })
    })

    it("falls back to the provider's writing model for a model it no longer has", async () => {
        await makeUser({ aiFeaturesEnabled: true, resumeAiModel: 'retired-model' })
        const { cli } = await begin()
        expect(cli.options.model).toBe('fake-large')
    })

    it('gives the model the edit format last in its system prompt, after the user notes', async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            aiPrompts: JSON.stringify({
                'resume-chat': { notes: 'British spelling.', custom: false, parts: {} },
            }),
        })
        const { systemPrompt } = (await begin()).cli.options
        expect(systemPrompt).toContain('You are a resume editor')
        expect(systemPrompt.indexOf('British spelling.')).toBeGreaterThan(0)
        expect(systemPrompt.indexOf('## Editing the document')).toBeGreaterThan(
            systemPrompt.indexOf('British spelling.'),
        )
    })
})

describe('one chat per document (sc-290)', () => {
    const DOC_ID = '11111111-1111-4111-8111-111111111111'

    beforeEach(async () => {
        await makeUser({ aiFeaturesEnabled: true })
    })

    it('is found by the front matter id while its session runs', async () => {
        await begin()
        expect(findResumeChat(DOC_ID)).toBeDefined()
        await StopResumeChat(ID)
        expect(findResumeChat(DOC_ID)).toBeUndefined()
    })

    it('stops a session still running on the same document when another starts', async () => {
        const first = await begin()
        await begin({}, OTHER_ID)
        expect(first.cli.stopped).toBe(true)
        expect(findResumeChat(DOC_ID)?.id).toBe(OTHER_ID)
    })

    it('is found by nothing when the document has no usable id', async () => {
        await begin({ text: '# No front matter\n' })
        expect(findResumeChat(DOC_ID)).toBeUndefined()
    })

    it('answers with the live chats, this one included, and never refuses past the warning', async () => {
        const ids = [ID, OTHER_ID, crypto.randomUUID(), crypto.randomUUID()]
        const counts: number[] = []
        for (const id of ids) {
            const text = DOC.replace(DOC_ID, crypto.randomUUID())
            const started = await StartResumeChat(id, { ...OPTIONS, text }, () => {})
            counts.push(started.liveChats)
        }
        expect(counts).toEqual([1, 2, 3, 4])
    })
})

describe('folder tools (sc-290)', () => {
    beforeEach(async () => {
        await makeUser({ aiFeaturesEnabled: true })
    })

    it("reads the document's resume folder, told where the document is in it", async () => {
        ai.capabilities.folderTools = true
        const { cli } = await begin()
        expect(cli.options.tools).toEqual({ folder: path.join(testDir(), 'resumes') })
        expect(cli.sent[0]).toContain('the Read, Glob and Grep tools')
        expect(cli.sent[0]).toContain('`jobs/Acme - Engineer/Resume/document.md`')
    })

    it('runs without tools, and says so, on a provider that cannot hold reads to it', async () => {
        ai.capabilities.folderTools = false
        const { cli } = await begin()
        expect(cli.options.tools).toBeUndefined()
        expect(cli.sent[0]).toContain('You have no tools')
        expect(cli.sent[0]).not.toContain('Read, Glob')
    })

    it('runs without tools for a document with no path', async () => {
        ai.capabilities.folderTools = true
        const { cli } = await begin({ path: '' })
        expect(cli.options.tools).toBeUndefined()
        expect(cli.sent[0]).toContain('You have no tools')
    })
})

describe('the first message', () => {
    it('carries the document, its name and kind, and ends with what the user said', async () => {
        await makeUser({ aiFeaturesEnabled: true, firstName: 'Ann' })
        const { cli } = await begin()
        const [sent] = cli.sent
        expect(sent).toContain('The user is Ann.')
        expect(sent).toContain('"Resume", a resume')
        expect(sent).toContain(`<document>\n${DOC}\n</document>`)
        expect(sent!.endsWith('Tighten the first bullet.')).toBe(true)
        expect(sent).not.toContain('{{')
    })

    it('reads the kind from the front matter', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const text = '---\nkind: cover-letter\n---\n\nDear team,\n'
        const { cli } = await begin({ text, path: 'Letter' })
        expect(cli.sent[0]).toContain('"Letter", a cover letter')
    })

    it('carries the journal: jobs with their highlights, and skills', async () => {
        await makeUser({ aiFeaturesEnabled: true, journalNotes: 'Prefers small teams.' })
        const company = await makeCompany({ name: 'Initech' })
        const job = await makeWorkExperience({ title: 'Platform Engineer', companyId: company.id })
        await makeJournalEntry({ workExperienceId: job.id, title: 'Cut build times in half' })
        await makeSkill({ name: 'Rust', yearsOfExperience: 4 })
        const [sent] = (await begin()).cli.sent
        expect(sent).toContain('Platform Engineer')
        expect(sent).toContain('Initech')
        expect(sent).toContain('Cut build times in half')
        expect(sent).toContain('Prefers small teams.')
        expect(sent).toContain('"name": "Rust"')
    })

    it('carries the profile contact details for the header', async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            firstName: 'Ann',
            lastName: 'Lee',
            email: 'ann@example.com',
            phone: '555-0100',
        })
        const [sent] = (await begin()).cli.sent
        expect(sent).toContain('"name": "Ann Lee"')
        expect(sent).toContain('"email": "ann@example.com"')
        expect(sent).toContain('"phone": "555-0100"')
    })

    it('says so when there is no master resume and no linked application', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const [sent] = (await begin()).cli.sent
        expect(sent).toContain('<master_resume>\nNone.\n</master_resume>')
        expect(sent).toContain('None: this document is not linked to an application.')
    })

    it("carries the linked application's listing", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const company = await makeCompany({ name: 'Globex' })
        const listing = await makeJobListing({
            jobTitle: 'Staff Engineer',
            companyId: company.id,
            description: 'You will own the billing platform.',
            skills: JSON.stringify([
                { name: 'Go', years: 5 },
                { name: 'Kafka', years: null },
            ]),
        })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const [sent] = (await begin({ trackerId: tracker.id })).cli.sent
        expect(sent).toContain('Job title: Staff Engineer')
        expect(sent).toContain('Company: Globex')
        expect(sent).toContain('Skills it asks for: Go (5+ years), Kafka')
        expect(sent).toContain('You will own the billing platform.')
    })

    it.each(['not-a-uuid', OTHER_ID])('goes on without a listing for tracker %s', async (id) => {
        await makeUser({ aiFeaturesEnabled: true })
        const [sent] = (await begin({ trackerId: id })).cli.sent
        expect(sent).toContain('None: this document is not linked to an application.')
    })

    it('carries the default resume template as the master resume', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const master = await CreateStarter('resume')
        const [sent] = (await begin()).cli.sent
        expect(sent).toContain(`<master_resume>\n${master.content}`)
    })

    it('leaves the master out when the chat is on the master itself', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const master = await CreateStarter('resume')
        const [sent] = (await begin({ path: master.path })).cli.sent
        expect(sent).toContain('<master_resume>\nNone.\n</master_resume>')
    })

    it('carries the conversation so far when a stopped chat carries on', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const { cli } = await begin({
            history: [
                { role: 'user', text: 'Shorten it.' },
                { role: 'assistant', text: 'Cut two bullets.' },
                { role: 'note', text: "You undid the AI's edits" },
                { role: 'assistant', text: '   ' },
            ],
        })
        expect(cli.sent[0]).toContain(
            "User: Shorten it.\n\nAssistant: Cut two bullets.\n\n(You undid the AI's edits)\n</transcript>",
        )
        expect(cli.sent[0]!.endsWith('Tighten the first bullet.')).toBe(true)
    })

    it('has no transcript part in a fresh chat', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        expect((await begin()).cli.sent[0]).not.toContain('<transcript>')
    })

    it('drops the oldest messages of a history that runs long', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const { cli } = await begin({
            history: [
                { role: 'user', text: `oldest ${'x'.repeat(50_000)}` },
                { role: 'assistant', text: `middle ${'y'.repeat(30_000)}` },
                { role: 'user', text: 'newest' },
            ],
        })
        expect(cli.sent[0]).toContain('User: newest')
        expect(cli.sent[0]).toContain('Assistant: middle')
        expect(cli.sent[0]).not.toContain('oldest')
    })

    it('says the edits were undone when the first message of a new session follows an undo', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const { cli } = await begin({ undid: true })
        expect(cli.sent[0]).toContain('The user undid the edits from your last reply')
    })

    it('says a review rejected the edits when a new session follows it (sc-291)', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const { cli } = await begin({ rejected: 'some' })
        expect(cli.sent[0]).toContain('rejected some of them')
    })
})

describe('replies', () => {
    it('streams the text and ends the turn', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply('Which bullet?')
        expect(chat.events).toEqual([
            { sessionId: ID, type: 'text', text: 'Which bullet?' },
            { sessionId: ID, type: 'turnEnd' },
        ])
    })

    it('shows a reply the provider did not stream', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.cli.reply('Whole message.', { stream: false })
        expect(chat.shown()).toBe('Whole message.')
    })

    it("reports the reply's tokens with the turn's end", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        const usage = { inputTokens: 1200, outputTokens: 80 }
        chat.cli.reply('Done.', { end: { usage } })
        expect(chat.events).toContainEqual({ sessionId: ID, type: 'usage', usage })
        expect(chat.events.at(-1)).toEqual({ sessionId: ID, type: 'turnEnd', usage })
    })

    it("words a failed turn with the provider's own message", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.cli.fail('rate limited')
        expect(chat.errors()).toEqual(['[fake] rate limited (send your message again)'])
        expect(chat.types().at(-1)).toBe('turnEnd')
    })

    it('says when signing in would fix the error, for the panel to offer it (sc-391)', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.cli.fail('Please run /login')
        expect(chat.events.find((e) => e.type === 'error')).toMatchObject({ signIn: true })
        chat.cli.exit('Please run /login')
        expect(chat.events.filter((e) => e.type === 'error').at(-1)).toMatchObject({
            signIn: true,
        })
    })

    it('reports a process that dies, and ends the chat', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.cli.exit('The CLI crashed.')
        expect(chat.events).toEqual([
            {
                sessionId: ID,
                type: 'error',
                message: '[fake] The CLI crashed. (send your message again)',
            },
            { sessionId: ID, type: 'ended' },
        ])
        await expect(send(ID, { message: 'Hello?', text: DOC })).rejects.toThrow(
            'This chat has ended.',
        )
    })
})

describe('the canary (sc-231)', () => {
    it('drops a reply without it, applies none of its edits, and ends the chat', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.cli.reply(`Sure! ${GOOD_EDIT}`, { canary: false })
        expect(chat.events).toEqual([
            {
                sessionId: ID,
                type: 'error',
                message: t('errors.ai.resumeChat.noCanary'),
            },
            { sessionId: ID, type: 'ended' },
        ])
    })

    it('keeps the edits made before a fix-up that drops it', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(`Done.\n${GOOD_EDIT}${edit('- Not in the document', '- x')}`)
        chat.cli.reply(GOOD_EDIT, { canary: false })
        expect(chat.documents()).toEqual([EDITED])
        expect(chat.types().slice(-2)).toEqual(['error', 'ended'])
    })
})

describe('edits', () => {
    it("applies an edit, sends the document and hides the block from the chat's text", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(`Tightened it.\n${GOOD_EDIT}`)
        expect(chat.documents()).toEqual([EDITED])
        expect(chat.shown()).toBe('Tightened it.\n')
        expect(chat.types()).toEqual(['text', 'document', 'turnEnd'])
    })

    it('applies each edit to the document the one before it left', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(GOOD_EDIT + edit('- Built a triage tool', '- Built two triage tools'))
        expect(chat.documents().at(-1)).toContain('- Built two triage tools')
    })

    it('says an edit is being written while its block is open', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.cli.canary()
        chat.cli.handlers.onTextDelta('One moment. <edit>\n<find>\n- Built')
        expect(chat.types()).toEqual(['text', 'editing'])
    })

    it('sends a bad edit back with the reason and the document, keeping the good ones', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(`Done.\n${GOOD_EDIT}${BAD_EDIT}`)
        // Still the same reply to the user: no turn end, no error.
        expect(chat.types()).toEqual(['text', 'document', 'editing'])
        const fixUp = chat.cli.sent[1]!
        expect(fixUp).toContain('"- Built external tools" is not in the document')
        // The closest lines stand in for the document on the first try (sc-645).
        expect(fixUp).toContain('<closest>\n- Built a triage tool\n</closest>')
        expect(fixUp).not.toContain('<document>')

        chat.reply(edit('- Led a team of four', '- Led four engineers'))
        expect(chat.documents().at(-1)).toContain('- Led four engineers')
        expect(chat.errors()).toEqual([])
        expect(chat.types().at(-1)).toBe('turnEnd')
    })

    it('gives up after two fix attempts and tells the user why', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(GOOD_EDIT + BAD_EDIT)
        chat.reply(BAD_EDIT)
        chat.reply(BAD_EDIT)
        expect(chat.cli.sent).toHaveLength(3)
        expect(chat.errors()).toEqual([
            expect.stringMatching(/^Some edits could not be applied\. .*not in the document/),
        ])
        // The closest lines are for the model: the user's reason quotes none of the document.
        expect(chat.errors()[0]).not.toContain('<closest>')
        expect(chat.types().at(-1)).toBe('turnEnd')
        expect(chat.documents()).toEqual([EDITED])
    })

    it('sends the whole document with a failed edit that has no closest lines', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(GOOD_EDIT + edit('Zebra quartz xylophone', 'x'))
        expect(chat.cli.sent[1]).toContain(`<document>\n${EDITED}\n</document>`)
    })

    it('sends the whole document on the last fix attempt', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(GOOD_EDIT + BAD_EDIT)
        chat.reply(BAD_EDIT)
        expect(chat.cli.sent[2]).toContain(`<document>\n${EDITED}\n</document>`)
    })

    it('replaces a section named by its heading', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(
            '<edit>\n<section>\n## Experience\n</section>\n<replace>\n## Experience\n\n- One\n</replace>\n</edit>',
        )
        expect(chat.documents()).toEqual([
            DOC.replace('- Built internal tools\n- Led a team of four', '- One'),
        ])
    })

    it('starts the fix attempts over with the next reply', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(BAD_EDIT)
        chat.reply(BAD_EDIT)
        chat.reply(BAD_EDIT)
        await send(ID, { message: 'Try again.', text: DOC })
        chat.reply(BAD_EDIT)
        expect(chat.cli.sent.at(-1)).toContain('could not apply some of your edits')
    })

    it('counts an edit block that never closes as a failed edit', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply('Here. <edit>\n<find>\n- Built internal tools\n</find>')
        expect(chat.cli.sent[1]).toContain('An edit block has no closing </edit> tag.')
        expect(chat.shown()).toBe('Here. ')
    })

    it('does not retry edits after a turn the provider failed', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.cli.canary()
        chat.cli.handlers.onTextDelta(BAD_EDIT)
        chat.cli.fail('overloaded')
        expect(chat.cli.sent).toHaveLength(1)
        expect(chat.types().at(-1)).toBe('turnEnd')
    })
})

describe('style edits', () => {
    it('gives the model the style, named, after the document', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const [sent] = (await begin(WITH_STYLE)).cli.sent
        expect(sent).toContain('Its look comes from `style.typ`, typst:')
        expect(sent).toContain(`<style>\n${STYLE}\n</style>`)
        expect(sent!.indexOf('<style>')).toBeGreaterThan(sent!.indexOf('</document>'))
    })

    it('calls a pandoc-template.typ an advanced style (sc-414)', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const [sent] = (await begin({ style: { name: 'pandoc-template.typ', text: '$body$' } })).cli
            .sent
        expect(sent).toContain(
            '`pandoc-template.typ`, an advanced style: a pandoc template written in typst',
        )
    })

    it.each([
        ['no style', {}],
        ['a style that is not a look file', { style: { name: 'evil.lua', text: 'x' } }],
    ])('tells the model the style is unreadable for %s', async (_name, options) => {
        await makeUser({ aiFeaturesEnabled: true })
        const [sent] = (await begin(options as Partial<ResumeChatStartOptions>)).cli.sent
        expect(sent).toContain(
            "<style>\nNone: it couldn't be read, so it can't be edited.\n</style>",
        )
    })

    it('refuses a style over the size a save allows', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        await expect(
            begin({ style: { name: 'style.typ', text: 'x'.repeat(256 * 1024 + 1) } }),
        ).rejects.toThrow('The style is too long for the AI chat.')
    })

    it('applies a style edit, sends the style and hides the block, leaving the document', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin(WITH_STYLE)
        chat.reply(`Two columns.\n${GOOD_STYLE_EDIT}`)
        expect(chat.styles()).toEqual([STYLED])
        expect(chat.documents()).toEqual([])
        expect(chat.shown()).toBe('Two columns.\n')
        expect(chat.types()).toEqual(['text', 'style', 'turnEnd'])
    })

    it('hides both kinds of block when they arrive a character at a time', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin(WITH_STYLE)
        chat.cli.canary()
        for (const ch of `A${GOOD_EDIT}B${GOOD_STYLE_EDIT}C`) chat.cli.handlers.onTextDelta(ch)
        chat.cli.reply('', { stream: false })
        expect(chat.shown()).toBe('ABC')
        expect(chat.documents()).toEqual([EDITED])
        expect(chat.styles()).toEqual([STYLED])
    })

    it('sends a bad style edit back with the style alone and the style tag', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin(WITH_STYLE)
        chat.reply(GOOD_EDIT + styleEdit('set page(flipped: true)', 'x'))
        const fixUp = chat.cli.sent[1]!
        expect(fixUp).toContain('"set page(flipped: true)" is not in the style')
        expect(fixUp).toContain(`<style>\n${STYLE}\n</style>`)
        expect(fixUp).not.toContain('<document>')
        expect(fixUp).toContain('corrected <style-edit>...</style-edit> blocks')
    })

    it('counts a style edit with no style to edit as a failed edit', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(GOOD_STYLE_EDIT)
        expect(chat.cli.sent[1]).toContain("The style couldn't be read, so it can't be edited.")
        expect(chat.styles()).toEqual([])
    })

    it('counts a style edit block that never closes as a failed edit', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin(WITH_STYLE)
        chat.reply('Here. <style-edit>\n<find>\n  body')
        expect(chat.cli.sent[1]).toContain('A style edit block has no closing </style-edit> tag.')
        expect(chat.shown()).toBe('Here. ')
    })

    it('sends only the message while the style is as the model left it', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin(WITH_STYLE)
        chat.reply(GOOD_STYLE_EDIT)
        await send(ID, {
            message: 'Thanks.',
            text: DOC,
            style: { name: 'style.typ', text: STYLED },
        })
        expect(chat.cli.sent.at(-1)).toBe('Thanks.')
    })

    it("sends the style ahead of the message when the user's edits changed it", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin(WITH_STYLE)
        chat.reply('Ok.')
        const mine = `${STYLE}// mine\n`
        await send(ID, {
            message: 'Look now.',
            text: DOC,
            style: { name: 'style.typ', text: mine },
        })
        expect(chat.cli.sent.at(-1)).toBe(
            `The style has changed since your last reply. It now reads:\n\n<style>\n${mine}\n</style>\n\nLook now.`,
        )
    })
})

describe('the check after edits', () => {
    /** Renders by a rule of the test's, recording each draft it was given. */
    let rendered: Draft[]
    let pagesOf: (draft: Draft) => DraftRender | null

    beforeEach(() => {
        rendered = []
        pagesOf = () => ({ ok: true, pages: 1, bytes: 1000 })
        setDraftRenderer((_path, draft) => {
            rendered.push(draft)
            return Promise.resolve(pagesOf(draft))
        })
    })

    it("tells the model the user's checks up front", async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            resumeValidation: JSON.stringify({ disabled: [], maxPages: 2, maxFileSizeKb: 1024 }),
        })
        const [sent] = (await begin()).cli.sent
        expect(sent).toContain('the PDF must be at most 2 pages')
        expect(sent).toContain(
            'If a table is the only way to do what the user asked, ask them first',
        )
    })

    it('says nothing about tables when that check is off', async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            resumeValidation: JSON.stringify({ disabled: ['hidden'] }),
        })
        const [sent] = (await begin()).cli.sent
        expect(sent).not.toContain('table')
    })

    it('ends a reply whose edits pass, after rendering the draft once', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin(WITH_STYLE)
        chat.reply(GOOD_EDIT + GOOD_STYLE_EDIT)
        expect(chat.types().at(-1)).toBe('checking')
        await chat.checked()
        expect(chat.types().at(-1)).toBe('turnEnd')
        expect(rendered).toEqual([{ text: EDITED, style: { name: 'style.typ', text: STYLED } }])
    })

    it("tells the renderer the result's page count, for edits waiting for review (sc-291)", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) => ({ ok: true, pages: draft.text === DOC ? 1 : 3, bytes: 1000 })
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await chat.checked()
        expect(chat.events.filter((e) => e.type === 'checked')).toEqual([
            { type: 'checked', pages: 3, sessionId: ID },
        ])
    })

    it('tells no page count for a result that fails to render', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) =>
            draft.text === DOC ? { ok: true, pages: 1, bytes: 1 } : { ok: false, message: 'bad' }
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await chat.checked()
        expect(chat.types()).not.toContain('checked')
    })

    it("doesn't check a reply that made no edits", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply('Looks fine to me.')
        expect(chat.types()).toEqual(['text', 'turnEnd'])
        expect(rendered).toEqual([])
    })

    it('sends a page count the edits pushed over the limit back, unseen, to fix', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) => ({ ok: true, pages: draft.text === DOC ? 1 : 2, bytes: 1000 })
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await chat.checked()
        expect(chat.types().at(-1)).toBe('editing')
        expect(chat.cli.sent[1]).toContain(
            'The PDF is now 2 pages (it was 1), over the page limit of 1.',
        )
        expect(chat.shown()).toBe('')

        // The fix brings it back to one page.
        pagesOf = () => ({ ok: true, pages: 1, bytes: 1000 })
        chat.reply(edit('- Led a team of four', '- Led four'))
        await chat.checked()
        expect(chat.types().at(-1)).toBe('turnEnd')
        expect(chat.errors()).toEqual([])
    })

    it('shows the document as the edits left it when sending a problem back', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) => ({ ok: true, pages: draft.text === DOC ? 1 : 2, bytes: 1000 })
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await chat.checked()
        expect(chat.cli.sent[1]).toContain(
            `The document now reads, with your edits applied:\n\n<document>\n${EDITED}\n</document>`,
        )
        expect(chat.cli.sent[1]).toContain("don't resend edits already applied")
    })

    it('sends an entry an edit left in twice back, whatever checks are on', async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            resumeValidation: JSON.stringify({ disabled: ['pages', 'fileSize', 'hidden'] }),
        })
        const chat = await begin()
        // Puts a new copy of the entry above the old one, which the edit itself can't refuse.
        chat.reply(edit('## Experience', '## Experience\n\n- Built a triage tool\n\n## Experience'))
        await chat.checked()
        expect(chat.cli.sent[1]).toContain(
            'The heading "## Experience" is now in the document 2 times',
        )
    })

    it("doesn't flag a heading the document already had twice", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin({ text: `${DOC}\n## Experience\n\n- Ran support\n` })
        chat.reply(GOOD_EDIT)
        await chat.checked()
        expect(chat.cli.sent).toHaveLength(1)
        expect(chat.types().at(-1)).toBe('turnEnd')
    })

    it('leaves a document that was already over the limit alone', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = () => ({ ok: true, pages: 2, bytes: 1000 })
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await chat.checked()
        expect(chat.cli.sent).toHaveLength(1)
        expect(chat.types().at(-1)).toBe('turnEnd')
    })

    it('sends an added table back, and takes a fix-up with no edits as the answer', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(
            edit('- Led a team of four', '- Led a team of four\n\n| a | b |\n|---|---|\n| 1 | 2 |'),
        )
        await chat.checked()
        expect(chat.cli.sent[1]).toContain('The edits added a table')
        chat.reply('You asked for a table, so I kept it.')
        await chat.checked()
        expect(chat.cli.sent).toHaveLength(2)
        expect(chat.types().at(-1)).toBe('turnEnd')
        expect(chat.shown()).toBe('You asked for a table, so I kept it.')
    })

    it("doesn't flag a table when the user turned that check off", async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            resumeValidation: JSON.stringify({ disabled: ['hidden'] }),
        })
        const chat = await begin()
        chat.reply(edit('- Led a team of four', '| a | b |\n|---|---|\n| 1 | 2 |'))
        await chat.checked()
        expect(chat.cli.sent).toHaveLength(1)
    })

    it('sends a render the edits broke back with its error', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) =>
            draft.style?.text === STYLED
                ? { ok: false, message: 'unknown variable: columns (style.typ, line 2)' }
                : { ok: true, pages: 1, bytes: 1000 }
        const chat = await begin(WITH_STYLE)
        chat.reply(GOOD_STYLE_EDIT)
        await chat.checked()
        expect(chat.cli.sent[1]).toContain(
            'The document no longer renders: unknown variable: columns (style.typ, line 2)',
        )
    })

    it('tells the user what is left after two fix attempts', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) => ({ ok: true, pages: draft.text === DOC ? 1 : 2, bytes: 1000 })
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await chat.checked()
        chat.reply(edit('- Led a team of four', '- Led four'))
        await chat.checked()
        chat.reply(edit('- Led four', '- Led 4'))
        await chat.checked()
        expect(chat.cli.sent).toHaveLength(3)
        expect(chat.errors()).toEqual([
            'The edits left problems. The PDF is now 2 pages (it was 1), over the page limit of 1.',
        ])
        expect(chat.types().at(-1)).toBe('turnEnd')
    })

    it('goes on without a check when the draft cannot be rendered at all', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = () => null
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await chat.checked()
        expect(chat.cli.sent).toHaveLength(1)
        expect(chat.types().at(-1)).toBe('turnEnd')
    })

    describe("the document's own page limit (sc-294)", () => {
        const LIMITED = DOC.replace('name: Ann Lee', 'name: Ann Lee\nmax-pages: 2')

        it('tells the model the limit from max-pages, over the user default', async () => {
            await makeUser({ aiFeaturesEnabled: true })
            const [sent] = (await begin({ text: LIMITED })).cli.sent
            expect(sent).toContain('the PDF must be at most 2 pages')
        })

        it('holds the edits to max-pages rather than the user default', async () => {
            await makeUser({ aiFeaturesEnabled: true })
            pagesOf = (draft) => ({ ok: true, pages: draft.text === LIMITED ? 1 : 3, bytes: 1 })
            const chat = await begin({ text: LIMITED })
            chat.reply(GOOD_EDIT)
            await chat.checked()
            expect(chat.cli.sent[1]).toContain(
                'The PDF is now 3 pages (it was 1), over the page limit of 2.',
            )
        })

        it('lets a reply reach max-pages when the user default is lower', async () => {
            await makeUser({ aiFeaturesEnabled: true })
            pagesOf = (draft) => ({ ok: true, pages: draft.text === LIMITED ? 1 : 2, bytes: 1 })
            const chat = await begin({ text: LIMITED })
            chat.reply(GOOD_EDIT)
            await chat.checked()
            expect(chat.cli.sent).toHaveLength(1)
        })

        it('falls back to the user default with an invalid max-pages', async () => {
            await makeUser({ aiFeaturesEnabled: true })
            const text = DOC.replace('name: Ann Lee', 'name: Ann Lee\nmax-pages: 0')
            pagesOf = (draft) => ({ ok: true, pages: draft.text === text ? 1 : 2, bytes: 1 })
            const chat = await begin({ text })
            expect(chat.cli.sent[0]).toContain('the PDF must be at most 1 page.')
            chat.reply(GOOD_EDIT)
            await chat.checked()
            expect(chat.cli.sent[1]).toContain('over the page limit of 1.')
        })
    })

    describe('shortening on request (sc-294)', () => {
        it('asks for the cut to the limit, guided away from the layout', async () => {
            await makeUser({ aiFeaturesEnabled: true })
            const [sent] = (await begin({ message: 'Shorten to 1 page', shorten: true })).cli.sent
            expect(sent).toContain('The user wants the document shortened to at most 1 page.')
            expect(sent).toContain('weaker or less relevant bullets first')
            expect(sent).toContain('Do not shrink the margins, font size')
        })

        it("names the document's own limit in a later message", async () => {
            await makeUser({ aiFeaturesEnabled: true })
            const chat = await begin()
            chat.reply('Hello.')
            await chat.checked()
            const text = DOC.replace('name: Ann Lee', 'name: Ann Lee\nmax-pages: 3')
            await send(ID, { message: 'Shorten to 3 pages', text, shorten: true })
            expect(chat.cli.sent[1]).toContain('shortened to at most 3 pages.')
        })

        it('holds a document that was already too long to the limit', async () => {
            await makeUser({ aiFeaturesEnabled: true })
            pagesOf = () => ({ ok: true, pages: 2, bytes: 1000 })
            const chat = await begin({ message: 'Shorten to 1 page', shorten: true })
            chat.reply(GOOD_EDIT)
            await chat.checked()
            expect(chat.cli.sent[1]).toContain(
                'The PDF is 2 pages, over the page limit of 1 the user asked to shorten it to.',
            )
        })

        it('leaves an already long document alone on an ordinary message after it', async () => {
            await makeUser({ aiFeaturesEnabled: true })
            pagesOf = () => ({ ok: true, pages: 2, bytes: 1000 })
            const chat = await begin({ message: 'Shorten to 1 page', shorten: true })
            chat.reply('It is as short as it can be.')
            await send(ID, { message: 'Tighten the first bullet.', text: DOC })
            chat.reply(GOOD_EDIT)
            await chat.checked()
            expect(chat.cli.sent).toHaveLength(2)
            expect(chat.types().at(-1)).toBe('turnEnd')
        })
    })

    it('guides a page fix-up away from shrinking the layout', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) => ({ ok: true, pages: draft.text === DOC ? 1 : 2, bytes: 1000 })
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await chat.checked()
        expect(chat.cli.sent[1]).toContain(
            'cut or tighten the weaker or less relevant bullets first',
        )
        expect(chat.cli.sent[1]).toContain('or change `max-pages`, unless the user asked for that.')
    })

    it('sends nothing after a stop during the check', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) => ({ ok: true, pages: draft.text === DOC ? 1 : 2, bytes: 1000 })
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await StopResumeChat(ID)
        await chat.checked()
        expect(chat.cli.sent).toHaveLength(1)
        expect(chat.types().at(-1)).toBe('ended')
    })

    it('ends the reply when sending a problem back fails', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        pagesOf = (draft) => ({ ok: true, pages: draft.text === DOC ? 1 : 2, bytes: 1000 })
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        vi.spyOn(chat.cli, 'send').mockImplementationOnce(() => {
            throw new Error('the pipe closed')
        })
        await chat.checked()
        expect(chat.cli.sent).toHaveLength(1)
        expect(chat.types().at(-1)).toBe('turnEnd')
    })
})

describe('later messages', () => {
    async function waiting() {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(`Done.\n${GOOD_EDIT}`)
        return chat
    }

    it('sends only the message while the document is as the model left it', async () => {
        const chat = await waiting()
        await send(ID, { message: 'Now the second.', text: EDITED })
        expect(chat.cli.sent.at(-1)).toBe('Now the second.')
    })

    it("sends the document ahead of the message when the user's edits changed it", async () => {
        const chat = await waiting()
        const mine = `${EDITED}- Mentored two interns\n`
        await send(ID, { message: 'Check my new bullet.', text: mine })
        expect(chat.cli.sent.at(-1)).toBe(
            `The user has edited the document since your last reply. It now reads:\n\n<document>\n${mine}\n</document>\n\nCheck my new bullet.`,
        )
    })

    it('edits the document it was last sent, not its own older copy', async () => {
        const chat = await waiting()
        const mine = `${EDITED}- Mentored two interns\n`
        await send(ID, { message: 'Reword my bullet.', text: mine })
        chat.reply(edit('- Mentored two interns', '- Mentored two interns to full-time offers'))
        expect(chat.documents().at(-1)).toBe(
            mine.replace('two interns', 'two interns to full-time offers'),
        )
    })

    it('says the edits were undone, with the document as it is again', async () => {
        const chat = await waiting()
        await send(ID, { message: 'Different wording please.', text: DOC, undid: true })
        const sent = chat.cli.sent.at(-1)!
        expect(sent).toMatch(/^The user undid the edits from your last reply/)
        expect(sent).toContain(`The document now reads:\n\n<document>\n${DOC}\n</document>`)
        expect(sent.endsWith('Different wording please.')).toBe(true)
    })

    it('says a review rejected every edit, with the document as the user kept it (sc-291)', async () => {
        const chat = await waiting()
        await send(ID, { message: 'Try again.', text: DOC, rejected: 'all' })
        const sent = chat.cli.sent.at(-1)!
        expect(sent).toMatch(/^The user reviewed the edits you proposed and rejected all of them/)
        expect(sent).toContain(`The document now reads:\n\n<document>\n${DOC}\n</document>`)
        expect(sent).not.toContain('The user has edited the document')
    })

    it('says a review rejected some edits, with the document as it now reads (sc-291)', async () => {
        const chat = await waiting()
        const kept = `${DOC}- Mentored two interns\n`
        await send(ID, { message: 'Go on.', text: kept, rejected: 'some' })
        const sent = chat.cli.sent.at(-1)!
        expect(sent).toMatch(/^The user reviewed the edits you proposed and rejected some of them/)
        expect(sent).toContain(`The document now reads:\n\n<document>\n${kept}\n</document>`)
    })

    it('takes a message refining edits under review as the document it left (sc-291)', async () => {
        // The renderer sends the proposal back as the document while it waits for review.
        const chat = await waiting()
        await send(ID, { message: 'Now the second bullet.', text: EDITED })
        expect(chat.cli.sent.at(-1)).toBe('Now the second bullet.')
        chat.reply(edit('- Led a team of four', '- Led a team of six'))
        expect(chat.documents().at(-1)).toBe(EDITED.replace('four', 'six'))
    })

    it('says only the undo when the same edits were also rejected', async () => {
        const chat = await waiting()
        await send(ID, { message: 'Again.', text: DOC, undid: true, rejected: 'all' })
        expect(chat.cli.sent.at(-1)).toMatch(/^The user undid the edits/)
        expect(chat.cli.sent.at(-1)).not.toContain('rejected')
    })

    it('ignores a rejection it does not know', async () => {
        const chat = await waiting()
        await send(ID, { message: 'Hm.', text: EDITED, rejected: 'most' })
        expect(chat.cli.sent.at(-1)).toBe('Hm.')
    })

    it('refuses a second message while the model has the turn', async () => {
        const chat = await waiting()
        await send(ID, { message: 'One.', text: EDITED })
        await expect(send(ID, { message: 'Two.', text: EDITED })).rejects.toThrow(
            'Wait for the reply before sending another message.',
        )
        expect(chat.cli.sent).toHaveLength(2)
    })

    it.each([
        ['an empty message', { message: '', text: DOC }, 'The message is empty.'],
        ['no document', { message: 'Hi' }, 'The document is too long for the AI chat.'],
        ['nothing at all', null, 'The document is too long for the AI chat.'],
    ])('refuses %s', async (_name, turn, message) => {
        await waiting()
        await expect(send(ID, turn)).rejects.toThrow(message)
    })

    it('refuses a message to a chat that was never started', async () => {
        await expect(send(OTHER_ID, { message: 'Hi', text: DOC })).rejects.toThrow(
            'This chat has ended.',
        )
    })
})

describe('stopping', () => {
    it('ends the session and says so', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        await StopResumeChat(ID)
        expect(chat.cli.stopped).toBe(true)
        expect(chat.events).toEqual([{ sessionId: ID, type: 'ended' }])
    })

    it('frees the id for a later chat', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        await begin()
        await StopResumeChat(ID)
        await expect(begin()).resolves.toBeDefined()
    })

    it('is harmless on a chat that does not exist', async () => {
        await expect(StopResumeChat(OTHER_ID)).resolves.toBeUndefined()
    })

    it('honors a stop that lands while the session is still starting', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        let open!: () => void
        ai.startGate = new Promise<void>((resolve) => (open = resolve))
        const events: ResumeChatEvent[] = []
        const starting = StartResumeChat(ID, OPTIONS, (event) => events.push(shown(event)))
        await expect.poll(() => ai.starts).toBe(1)
        await StopResumeChat(ID)
        open()
        await starting
        expect(ai.last.stopped).toBe(true)
        expect(ai.last.sent).toEqual([])
        expect(events.map((e) => e.type)).toEqual(['ended'])
    })

    it('stops every chat on quit', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const one = await begin()
        const two = await begin({}, OTHER_ID)
        shutdownAi()
        expect(one.cli.stopped).toBe(true)
        expect(two.cli.stopped).toBe(true)
    })
})

describe('the dev trace', () => {
    afterEach(() => setAiTraceSink(null))

    it("names the user's message in their turns and nothing in a fix-up", async () => {
        const events: AiTraceEvent[] = []
        setAiTraceSink((event) => events.push(shown(event)))
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(`Done.\n${BAD_EDIT}`)
        chat.reply(GOOD_EDIT)
        await send(ID, { message: 'Now the second.', text: EDITED })

        const turns = tracedTurns(events)
        expect(turns.map((t) => t.text)).toEqual(chat.cli.sent)
        expect(turns.map((t) => t.user)).toEqual([OPTIONS.message, undefined, 'Now the second.'])
    })

    it('marks both kinds of edit block as hidden, through both filters', async () => {
        const events: AiTraceEvent[] = []
        setAiTraceSink((event) => events.push(shown(event)))
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(`Done.\n${GOOD_EDIT} and <style-edit>x</style-edit> bye`)
        expect(tracedReplies(events)[0]).toEqual([
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'Done.\n' },
            { kind: 'hidden', text: GOOD_EDIT },
            { kind: 'shown', text: ' and ' },
            { kind: 'hidden', text: '<style-edit>x</style-edit>' },
            { kind: 'shown', text: ' bye' },
        ])
    })
})

describe('the saved conversation (sc-298)', () => {
    const DOC_ID = '11111111-1111-4111-8111-111111111111'
    const saved = async () => (await chatTranscriptsSettled(), readChatTranscript('resume', DOC_ID))

    it("keeps the user's message and the reply under the document's id", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(`Which bullet?\n${GOOD_EDIT}`)
        expect(await saved()).toEqual([
            { role: 'user', text: 'Tighten the first bullet.' },
            { role: 'assistant', text: 'Which bullet?\n' },
        ])
    })

    it('keeps the message before the reply comes', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        await begin()
        expect(await saved()).toEqual([{ role: 'user', text: 'Tighten the first bullet.' }])
    })

    it('keeps a carried-on chat whole, and an undo note before the message that told the AI', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin({
            history: [
                { role: 'user', text: 'Hi.' },
                { role: 'assistant', text: 'Hello.' },
            ],
        })
        chat.reply(GOOD_EDIT)
        await send(ID, { message: 'Put it back.', text: DOC, undid: true })
        chat.reply('Done.')
        expect(await saved()).toEqual([
            { role: 'user', text: 'Hi.' },
            { role: 'assistant', text: 'Hello.' },
            { role: 'user', text: 'Tighten the first bullet.' },
            { role: 'note', text: undoNote() },
            { role: 'user', text: 'Put it back.' },
            { role: 'assistant', text: 'Done.' },
        ])
    })

    it('keeps a rejection note before the message that told the AI (sc-291)', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.reply(GOOD_EDIT)
        await send(ID, { message: 'Try again.', text: DOC, rejected: 'all' })
        expect((await saved()).slice(-2)).toEqual([
            { role: 'note', text: rejectNote('all') },
            { role: 'user', text: 'Try again.' },
        ])
    })

    it('keeps the part of a reply shown before Stop', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        chat.cli.handlers.onTextDelta(`${CANARY}\nHalf a`)
        await StopResumeChat(ID)
        expect((await saved()).at(-1)).toEqual({ role: 'assistant', text: 'Half a' })
    })

    it('keeps nothing for a document without a usable id', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin({ text: DOC.replace(DOC_ID, 'mine') })
        chat.reply('Ok.')
        expect(await saved()).toEqual([])
        expect(await readChatTranscript('resume', 'mine')).toEqual([])
    })

    it('stays deleted after "New chat", whatever the running session does next', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const chat = await begin()
        await deleteChatTranscript('resume', DOC_ID)
        chat.reply('Late.')
        await StopResumeChat(ID)
        expect(await saved()).toEqual([])
    })

    it("purges chats idle 30 days but not a running one's", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        await begin()
        await writeChatTranscript('question', OTHER_ID, [{ role: 'user', text: 'Old.' }])
        expect(await purgeChatTranscripts(30, Date.now() + 31 * 24 * 60 * 60 * 1000)).toBe(1)
        expect(await readChatTranscript('question', OTHER_ID)).toEqual([])
        expect(await saved()).toHaveLength(1)
    })
})

describe('the edits a chat left waiting for review', () => {
    const DOC_ID = '11111111-1111-4111-8111-111111111111'
    const REVIEW: SavedChatReview = {
        files: { document: { base: 'old\n', text: 'new\n', stale: [{ start: 0, end: 1 }] } },
        accepted: false,
        rejected: true,
        untold: true,
        pages: 2,
    }

    it('are kept until the review is over', async () => {
        await writeChatReview('resume', DOC_ID, REVIEW)
        expect(await readChatReview('resume', DOC_ID)).toEqual(REVIEW)
        await writeChatReview('resume', DOC_ID, null)
        expect(await readChatReview('resume', DOC_ID)).toBeNull()
    })

    it('go with "New chat" and with the purge', async () => {
        await writeChatReview('resume', DOC_ID, REVIEW)
        await deleteChatTranscript('resume', DOC_ID)
        expect(await readChatReview('resume', DOC_ID)).toBeNull()
        await writeChatReview('resume', DOC_ID, REVIEW)
        await purgeChatTranscripts(30, Date.now() + 31 * 24 * 60 * 60 * 1000)
        expect(await readChatReview('resume', DOC_ID)).toBeNull()
    })

    it('keep nothing for a key that is not a uuid', async () => {
        await writeChatReview('resume', 'mine', REVIEW)
        expect(await readChatReview('resume', 'mine')).toBeNull()
    })

    it('read as none from a file that is not a review', async () => {
        await writeChatReview('resume', DOC_ID, { ...REVIEW, pages: 'two' } as never)
        expect(await readChatReview('resume', DOC_ID)).toBeNull()
    })
})
