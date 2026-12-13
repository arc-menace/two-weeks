// Each AI task's system prompt built from the real prompts/ folder (sc-114): every
// file a task names exists and takes no placeholders, notes stay with their task,
// and an own prompt still gets the format main parses.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { prepareAiTask } from '../../../src/main/ai/aiTask'
import { CANARY } from '../../../src/main/ai/canary'
import { listingAiReader } from '../../../src/main/ai/listingParse'
import { initPrompts } from '../../../src/main/ai/prompts'
import { taskGuide } from '../../../src/main/ai/resumeGuide'
import { GetAppPrompts, taskSystemPrompt } from '../../../src/main/ai/taskPrompts'
import {
    AI_PROMPT_TASKS,
    NOTES_HEADING,
    type AiPromptSettings,
} from '../../../src/shared/aiPrompts'
import { EMPTY_PARSED_LISTING } from '../../../src/shared/listingImport'
import { setupTestDb } from '../helpers/db'
import { makeUser } from '../helpers/factories'
import { useFakeProvider } from './fakeProvider'

setupTestDb()
const provider = useFakeProvider()

const PROMPTS = fileURLToPath(new URL('../../../prompts', import.meta.url))
const file = async (...segments: string[]) =>
    (await readFile(path.join(PROMPTS, ...segments), 'utf8')).trim()

/** The tagged-input rule, a task's reply format and the canary: the fixed end of every system prompt. */
const tail = async (folder: string, format: string) =>
    `${await file('shared', 'tagged-input.md')}\n\n${await file(folder, format)}\n\n${await file('shared', 'canary.md')}`

const user = (aiPrompts: AiPromptSettings) => ({ aiPrompts })

beforeEach(() => initPrompts(PROMPTS))

describe('the real prompts', () => {
    it.each(AI_PROMPT_TASKS.map((t) => [t.id, t] as const))(
        '%s has its files and no placeholders in them',
        async (_id, task) => {
            for (const name of [...task.parts.map((p) => p.file), task.format]) {
                expect(await file(task.folder, name)).not.toMatch(/\{\{\w+\}\}/)
            }
        },
    )

    it('builds each task from its instructions, the writing rules if it writes, its guide sections, the tagged-input rule, its format, then the canary', async () => {
        const rules = await file('shared', 'writing-rules.md')
        const input = await file('shared', 'tagged-input.md')
        const canary = await file('shared', 'canary.md')
        for (const task of AI_PROMPT_TASKS) {
            const parts = await Promise.all(task.parts.map((p) => file(task.folder, p.file)))
            const format = await file(task.folder, task.format)
            const guide = taskGuide(task.id)
            expect(await taskSystemPrompt(task.id, null)).toBe(
                [
                    ...parts,
                    ...(task.writingRules ? [rules] : []),
                    ...(guide ? [guide] : []),
                    input,
                    format,
                    canary,
                ].join('\n\n'),
            )
        }
    })

    it("puts the resume guide in the resume chat's fixed part, after the notes (sc-326)", async () => {
        const prompt = await taskSystemPrompt(
            'resume-chat',
            user({
                'resume-chat': {
                    notes: 'Be brief.',
                    custom: true,
                    parts: { 'system.md': { text: 'Mine.', base: '' } },
                },
            }),
        )
        const at = (text: string) => prompt.indexOf(text)
        expect(at('### The style contract')).toBeGreaterThan(at('Be brief.'))
        expect(at('## Editing the document')).toBeGreaterThan(at('### The style contract'))
        expect(await taskSystemPrompt('question-chat', null)).not.toContain('## The resume guide')
    })

    it('gives the writing rules to the tasks that write their own text, and only those', () => {
        expect(AI_PROMPT_TASKS.filter((t) => t.writingRules).map((t) => t.id)).toEqual([
            'work-experience-interview',
            'outside-work-interview',
            'education-interview',
            'award-interview',
            'resume-chat',
            'question-chat',
            'resume-import',
            'claim-check',
            'company-research',
        ])
    })

    it('has shared files with no placeholders, and a canary file that names the canary', async () => {
        for (const name of ['writing-rules.md', 'tagged-input.md', 'canary.md'])
            expect(await file('shared', name)).not.toMatch(/\{\{\w+\}\}/)
        expect(await file('shared', 'canary.md')).toContain(CANARY)
    })

    it('wraps every placeholder in a message alone in a labeled tag, unless the app writes its value (sc-232)', async () => {
        // Each is a date, a name, a sentence the app words, or the user's own request.
        const appWritten = new Set([
            'today',
            'userName',
            'company-research/request.md:missing',
            'question-chat/opening.md:limit',
            'resume-chat/opening.md:name',
            'resume-chat/opening.md:kind',
            'resume-chat/opening.md:styleName',
            'resume-chat/opening.md:styleKind',
            'resume-chat/opening.md:checks',
            'resume-chat/opening.md:folder',
            'work-experience-interview/resume.md:next',
            'outside-work-interview/resume.md:next',
            'education-interview/resume.md:next',
            'award-interview/resume.md:next',
            'resume-build/build.md:source',
            'resume-build/build.md:targetRole',
            'resume-build/build.md:maxPages',
            'resume-build/build.md:experiences',
            'resume-build/build.md:listing',
        ])
        const systemFiles = new Set(
            AI_PROMPT_TASKS.flatMap((t) =>
                [...t.parts.map((p) => p.file), t.format].map((f) => `${t.folder}/${f}`),
            ),
        )
        const messages = (await readdir(PROMPTS, { recursive: true }))
            .map((f) => f.replaceAll('\\', '/'))
            .filter((f) => f.endsWith('.md') && f.includes('/') && !f.startsWith('shared/'))
            .filter((f) => !systemFiles.has(f))
        expect(messages).toContain('listing-parse/request.md')
        for (const name of messages) {
            const text = await file(name)
            for (const [, key] of text.matchAll(/\{\{(\w+)\}\}/g)) {
                if (appWritten.has(key!) || appWritten.has(`${name}:${key}`)) continue
                expect(text, `${name} {{${key}}}`).toMatch(
                    new RegExp(`<([a-z_-]+)>\\n\\{\\{${key}\\}\\}\\n</\\1>`),
                )
            }
        }
    })

    it("gives Settings every task's instruction files as they are on disk", async () => {
        const app = await GetAppPrompts()
        for (const task of AI_PROMPT_TASKS) {
            expect(Object.keys(app[task.id])).toEqual(task.parts.map((p) => p.file))
            for (const part of task.parts)
                expect(app[task.id][part.file]).toBe(await file(task.folder, part.file))
        }
    })
})

describe('taskSystemPrompt', () => {
    it("puts a task's notes in that task's prompt only", async () => {
        const u = user({
            'work-experience-interview': { notes: 'Ask about Rust.', custom: false, parts: {} },
        })
        const interview = await taskSystemPrompt('work-experience-interview', u)
        expect(interview).toContain(`${NOTES_HEADING}\n\nAsk about Rust.`)
        expect(
            interview.endsWith(await tail('work-experience-interview', 'update-format.md')),
        ).toBe(true)
        expect(await taskSystemPrompt('resume-import', u)).not.toContain('Ask about Rust.')
    })

    it('replaces the instructions with an own prompt and keeps the format', async () => {
        const app = await file('company-research', 'system.md')
        const prompt = await taskSystemPrompt(
            'company-research',
            user({
                'company-research': {
                    notes: '',
                    custom: true,
                    parts: { 'system.md': { text: 'Only check the CEO.', base: app } },
                },
            }),
        )
        expect(prompt).toBe(
            `Only check the CEO.\n\n${await file('shared', 'writing-rules.md')}\n\n${await tail('company-research', 'result-format.md')}`,
        )
    })

    it('runs the app prompt once a stale own copy is off', async () => {
        const prompt = await taskSystemPrompt(
            'listing-parse',
            user({
                'listing-parse': {
                    notes: '',
                    custom: false,
                    parts: { 'system.md': { text: 'Mine.', base: 'an older app text' } },
                },
            }),
        )
        expect(prompt).toBe(await taskSystemPrompt('listing-parse', null))
    })

    it('runs a stale own copy that is on, with the app reply format after it', async () => {
        const prompt = await taskSystemPrompt(
            'listing-parse',
            user({
                'listing-parse': {
                    notes: '',
                    custom: true,
                    parts: { 'system.md': { text: 'Mine.', base: 'an older app text' } },
                },
            }),
        )
        expect(prompt).toBe(`Mine.\n\n${await tail('listing-parse', 'result-format.md')}`)
    })

    it("leaves a skipped part out, the user's copy too", async () => {
        const u = user({
            'work-experience-interview': {
                notes: '',
                custom: true,
                parts: { 'review.md': { text: 'MY REVIEW RULES', base: '' } },
            },
        })
        expect(await taskSystemPrompt('work-experience-interview', u)).toContain('MY REVIEW RULES')
        const newJob = await taskSystemPrompt('work-experience-interview', u, ['review.md'])
        expect(newJob).not.toContain('MY REVIEW RULES')
        expect(newJob).not.toContain(await file('work-experience-interview', 'review.md'))
    })
})

describe('an own prompt in a real task', () => {
    it("still has the reply read, since the format isn't replaceable", async () => {
        await makeUser({
            aiFeaturesEnabled: true,
            aiPrompts: JSON.stringify({
                'listing-parse': {
                    notes: 'Titles in title case.',
                    custom: true,
                    parts: { 'system.md': { text: 'Read the listing.', base: '' } },
                },
            } satisfies AiPromptSettings),
        })
        provider.script = [() => '<listing>{"jobTitle": "Staff Engineer"}</listing>']
        const read = listingAiReader(
            await prepareAiTask('listing-parse'),
            new AbortController().signal,
        )
        const listing = await read(
            { url: 'https://jobs.example.com/1', html: '<h1>x</h1>' },
            {
                ...EMPTY_PARSED_LISTING,
            },
        )
        expect(listing).toMatchObject({ jobTitle: 'Staff Engineer' })
        const { systemPrompt } = provider.last.options
        expect(systemPrompt.startsWith('Read the listing.')).toBe(true)
        expect(systemPrompt).toContain('Titles in title case.')
        expect(systemPrompt.endsWith(await tail('listing-parse', 'result-format.md'))).toBe(true)
    })
})
