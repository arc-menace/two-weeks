// The one door every AI feature starts through (aiTask.ts), on the fake provider.
// Guards what the features no longer check for themselves: the AI switch, which
// model and thinking level each task runs, a provider that can't do what a task
// needs, how a failed turn reaches the user, and that quitting leaves nothing running.
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AiConversation, AiConversations } from '../../../src/main/ai/aiConversation'
import {
    onAiShutdown,
    prepareAiTask,
    shutdownAi,
    type AiTaskHandlers,
    type AiTaskTurnEnd,
} from '../../../src/main/ai/aiTask'
import { t, tm } from '../../../src/i18n'
import { AI_STALL_TIMEOUT_MS } from '../../../src/main/ai/providers'
import { initPrompts } from '../../../src/main/ai/prompts'
import { taskSystemPrompt } from '../../../src/main/ai/taskPrompts'
import type { AiEffort } from '../../../src/shared/ai'
import {
    AI_PROMPT_TASKS,
    aiPromptTask,
    type AiPromptSettings,
    type AiPromptTaskId,
} from '../../../src/shared/aiPrompts'
import { AppError } from '../../../src/main/handlers/shared'
import { setupTestDb } from '../helpers/db'
import { makeUser } from '../helpers/factories'
import { recordUsage } from '../helpers/usage'
import { useFakeProvider } from './fakeProvider'

setupTestDb()
const ai = useFakeProvider()

const TASKS = AI_PROMPT_TASKS.map((t) => t.id)
const ID = '3f0c7a52-9d1e-4b1a-8c55-0a1b2c3d4e5f'

type Run = { model: string; effort: AiEffort }
type Expected = { saved: Run; unset: Run; retry: string; tools?: 'web' }

/** Every setting a task can read, each with a model no provider default shares. */
const SAVED = {
    aiModel: 'saved-general',
    aiEffort: 'high',
    resumeAiModel: 'saved-writing',
    resumeAiEffort: 'max',
    listingAiModel: 'saved-listing',
    researchAiModel: 'saved-research',
    researchAiEffort: 'medium',
    interviewAiModel: 'saved-interview',
    interviewAiEffort: 'max',
}

// A model per setting and per provider default, so a test can tell which one was read.
const MODELS = [
    'saved-general',
    'saved-writing',
    'saved-listing',
    'saved-research',
    'saved-interview',
    'tier-default',
    'tier-small',
    'tier-writing',
]

const general = {
    saved: { model: 'saved-general', effort: 'high' },
    unset: { model: 'tier-default', effort: 'low' },
} as const
const writing: Expected = {
    saved: { model: 'saved-writing', effort: 'max' },
    unset: { model: 'tier-writing', effort: 'medium' },
    retry: 'send your message again',
}

const interview: Expected = {
    saved: { model: 'saved-interview', effort: 'max' },
    unset: { model: 'tier-default', effort: 'low' },
    retry: 'end this interview and start over',
}

// Typed by task id, so a new task doesn't compile until it says what it runs on.
const RUNS: Record<AiPromptTaskId, Expected> = {
    // Every kind of interview shares the one saved pair.
    'work-experience-interview': interview,
    'outside-work-interview': interview,
    'education-interview': interview,
    'award-interview': interview,
    'resume-chat': writing,
    'question-chat': writing,
    'resume-import': { ...general, retry: 'try again' },
    // No saved setting: always the small model, apart from the writing one (sc-295).
    'claim-check': {
        saved: { model: 'tier-small', effort: 'low' },
        unset: { model: 'tier-small', effort: 'low' },
        retry: 'check again',
    },
    'listing-parse': {
        saved: { model: 'saved-listing', effort: 'low' },
        unset: { model: 'tier-default', effort: 'low' },
        retry: 'try again',
    },
    'company-research': {
        saved: { model: 'saved-research', effort: 'medium' },
        unset: { model: 'tier-small', effort: 'low' },
        retry: 'try again',
        tools: 'web',
    },
    'import-mapping': { ...general, retry: 'try again' },
    'import-rewrite': { ...general, retry: 'try again' },
}

beforeEach(() => {
    initPrompts(fileURLToPath(new URL('../../../prompts', import.meta.url)))
    ai.capabilities.webTools = true
    ai.modelList = MODELS.map((id) => ({
        id,
        label: id.toUpperCase(),
        supportsEffort: id !== 'tier-small',
    }))
    Object.assign(ai, {
        defaultModel: 'tier-default',
        smallModel: 'tier-small',
        writingModel: 'tier-writing',
    })
})

/** Handlers that record each turn's end, and the order of ends and the exit, errors as the user reads them. */
function listen() {
    const ends: (Omit<AiTaskTurnEnd, 'error'> & { error: string | null })[] = []
    const order: string[] = []
    const exits: (string | null)[] = []
    const exitSignIns: (true | undefined)[] = []
    const handlers: AiTaskHandlers = {
        onTextDelta: () => {},
        onAssistantText: () => {},
        onTurnEnd: (end) => {
            ends.push({ ...end, error: end.error && tm(end.error) })
            order.push('turnEnd')
        },
        onExit: (error, signIn) => {
            exits.push(error && tm(error))
            exitSignIns.push(signIn)
            order.push('exit')
        },
    }
    return { ends, order, exits, exitSignIns, handlers }
}

/** Prepares and starts `id`, returning what the provider was asked for. */
async function started(id: AiPromptTaskId, options?: Parameters<typeof prepareAiTask>[1]) {
    const heard = listen()
    const task = await prepareAiTask(id, options)
    await task.start(heard.handlers)
    return { ...heard, task, cli: ai.last, options: ai.last.options }
}

describe('what a task runs on', () => {
    it.each(TASKS)('%s runs its saved model and thinking level', async (id) => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true, ...SAVED })
        const { options } = await started(id)
        expect(options).toMatchObject({ ...RUNS[id].saved, feature: aiPromptTask(id).folder })
        expect(options.tools).toBe(RUNS[id].tools)
    })

    it.each(TASKS)("%s falls back to its provider's model with nothing saved", async (id) => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
        expect((await started(id)).options).toMatchObject(RUNS[id].unset)
    })

    it('falls back from a saved model the provider no longer has', async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            aiWebSearchEnabled: true,
            aiModel: 'retired',
            resumeAiModel: 'retired',
        })
        expect((await started('resume-import')).options.model).toBe('tier-default')
        expect((await started('resume-chat')).options.model).toBe('tier-writing')
    })

    it("refuses with the provider's message when it can't list its models", async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
        ai.modelsError = new AppError('errors.ai.provider.text', {
            text: "Couldn't list Fake AI's models.",
        })
        await expect(prepareAiTask('resume-import')).rejects.toMatchObject({
            name: 'AppError',
            message: "Couldn't list Fake AI's models.",
        })
        expect(ai.starts).toBe(0)
    })

    it("starts the session on the task's prompt, with the user's notes", async () => {
        const notes: AiPromptSettings = {
            'resume-import': { notes: 'Keep dates as written.', custom: false, parts: {} },
        }
        await makeUser({
            aiFeaturesEnabled: true,
            aiWebSearchEnabled: true,
            aiPrompts: JSON.stringify(notes),
        })
        const { options, task } = await started('resume-import')
        expect(options.systemPrompt).toContain('Keep dates as written.')
        expect(options.systemPrompt).toBe(await taskSystemPrompt('resume-import', task.user))
    })

    it('leaves out the instruction files a run skips', async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
        const id = 'work-experience-interview'
        const whole = await started(id)
        const skipped = await started(id, { skipPromptParts: ['review.md'] })
        expect(skipped.options.systemPrompt).toBe(await taskSystemPrompt(id, null, ['review.md']))
        expect(skipped.options.systemPrompt).not.toBe(whole.options.systemPrompt)
    })

    it('says what it will run on, for a feature to show', async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true, firstName: 'Priya' })
        const small = await prepareAiTask('claim-check')
        expect(small).toMatchObject({
            providerLabel: 'Fake AI',
            model: 'tier-small',
            modelLabel: 'TIER-SMALL',
            effort: 'low',
            // The model takes no thinking level.
            usesEffort: false,
        })
        expect(small.user.firstName).toBe('Priya')
        expect((await prepareAiTask('resume-import')).usesEffort).toBe(true)

        ai.capabilities.effort = false
        expect((await prepareAiTask('resume-import')).usesEffort).toBe(false)
    })
})

describe("the renderer's own pick", () => {
    it('runs over the saved settings', async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true, ...SAVED })
        const { options } = await started('work-experience-interview', {
            pick: { model: 'saved-listing', effort: 'max' },
        })
        expect(options).toMatchObject({ model: 'saved-listing', effort: 'max' })
    })

    it.each([
        ['an unknown id', 'gpt-4'],
        ['null', null],
        ['a number', 5],
    ])('refuses %s as the model', async (_name, model) => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
        await expect(
            prepareAiTask('work-experience-interview', { pick: { model, effort: 'low' } }),
        ).rejects.toMatchObject({ name: 'AppError', message: 'Unknown model.' })
    })
})

describe('the AI switch', () => {
    const OFF = { name: 'AppError', message: 'AI features are turned off.' }

    it.each(TASKS)('refuses %s with AI features off', async (id) => {
        await makeUser({ aiFeaturesEnabled: false })
        await expect(prepareAiTask(id)).rejects.toMatchObject(OFF)
        expect(ai.starts).toBe(0)
    })

    it('counts no session for a refused task (sc-750)', async () => {
        const usage = recordUsage()
        await makeUser({ aiFeaturesEnabled: false })
        await expect(prepareAiTask('resume-chat')).rejects.toMatchObject(OFF)
        expect(usage.sent()).toEqual([])
    })
})

describe('the web search switch', () => {
    beforeEach(async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: false })
    })

    it('refuses the task that searches the web, before anything starts', async () => {
        await expect(prepareAiTask('company-research')).rejects.toMatchObject({
            name: 'AppError',
            message: 'Web search is turned off. Turn on "Allow web search" in Settings to use it.',
        })
        expect(ai.starts).toBe(0)
    })

    it.each(TASKS.filter((id) => id !== 'company-research'))(
        'still runs %s, which needs no web',
        async (id) => {
            expect((await started(id)).options.tools).not.toBe('web')
        },
    )
})

describe('a provider that cannot search the web', () => {
    beforeEach(async () => {
        ai.capabilities.webTools = false
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
    })

    it('refuses the task that needs it, before anything starts', async () => {
        await expect(prepareAiTask('company-research')).rejects.toMatchObject({
            name: 'AppError',
            message: "Fake AI can't search the web.",
        })
        expect(ai.starts).toBe(0)
    })

    it('still runs the tasks that need no tools', async () => {
        expect((await started('resume-chat')).options.tools).toBeUndefined()
    })
})

describe('folder tools (sc-290)', () => {
    beforeEach(async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
    })

    it('gives the resume chat its folder on a provider that can hold reads to it', async () => {
        ai.capabilities.folderTools = true
        const { task, options } = await started('resume-chat', { folder: '/resumes' })
        expect(options.tools).toEqual({ folder: '/resumes' })
        expect(task.folderTools).toBe(true)
    })

    it('runs it tool-free, saying so, on a provider that cannot', async () => {
        ai.capabilities.folderTools = false
        const { task, options } = await started('resume-chat', { folder: '/resumes' })
        expect(options.tools).toBeUndefined()
        expect(task.folderTools).toBe(false)
    })

    it.each(TASKS.filter((id) => id !== 'resume-chat'))('never gives %s a folder', async (id) => {
        ai.capabilities.folderTools = true
        const { task, options } = await started(id, { folder: '/resumes' })
        expect(typeof options.tools).not.toBe('object')
        expect(task.folderTools).toBe(false)
    })
})

describe('app-initiated tasks (sc-290)', () => {
    it.each(TASKS)('%s says whether the app or the user started it', async (id) => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
        const { options } = await started(id)
        expect(!!options.appInitiated).toBe(id === 'company-research')
    })
})

describe('how a turn ends', () => {
    beforeEach(async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
    })

    it.each(TASKS)(
        "%s gets a failed turn in the provider's words, ending with how to retry",
        async (id) => {
            const { ends, cli } = await started(id)
            cli.fail('overloaded')
            expect(ends).toEqual([
                {
                    isError: true,
                    message: 'overloaded',
                    usage: null,
                    error: `[fake] overloaded (${RUNS[id].retry})`,
                },
            ])
            // A failed turn is the feature's to carry on from.
            expect(cli.stopped).toBe(false)
        },
    )

    it.each(TASKS)(
        '%s gets a stalled turn in its own words, ending with how to retry (sc-230)',
        async (id) => {
            const heard = listen()
            const session = await (await prepareAiTask(id)).start(heard.handlers)
            // Only now: the db reads above need real timers.
            vi.useFakeTimers()
            try {
                session.send('hello')
                vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS)
                const retry = RUNS[id].retry
                expect(heard.ends.map((e) => e.error)).toEqual([
                    'The AI sent nothing for 3 minutes, so the app stopped waiting for this reply. ' +
                        `${retry[0]!.toUpperCase()}${retry.slice(1)}.`,
                ])
                expect(ai.last.stopped).toBe(false)
            } finally {
                vi.useRealTimers()
            }
        },
    )

    it.each([
        [1, 'The AI sent nothing for 1 minute'],
        [10, 'The AI sent nothing for 10 minutes'],
    ])(
        "stalls a turn after the provider's own %i-minute limit, saying so (sc-121)",
        async (minutes, opening) => {
            ai.userPaced = true
            ai.stallTimeoutMs = () => Promise.resolve(minutes * 60_000)
            const task = await prepareAiTask('listing-parse')
            expect(task.fixedTimeouts).toBe(false)
            const heard = listen()
            const session = await task.start(heard.handlers)
            vi.useFakeTimers()
            try {
                session.send('hello')
                vi.advanceTimersByTime(minutes * 60_000 - 1)
                expect(heard.ends).toEqual([])
                vi.advanceTimersByTime(1)
                expect(heard.ends.map((e) => e.error)).toEqual([
                    `${opening}, so the app stopped waiting for this reply. Try again.`,
                ])
            } finally {
                vi.useRealTimers()
            }
        },
    )

    it('keeps the usual stall limit and fixed timeouts for a provider without its own', async () => {
        const task = await prepareAiTask('listing-parse')
        expect(task.fixedTimeouts).toBe(true)
        const heard = listen()
        const session = await task.start(heard.handlers)
        vi.useFakeTimers()
        try {
            session.send('hello')
            vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS)
            expect(heard.ends).toHaveLength(1)
        } finally {
            vi.useRealTimers()
        }
    })

    it.each(TASKS)(
        "%s gets the CLI dying in the provider's words, ending with how to retry",
        async (id) => {
            const { exits, cli } = await started(id)
            cli.exit('Please run /login')
            expect(exits).toEqual([`[fake] Please run /login (${RUNS[id].retry})`])
        },
    )

    it.each(TASKS)('%s marks a failed turn that signing in would fix (sc-391)', async (id) => {
        const { ends, cli } = await started(id)
        cli.fail('Please run /login')
        cli.fail('overloaded')
        expect(ends.map((e) => e.signIn)).toEqual([true, undefined])
    })

    it.each(TASKS)('%s marks a CLI death that signing in would fix (sc-391)', async (id) => {
        const { exitSignIns, cli } = await started(id)
        cli.exit('Please run /login')
        expect(exitSignIns).toEqual([true])
    })

    it('marks no other CLI death as fixed by signing in', async () => {
        const { exitSignIns, cli } = await started('resume-chat')
        cli.exit('The CLI crashed.')
        expect(exitSignIns).toEqual([undefined])
    })

    it('has no error on an exit that was asked for', async () => {
        const { exits, cli } = await started('resume-chat')
        cli.stop()
        expect(exits).toEqual([null])
    })

    it('has no error on a turn that went fine', async () => {
        const { ends, cli } = await started('resume-chat')
        cli.reply('Hello.')
        expect(ends).toEqual([{ isError: false, message: null, usage: null, error: null }])
        expect(cli.stopped).toBe(false)
    })

    it('tells the feature a reply had no canary, then ends the session', async () => {
        const { ends, order, cli } = await started('resume-chat')
        cli.reply('Sure thing!', { canary: false })
        expect(ends).toMatchObject([
            { isError: false, noCanary: true, error: t('errors.ai.canary.dropped') },
        ])
        expect(cli.stopped).toBe(true)
        // The feature words its error before it hears the session is gone.
        expect(order).toEqual(['turnEnd', 'exit'])
    })
})

describe('usage (sc-750)', () => {
    beforeEach(async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
    })

    it.each(TASKS.filter((id) => id !== 'company-research'))(
        '%s counts its session once it has started',
        async (id) => {
            const usage = recordUsage()
            await started(id)
            expect(usage.named('ai session started')).toEqual([
                { task: id, provider: 'claude', origin: 'app' },
            ])
        },
    )

    it('counts no session the app starts on its own, nor its failures', async () => {
        const usage = recordUsage()
        const { cli } = await started('company-research')
        cli.fail('overloaded')
        expect(usage.named('ai session started')).toEqual([])
        expect(usage.named('ai session failed')).toEqual([])
    })

    const failed = (reason: string) => ({
        task: 'resume-chat',
        provider: 'claude',
        reason,
        origin: 'app',
    })

    it.each([
        ['signed-out', 'Please run /login'],
        ['other', 'overloaded'],
    ])('counts a failed turn as %s, without its message', async (reason, message) => {
        const usage = recordUsage()
        const { cli } = await started('resume-chat')
        cli.fail(message)
        expect(usage.named('ai session failed')).toEqual([failed(reason)])
    })

    it.each([
        ['signed-out', 'Please run /login'],
        ['other', 'The CLI crashed.'],
    ])('counts a CLI death as %s', async (reason, error) => {
        const usage = recordUsage()
        const { cli } = await started('resume-chat')
        cli.exit(error)
        expect(usage.named('ai session failed')).toEqual([failed(reason)])
    })

    it('counts a session that fails a turn and then dies once, as its first failure', async () => {
        const usage = recordUsage()
        const { cli } = await started('resume-chat')
        cli.fail('overloaded')
        cli.fail('overloaded')
        cli.exit('Please run /login')
        expect(usage.named('ai session failed')).toEqual([failed('other')])
    })

    it('counts a stalled turn as stalled', async () => {
        const usage = recordUsage()
        const session = await (await prepareAiTask('resume-chat')).start(listen().handlers)
        vi.useFakeTimers()
        try {
            session.send('hello')
            vi.advanceTimersByTime(AI_STALL_TIMEOUT_MS)
        } finally {
            vi.useRealTimers()
        }
        expect(usage.named('ai session failed')).toEqual([failed('stalled')])
    })

    it('counts a dropped canary as canary-dropped, and not the stop that follows', async () => {
        const usage = recordUsage()
        const { cli } = await started('resume-chat')
        cli.reply('Sure thing!', { canary: false })
        expect(usage.named('ai session failed')).toEqual([failed('canary-dropped')])
    })

    it('counts no failure for a turn that went fine or an exit that was asked for', async () => {
        const usage = recordUsage()
        const { cli } = await started('resume-chat')
        cli.reply('Hello.')
        cli.stop()
        expect(usage.named('ai session failed')).toEqual([])
    })
})

/** A conversation with nothing of its own, for the registry's part in a quit. */
class Quiet extends AiConversation {
    readonly id = 'quiet'
    protected traceFilters() {
        return []
    }
    protected onText() {}
    protected onUsage() {}
    protected onTurnEnd() {}
    protected onExit() {}
}
const quiets = new AiConversations<Quiet>({
    invalidId: 'errors.ai.resumeChat.invalidId',
    ended: 'errors.ai.resumeChat.ended',
})

describe('quitting', () => {
    beforeEach(async () => {
        await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
    })

    it('stops every session a task started', async () => {
        const one = await started('resume-chat')
        const two = await started('listing-parse')
        shutdownAi()
        expect(one.cli.stopped).toBe(true)
        expect(two.cli.stopped).toBe(true)
        expect(one.order).toEqual(['exit'])
    })

    it('runs what features added, while their sessions are still up', async () => {
        const { cli } = await started('resume-chat')
        const stoppedAtHook: boolean[] = []
        onAiShutdown(() => stoppedAtHook.push(cli.stopped))
        shutdownAi()
        expect(stoppedAtHook).toEqual([false])
        expect(cli.stopped).toBe(true)
    })

    it('cancels a conversation that is still starting', async () => {
        let release = () => {}
        ai.startGate = new Promise<void>((resolve) => (release = resolve))
        const begin = vi.fn()
        const start = quiets.start(ID, async () => ({
            conversation: new Quiet(),
            task: await prepareAiTask('resume-chat'),
            begin,
        }))
        await vi.waitFor(() => expect(ai.starts).toBe(1))

        shutdownAi()
        release()
        await start
        expect(ai.last.stopped).toBe(true)
        expect(begin).not.toHaveBeenCalled()
        expect(() => quiets.get(ID)).toThrow('This chat has ended.')
    })
})
