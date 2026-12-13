// One-shot AI jobs (aiTurns.ts), on the fake provider. Guards what the job features
// lean on instead of mapping errors themselves: a turn as its whole text, every way a
// job can end worded for the user, a caller's stop told apart from a failure, the
// token total, and the fix-up loop for a reply that can't be read.
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prepareAiTask } from '../../../src/main/ai/aiTask'
import {
    AiTurns,
    askParsed,
    readTaggedJson,
    TurnsClosedError,
    UnreadableReplyError,
    type AiTurnsOptions,
} from '../../../src/main/ai/aiTurns'
import { initPrompts } from '../../../src/main/ai/prompts'
import { stopAllAiSessions } from '../../../src/main/ai/providers'
import { AppError } from '../../../src/main/handlers/shared'
import { t } from '../../../src/i18n'
import { setupTestDb } from '../helpers/db'
import { makeUser } from '../helpers/factories'
import { useFakeProvider } from './fakeProvider'

setupTestDb()
const ai = useFakeProvider()

beforeEach(async () => {
    initPrompts(fileURLToPath(new URL('../../../prompts', import.meta.url)))
    await makeUser({ aiFeaturesEnabled: true })
})

afterEach(() => {
    vi.restoreAllMocks()
})

const open = async (options?: AiTurnsOptions) =>
    AiTurns.open(await prepareAiTask('resume-import'), options)

/** A job with one turn asked and not yet answered. */
async function asked(options?: AiTurnsOptions) {
    const turns = await open(options)
    const reply = turns.ask('question')
    // Checked by each test; this keeps a rejection from being unhandled before it is.
    reply.catch(() => {})
    return { turns, reply, cli: ai.last }
}

describe('a turn', () => {
    it("resolves with the reply's whole text, however many messages it came in", async () => {
        const { reply, cli } = await asked()
        expect(cli.sent).toEqual(['question'])
        cli.canary()
        cli.handlers.onAssistantText('Searching. ')
        cli.handlers.onAssistantText('Found it.')
        cli.endTurn()
        await expect(reply).resolves.toBe('Searching. Found it.')
    })

    it('starts each turn with no text left from the one before', async () => {
        const turns = await open()
        ai.script.push(
            () => 'first',
            () => 'second',
        )
        expect(await turns.ask('one')).toBe('first')
        expect(await turns.ask('two')).toBe('second')
    })

    it('refuses a second ask while one is running', async () => {
        const { turns } = await asked()
        await expect(turns.ask('another')).rejects.toThrow('a turn is already running')
    })

    it("rejects a failed turn in the provider's words, and the job carries on", async () => {
        const { turns, reply, cli } = await asked()
        cli.fail('overloaded')
        await expect(reply).rejects.toMatchObject({
            name: 'AppError',
            message: '[fake] overloaded (try again)',
        })

        ai.script.push(() => 'better')
        await expect(turns.ask('again')).resolves.toBe('better')
    })

    it('rejects a reply without the canary, and the job is over', async () => {
        const { turns, reply, cli } = await asked()
        cli.reply('Sure thing!', { canary: false })
        await expect(reply).rejects.toMatchObject({
            name: 'AppError',
            message: t('errors.ai.aiTurns.noCanary'),
        })
        expect(cli.stopped).toBe(true)
        await expect(turns.ask('again')).rejects.toBeInstanceOf(TurnsClosedError)
    })
})

describe('a job the caller stops', () => {
    it('rejects the running turn as closed when its signal aborts', async () => {
        const controller = new AbortController()
        const { turns, reply, cli } = await asked({ signal: controller.signal })
        controller.abort()
        await expect(reply).rejects.toBeInstanceOf(TurnsClosedError)
        expect(cli.stopped).toBe(true)
        await expect(turns.ask('again')).rejects.toBeInstanceOf(TurnsClosedError)
    })

    it('rejects the running turn as closed on close', async () => {
        const { turns, reply, cli } = await asked()
        turns.close()
        await expect(reply).rejects.toBeInstanceOf(TurnsClosedError)
        expect(cli.stopped).toBe(true)
    })

    it('sends nothing when the signal had already aborted', async () => {
        const turns = await open({ signal: AbortSignal.abort() })
        expect(ai.last.stopped).toBe(true)
        await expect(turns.ask('question')).rejects.toBeInstanceOf(TurnsClosedError)
        expect(ai.last.sent).toEqual([])
    })

    it('sends nothing while a closed session is still stopping', async () => {
        const turns = await open()
        const cli = ai.last
        // A process that takes a while to die.
        cli.stop = () => {}
        turns.close()
        await expect(turns.ask('question')).rejects.toBeInstanceOf(TurnsClosedError)
        expect(cli.sent).toEqual([])
        cli.exit(null)
        await expect(turns.ask('question')).rejects.toBeInstanceOf(TurnsClosedError)
    })

    it('counts a close during a quit as closed, though the quit stopped the session first', async () => {
        const { turns, reply, cli } = await asked()
        cli.stop = () => {}
        stopAllAiSessions()
        turns.close()
        cli.exit(null)
        await expect(reply).rejects.toBeInstanceOf(TurnsClosedError)
    })

    it('stays closed when the time limit passes while it stops', async () => {
        const limit = new AbortController()
        vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)
        const turns = await open({ timeoutMs: 20 })
        const cli = ai.last
        cli.stop = () => {}
        turns.close()
        limit.abort()
        cli.exit(null)
        await expect(turns.ask('question')).rejects.toBeInstanceOf(TurnsClosedError)
    })

    it("isn't an AppError, so no feature shows it to the user by accident", async () => {
        const { turns, reply } = await asked()
        turns.close()
        await expect(reply).rejects.not.toBeInstanceOf(AppError)
    })
})

describe('a job that ends on its own', () => {
    it.each<[string, AiTurnsOptions]>([
        ['its own message', { timeoutMessage: 'errors.ai.companyResearch.timedOut' }],
        ['the usual message', {}],
    ])('fails with %s once the time limit passes', async (_name, options) => {
        const { turns, reply, cli } = await asked({ timeoutMs: 20, ...options })
        const expected = {
            name: 'AppError',
            message: t(options.timeoutMessage ?? 'errors.ai.aiTurns.timedOut'),
        }
        await expect(reply).rejects.toMatchObject(expected)
        expect(cli.stopped).toBe(true)
        await expect(turns.ask('again')).rejects.toMatchObject(expected)
    })

    it('has no fixed time limit on a user-paced provider, which the stall limit covers (sc-121)', async () => {
        ai.userPaced = true
        const task = await prepareAiTask('resume-import')
        const timeout = vi.spyOn(AbortSignal, 'timeout')
        const turns = await AiTurns.open(task, { timeoutMs: 20 })
        expect(timeout).not.toHaveBeenCalled()
        ai.script.push(() => 'slow but fine')
        await expect(turns.ask('question')).resolves.toBe('slow but fine')
        turns.close()
    })

    it('leaves a job that answers in time alone', async () => {
        const turns = await open({ timeoutMs: 60_000 })
        ai.script.push(() => 'in time')
        await expect(turns.ask('question')).resolves.toBe('in time')
        expect(ai.last.stopped).toBe(false)
        turns.close()
    })

    it('says the provider stopped when the session ends without a reason', async () => {
        const { turns, reply, cli } = await asked()
        cli.exit(null)
        const expected = { name: 'AppError', message: 'Fake AI stopped before answering.' }
        await expect(reply).rejects.toMatchObject(expected)
        await expect(turns.ask('again')).rejects.toMatchObject(expected)
    })

    it("passes on the session's own error, in the provider's words, when it dies", async () => {
        const { reply, cli } = await asked()
        cli.exit('The CLI exited unexpectedly (code 3)')
        await expect(reply).rejects.toMatchObject({
            name: 'AppError',
            message: '[fake] The CLI exited unexpectedly (code 3) (try again)',
        })
    })

    it('counts a session that died after close as closed, not as its error', async () => {
        const turns = await open()
        const cli = ai.last
        // A provider whose process reports an error as it is killed.
        cli.stop = () => cli.exit('killed')
        const reply = turns.ask('question')
        turns.close()
        await expect(reply).rejects.toBeInstanceOf(TurnsClosedError)
    })
})

describe('tokens', () => {
    it('reports the running total after each turn and keeps it once closed', async () => {
        // The session logs its total when it ends; that line is tested with startAiSession.
        vi.spyOn(console, 'info').mockImplementation(() => {})
        const onUsage = vi.fn()
        const turns = await open({ onUsage })
        expect(turns.usage).toBeNull()

        const one = turns.ask('one')
        ai.last.reply('a', { end: { usage: { inputTokens: 10, outputTokens: 2 } } })
        await one
        expect(onUsage).toHaveBeenLastCalledWith({ inputTokens: 10, outputTokens: 2 })

        const two = turns.ask('two')
        ai.last.handlers.onTurnUsage!({ inputTokens: 3, outputTokens: 1 })
        expect(onUsage).toHaveBeenLastCalledWith({ inputTokens: 13, outputTokens: 3 })
        ai.last.reply('b', { end: { usage: { inputTokens: 5, outputTokens: 1 } } })
        await two

        turns.close()
        expect(turns.usage).toEqual({ inputTokens: 15, outputTokens: 3 })
    })
})

describe('askParsed', () => {
    const parse = (reply: string) => readTaggedJson(reply, 'result')

    it('returns the parsed block of a readable reply', async () => {
        const turns = await open()
        ai.script.push(() => 'Here you go. <result>{"a": 1}</result>')
        expect(await askParsed(turns, 'question', 'result', parse)).toEqual({ a: 1 })
        expect(ai.last.sent).toEqual(['question'])
    })

    it('sends an unreadable reply back with the reason and the tag, and uses the fix', async () => {
        const turns = await open()
        ai.script.push(
            () => 'No block here.',
            () => '<result>{"a": 1}</result>',
        )
        expect(await askParsed(turns, 'question', 'result', parse)).toEqual({ a: 1 })
        expect(ai.last.sent[1]).toBe(
            'The app could not read your reply: The reply has no <result> block. ' +
                'Reply with only the corrected <result>...</result> block.',
        )
    })

    it.each([
        ['two fixes by default', undefined, 3],
        ['the number of fixes it is given', 1, 2],
        ['no fixes when given none', 0, 1],
    ])('gives up after %s, with an error the user can read', async (_name, maxFixes, sends) => {
        const turns = await open()
        ai.script.push(
            () => 'nope',
            () => 'nope',
            () => 'nope',
        )
        const failed = await askParsed(turns, 'question', 'result', parse, maxFixes).catch(
            (err: unknown) => err,
        )
        expect(failed).toBeInstanceOf(UnreadableReplyError)
        expect(failed).toMatchObject({
            name: 'AppError',
            message: "The AI's answer couldn't be read. The reply has no <result> block.",
            detail: 'The reply has no <result> block.',
        })
        expect(ai.last.sent).toHaveLength(sends)
    })

    it('stops asking when the job is closed during a fix', async () => {
        const turns = await open()
        ai.script.push(
            () => 'nope',
            () => {
                turns.close()
                return null
            },
        )
        await expect(askParsed(turns, 'question', 'result', parse)).rejects.toBeInstanceOf(
            TurnsClosedError,
        )
        expect(ai.last.sent).toHaveLength(2)
    })
})

describe('readTaggedJson', () => {
    it('reads the JSON between the tags, ignoring text around them', () => {
        expect(readTaggedJson('Sure. <r>{"a": [1, 2]}</r> Done.', 'r')).toEqual({
            value: { a: [1, 2] },
        })
    })

    it('reads a block the model wrapped in a code fence', () => {
        expect(readTaggedJson('<r>\n```json\n{"a": 1}\n```\n</r>', 'r')).toEqual({
            value: { a: 1 },
        })
    })

    it.each([
        ['no block', 'Just text.', 'The reply has no <r> block.'],
        ['no closing tag', '<r>{"a": 1}', 'The block has no closing </r> tag.'],
        ['a closing tag before the opening one', '</r><r>{}', 'The block has no closing </r> tag.'],
    ])('says what is wrong with %s', (_name, reply, error) => {
        expect(readTaggedJson(reply, 'r')).toEqual({ error })
    })

    it('says why a block is not JSON', () => {
        const read = readTaggedJson('<r>{"a": </r>', 'r')
        expect('error' in read && read.error).toMatch(/^The block is not valid JSON: /)
    })
})
