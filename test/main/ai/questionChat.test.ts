// The question chat's session in main (sc-429), on the fake AI provider the
// test drives. Guards what the renderer relies on: the answer events, the count
// "tool" answered in hidden turns, the limit check that sends a long answer back,
// what the model is told when the question, limit or answer changed, and the
// context it starts with. The prompts are the real ones from the repo's prompts/ folder.
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { initPrompts } from '../../../src/main/ai/prompts'
import {
    SendQuestionChatMessage,
    StartQuestionChat,
    findQuestionChat,
    StopQuestionChat,
    blockText,
    countLine,
} from '../../../src/main/ai/questionChat'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import { chatTranscriptsSettled, readChatTranscript } from '../../../src/main/ai/chatTranscripts'
import { undoNote } from '../../../src/shared/resumeChat'
import { setAiTraceSink } from '../../../src/main/ai/aiTrace'
import type { AiTraceEvent } from '../../../src/shared/aiTrace'
import type {
    QuestionChatEvent,
    QuestionChatStartOptions,
    QuestionChatTurn,
} from '../../../src/shared/questionChat'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationQuestion,
    makeApplicationTracker,
    makeCompany,
    makeJobListing,
    makeJournalEntry,
    makeUser,
    makeWorkExperience,
} from '../helpers/factories'
import { shown, tracedReplies, tracedTurns, useFakeProvider } from './fakeProvider'
import { CANARY } from '../../../src/main/ai/canary'

setupTestDb()
const ai = useFakeProvider()

const ID = '3f0c7a52-9d1e-4b1a-8c55-0a1b2c3d4e5f'

const answer = (text: string) => `<answer>\n${text}\n</answer>`
const count = (text: string) => `<count>\n${text}\n</count>`

const send = async (turn: Partial<QuestionChatTurn>) =>
    SendQuestionChatMessage(ID, {
        message: 'Shorter, please.',
        text: '',
        question: 'Why us?',
        characterLimit: null,
        ...turn,
    })

beforeEach(() => {
    initPrompts(fileURLToPath(new URL('../../../prompts', import.meta.url)))
})

afterEach(() => shutdownAi())

/** A user with AI on and a question on an application; starts the chat on it. */
async function begin(options: Partial<QuestionChatStartOptions> = {}) {
    await makeUser({ aiFeaturesEnabled: true, firstName: 'Ann' })
    const row = await makeApplicationQuestion({ question: 'Why us?' })
    const events: QuestionChatEvent[] = []
    await StartQuestionChat(
        ID,
        {
            questionId: row.id,
            history: [],
            message: 'Draft an answer.',
            text: '',
            question: 'Why us?',
            characterLimit: null,
            ...options,
        },
        (event) => events.push(shown(event)),
    )
    const cli = ai.last
    return {
        cli,
        events,
        questionId: row.id,
        types: () => events.map((e) => e.type),
        answers: () => events.flatMap((e) => (e.type === 'document' ? [e.text] : [])),
        shown: () => events.flatMap((e) => (e.type === 'text' ? [e.text] : [])).join(''),
        errors: () => events.flatMap((e) => (e.type === 'error' ? [e.message] : [])),
    }
}

describe('starting', () => {
    it('is refused for a question that is gone', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const row = await makeApplicationQuestion({ objectDeleted: isoDaysFromNow(-1) })
        await expect(
            StartQuestionChat(
                ID,
                {
                    questionId: row.id,
                    history: [],
                    message: 'Hi',
                    text: '',
                    question: 'Why us?',
                    characterLimit: null,
                },
                () => {},
            ),
        ).rejects.toThrow('This question was deleted.')
        expect(ai.starts).toBe(0)
    })

    it('is refused with AI features off', async () => {
        await makeUser({ aiFeaturesEnabled: false })
        const row = await makeApplicationQuestion()
        await expect(
            StartQuestionChat(
                ID,
                {
                    questionId: row.id,
                    history: [],
                    message: 'Hi',
                    text: '',
                    question: 'Why us?',
                    characterLimit: null,
                },
                () => {},
            ),
        ).rejects.toThrow('AI features are turned off.')
    })

    it.each([
        ['an empty message', { message: '  ' }, 'The message is empty.'],
        ['a limit of 0', { characterLimit: 0 }, 'Invalid character limit.'],
        ['an answer that is not text', { text: 42 as unknown as string }, 'too long'],
    ])('refuses %s', async (_label, options, message) => {
        await expect(begin(options)).rejects.toThrow(message)
    })

    it('runs the question-chat prompt on the resume chat model', async () => {
        const { cli } = await begin()
        expect(cli.options.feature).toBe('question-chat')
        expect(cli.options.systemPrompt).toContain('<answer>')
        expect(cli.options.systemPrompt).toContain('<count>')
    })
})

describe('one chat per question (sc-290)', () => {
    it('is found by the question id while its session runs', async () => {
        const { questionId } = await begin()
        expect(findQuestionChat(questionId)?.id).toBe(ID)
        shutdownAi()
        expect(findQuestionChat(questionId)).toBeUndefined()
    })

    it('never gets tools', async () => {
        ai.capabilities.folderTools = true
        const { cli } = await begin()
        expect(cli.options.tools).toBeUndefined()
    })
})

describe('context', () => {
    it('carries the question, the limit, the answer so far and the message', async () => {
        const { cli } = await begin({
            question: 'Why do you want this job?',
            characterLimit: 300,
            text: 'Because I like billing.',
        })
        const [sent] = cli.sent
        expect(sent).toContain('<question>\nWhy do you want this job?\n</question>')
        expect(sent).toContain('at most 300 characters')
        expect(sent).toContain('<answer_now>\nBecause I like billing.\n</answer_now>')
        expect(sent).toContain('The user is Ann.')
        expect(sent!.trimEnd().endsWith('Draft an answer.')).toBe(true)
    })

    it('says when there is no limit and no answer yet', async () => {
        const [sent] = (await begin()).cli.sent
        expect(sent).toContain('The application sets no character limit.')
        expect(sent).toContain('Empty: nothing written yet.')
    })

    it("carries the application's listing, its company and the agency that listed it", async () => {
        await makeUser({ aiFeaturesEnabled: true })
        const company = await makeCompany({ name: 'Globex', url: 'https://globex.example' })
        const agency = await makeCompany({ name: 'Hire Co' })
        const listing = await makeJobListing({
            jobTitle: 'Staff Engineer',
            companyId: company.id,
            hirerId: agency.id,
            description: 'You will own the billing platform.',
        })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const row = await makeApplicationQuestion({ applicationTrackerId: tracker.id })
        await StartQuestionChat(
            ID,
            {
                questionId: row.id,
                history: [],
                message: 'Draft it.',
                text: '',
                question: 'Why us?',
                characterLimit: null,
            },
            () => {},
        )
        const [sent] = ai.last.sent
        expect(sent).toContain('Job title: Staff Engineer')
        expect(sent).toContain('You will own the billing platform.')
        // The url is past the tracker's ref, so the profile was read whole.
        expect(sent).toMatch(/<company>\n\{"name":"Globex","url":"https:\/\/globex\.example"/)
        expect(sent).toContain('Listed by the agency: {"name":"Hire Co"')
    })

    it('carries the journal', async () => {
        const company = await makeCompany({ name: 'Initech' })
        const job = await makeWorkExperience({ title: 'Platform Engineer', companyId: company.id })
        await makeJournalEntry({ workExperienceId: job.id, title: 'Cut build times in half' })
        const [sent] = (await begin()).cli.sent
        expect(sent).toContain('Platform Engineer')
        expect(sent).toContain('Cut build times in half')
    })

    it('carries a stopped chat on with the conversation so far', async () => {
        const { cli } = await begin({
            history: [
                { role: 'user', text: 'Draft it.' },
                { role: 'assistant', text: 'Here is a draft.' },
            ],
        })
        expect(cli.sent[0]).toContain('User: Draft it.\n\nAssistant: Here is a draft.')
    })
})

describe('errors', () => {
    it('say when signing in would fix them, for the panel to offer it (sc-391)', async () => {
        const chat = await begin()
        chat.cli.fail('Please run /login')
        chat.cli.exit('Please run /login')
        const errors = chat.events.filter((e) => e.type === 'error')
        expect(errors).toHaveLength(2)
        expect(errors.every((e) => e.type === 'error' && e.signIn)).toBe(true)
    })
})

describe('the answer', () => {
    it('replaces the answer with the block, hidden from the chat', async () => {
        const chat = await begin()
        chat.cli.reply(`Here you go.\n${answer('I like the team.')}`)
        expect(chat.answers()).toEqual(['I like the team.'])
        expect(chat.shown()).not.toContain('<answer>')
        expect(chat.shown()).not.toContain('I like the team.')
        expect(chat.types()).toContain('turnEnd')
    })

    it('keeps the line breaks inside the answer, only the tags own the outer ones', async () => {
        const chat = await begin()
        chat.cli.reply(answer('First.\n\nSecond.'))
        expect(chat.answers()).toEqual(['First.\n\nSecond.'])
    })

    it('sends no answer event for a reply without a block, or with the same answer', async () => {
        const chat = await begin({ text: 'Same.' })
        chat.cli.reply('Which part should change?')
        await send({ text: 'Same.' })
        chat.cli.reply(answer('Same.'))
        expect(chat.answers()).toEqual([])
    })

    it('sends an unclosed block back to fix, then shows an error after two tries', async () => {
        const chat = await begin()
        chat.cli.reply('<answer>\nHalf an answer')
        expect(chat.cli.sent.at(-1)).toContain('no closing </answer> tag')
        chat.cli.reply('<answer>\nStill half')
        chat.cli.reply('<answer>\nAnd again')
        expect(chat.cli.sent).toHaveLength(3)
        expect(chat.errors().at(-1)).toMatch(/^The answer could not be set\./)
        expect(chat.types().at(-1)).toBe('turnEnd')
    })
})

describe('counting', () => {
    it('answers a count block in a hidden turn, then carries on with the reply', async () => {
        const chat = await begin({ characterLimit: 10 })
        chat.cli.reply(count('Hello world'))
        expect(chat.cli.sent.at(-1)).toContain('Count 1: 11 characters, 1 over the limit of 10.')
        expect(chat.types()).toContain('checking')
        expect(chat.types()).not.toContain('turnEnd')
        chat.cli.reply(answer('Hello!'))
        expect(chat.answers()).toEqual(['Hello!'])
        expect(chat.types().at(-1)).toBe('turnEnd')
        expect(chat.shown()).not.toContain('Hello world')
    })

    it('counts every block in a message', async () => {
        const chat = await begin()
        chat.cli.reply(`${count('ab')}${count('abcd')}`)
        expect(chat.cli.sent.at(-1)).toContain('Count 1: 2 characters, there is no limit.')
        expect(chat.cli.sent.at(-1)).toContain('Count 2: 4 characters, there is no limit.')
    })

    it('stops counting after four rounds, asks once for the answer, then ends the reply', async () => {
        const chat = await begin()
        // Four counts answered, then the fifth gets the one "send it now" turn.
        for (let i = 0; i < 5; i++) chat.cli.reply(count('draft'))
        expect(chat.cli.sent.filter((s) => s.startsWith('Count 1:'))).toHaveLength(4)
        expect(chat.cli.sent.at(-1)).toContain('Send your answer now')
        chat.cli.reply(count('draft'))
        expect(chat.cli.sent).toHaveLength(6)
        expect(chat.types().at(-1)).toBe('turnEnd')
    })
})

describe('the limit', () => {
    it('sends an answer over the limit back to shorten, unseen', async () => {
        const chat = await begin({ characterLimit: 5 })
        chat.cli.reply(answer('Too long'))
        expect(chat.cli.sent.at(-1)).toContain('8 characters, 3 over the limit of 5')
        expect(chat.types()).not.toContain('turnEnd')
        chat.cli.reply(answer('Short'))
        expect(chat.answers()).toEqual(['Too long', 'Short'])
        expect(chat.errors()).toEqual([])
        expect(chat.types().at(-1)).toBe('turnEnd')
    })

    it('gives up after two tries and says how far over the answer is', async () => {
        const chat = await begin({ characterLimit: 5 })
        chat.cli.reply(answer('Too long'))
        chat.cli.reply(answer('Still long'))
        chat.cli.reply(answer('Longer still'))
        expect(chat.errors()).toEqual(['The answer is 12 characters, 7 over the limit of 5.'])
        expect(chat.answers().at(-1)).toBe('Longer still')
    })

    it("doesn't check an answer the reply didn't write", async () => {
        const chat = await begin({ characterLimit: 5, text: 'Already too long' })
        chat.cli.reply('Want me to shorten it?')
        expect(chat.cli.sent).toHaveLength(1)
        expect(chat.types().at(-1)).toBe('turnEnd')
    })
})

describe('later messages', () => {
    it('tells the model what changed in the question, limit and answer', async () => {
        const chat = await begin({ text: 'Old.' })
        chat.cli.reply('Done.')
        await send({
            text: 'Typed by hand.',
            question: 'Why this team?',
            characterLimit: 200,
        })
        const sent = chat.cli.sent.at(-1)!
        expect(sent).toContain('<question>\nWhy this team?\n</question>')
        expect(sent).toContain('at most 200 characters')
        expect(sent).toContain('edited the answer since your last reply')
        expect(sent).toContain('Typed by hand.')
        expect(sent.endsWith('Shorter, please.')).toBe(true)
    })

    it('sends just the message when nothing changed', async () => {
        const chat = await begin({ text: 'Old.' })
        chat.cli.reply('Done.')
        await send({ text: 'Old.' })
        expect(chat.cli.sent.at(-1)).toBe('Shorter, please.')
    })

    it('says the answer was undone', async () => {
        const chat = await begin()
        chat.cli.reply(answer('New.'))
        await send({ text: '', undid: true })
        expect(chat.cli.sent.at(-1)).toContain('The user undid the answer your last reply wrote')
        expect(chat.cli.sent.at(-1)).toContain('The answer now reads:')
    })

    it('refuses a message while the model is replying', async () => {
        await begin()
        await expect(send({})).rejects.toThrow('Wait for the reply')
    })

    it('ends with Stop, and a later message is refused', async () => {
        const chat = await begin()
        await StopQuestionChat(ID)
        expect(chat.types().at(-1)).toBe('ended')
        await expect(send({})).rejects.toThrow('This chat has ended.')
    })
})

describe('the dev trace', () => {
    afterEach(() => setAiTraceSink(null))

    it("names the user's message in their turns and nothing in a count's answer", async () => {
        const events: AiTraceEvent[] = []
        setAiTraceSink((event) => events.push(shown(event)))
        const chat = await begin()
        chat.cli.reply(count('Hello world'))
        chat.cli.reply(answer('Hello!'))
        await send({ text: 'Hello!' })

        const turns = tracedTurns(events)
        expect(turns.map((t) => t.text)).toEqual(chat.cli.sent)
        expect(turns.map((t) => t.user)).toEqual([
            'Draft an answer.',
            undefined,
            'Shorter, please.',
        ])
    })

    it('marks the answer and count blocks as hidden, through both filters', async () => {
        const events: AiTraceEvent[] = []
        setAiTraceSink((event) => events.push(shown(event)))
        const chat = await begin()
        chat.cli.reply(`Counting. ${count('Hi')} Here: ${answer('Hi')} Done.`)
        expect(tracedReplies(events)[0]).toEqual([
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'Counting. ' },
            { kind: 'hidden', text: count('Hi') },
            { kind: 'shown', text: ' Here: ' },
            { kind: 'hidden', text: answer('Hi') },
            { kind: 'shown', text: ' Done.' },
        ])
    })
})

describe('helpers', () => {
    it('blockText drops only the line breaks the tags own', () => {
        expect(blockText('\nA\n\nB\n')).toBe('A\n\nB')
        expect(blockText('\r\nA\r\n')).toBe('A')
        expect(blockText('A')).toBe('A')
    })

    it('countLine says how far under the limit a draft is', () => {
        expect(countLine('abc', 10, 0)).toBe('Count 1: 3 characters, 7 under the limit of 10.')
    })
})

describe('the saved conversation (sc-298)', () => {
    it("keeps what the user saw under the question's id, answer blocks hidden", async () => {
        const chat = await begin()
        chat.cli.reply(`Here it is.\n${answer('We fit.')}`)
        await send({ message: 'Undo that.', undid: true })
        await chatTranscriptsSettled()
        expect(await readChatTranscript('question', chat.questionId)).toEqual([
            { role: 'user', text: 'Draft an answer.' },
            { role: 'assistant', text: 'Here it is.\n' },
            { role: 'note', text: undoNote() },
            { role: 'user', text: 'Undo that.' },
        ])
    })
})
