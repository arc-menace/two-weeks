// `prompts` over a real socket and a real migrated database, so every write meets
// the user handler Settings' AI prompts use, and every read the app's prompt files.
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    listPrompts,
    resetPrompt,
    setNotes,
    setOwnPrompt,
    showPrompt,
} from '../../../src/cli/commands/prompts'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import { initPrompts } from '../../../src/main/ai/prompts'
import {
    AI_PROMPT_TASKS,
    NOTES_HEADING,
    type AiPromptSettings,
    type AiPromptTaskId,
} from '../../../src/shared/aiPrompts'
import { asColumnPatch } from '../../../src/shared/columnPatch'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser, setUser } from '../helpers/factories'

setupTestDb()

const PROMPTS = fileURLToPath(new URL('../../../prompts', import.meta.url))
const appText = async (folder: string, file: string) =>
    (await readFile(path.join(PROMPTS, folder, file), 'utf8')).trim()

let server: RpcServer
let app: Connection

beforeAll(() => initPrompts(PROMPTS))

beforeEach(async () => {
    await makeUser()
    const userData = await mkdtemp(path.join(testDir(), 'userData-'))
    server = await startRpcServer(userData, {
        status: vi.fn(),
        showWindow: vi.fn(),
        quit: vi.fn(),
        onActivity: vi.fn(),
    })
    vi.stubEnv('TWOWEEKS_USER_DATA', userData)
    app = (await connect('dev', true)).connection
})

afterEach(async () => {
    app.close()
    await server.close()
    vi.unstubAllEnvs()
})

async function failure(run: () => Promise<unknown>): Promise<CliError> {
    try {
        await run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

const arrange = (aiPrompts: AiPromptSettings) => setUser({ aiPrompts: JSON.stringify(aiPrompts) })
const own = (text: string, base = text) => ({ text, base })
const show = async (task: string) => (await showPrompt(app, task, true)).text
const settingOf = async (task: AiPromptTaskId) => (await app.call('user:get')).aiPrompts?.[task]

describe('prompts list', () => {
    it('lists every AI task, with what the user changed', async () => {
        const system = await appText('listing-parse', 'system.md')
        const claimSystem = await appText('claim-check', 'system.md')
        await arrange({
            'resume-chat': { notes: 'Keep it short.', custom: false, parts: {} },
            'claim-check': {
                notes: 'A note.',
                custom: true,
                parts: { 'system.md': own('Mine.', claimSystem) },
            },
            'listing-parse': {
                notes: '',
                custom: true,
                parts: { 'system.md': own('Mine.', `${system} as it was`) },
            },
        })
        const out = await listPrompts(app)
        const rows = out.data as { task: string }[]
        expect(rows.map((r) => r.task)).toEqual(AI_PROMPT_TASKS.map((t) => t.id))
        expect(out.text).toMatch(/^resume-chat\s.*\snotes$/m)
        expect(out.text).toMatch(/^claim-check\s.*\sown prompt, notes$/m)
        expect(out.text).toMatch(
            /^listing-parse\s.*\sown prompt; app's prompt changed since copied$/m,
        )
        expect(out.text).toMatch(/^company-research\s+Company research\s*$/m)
    })
})

describe('prompts app and show', () => {
    it("app is the app's own prompt; show adds the user's own prompt and notes", async () => {
        const system = await appText('resume-chat', 'system.md')
        const format = await appText('resume-chat', 'edit-format.md')
        await arrange({
            'resume-chat': {
                notes: 'Use British spelling.',
                custom: true,
                parts: { 'system.md': own('My own instructions.', system) },
            },
        })

        const appPrompt = (await showPrompt(app, 'resume-chat', false)).text
        expect(appPrompt).toContain(system)
        expect(appPrompt).toContain(format)
        expect(appPrompt).not.toContain(NOTES_HEADING)

        const now = await show('resume-chat')
        expect(now).not.toContain(system)
        expect(now).toContain('My own instructions.')
        expect(now).toContain(`${NOTES_HEADING}\n\nUse British spelling.`)
        // The reply format is never replaced, and comes after what the user wrote.
        expect(now.indexOf(format)).toBeGreaterThan(now.indexOf('Use British spelling.'))
    })

    it('include every part, the interview review.md too', async () => {
        const review = await appText('work-experience-interview', 'review.md')
        expect((await showPrompt(app, 'work-experience-interview', false)).text).toContain(review)
    })

    it('refuse an unknown task, naming the tasks', async () => {
        const err = await failure(() => showPrompt(app, 'poetry', true))
        expect(err.exitCode).toBe(2)
        expect(err.message).toContain('Unknown AI task "poetry". Tasks: work-experience-interview')
    })
})

describe('prompts set', () => {
    it("copies the app's text into parts it doesn't set, as the Settings switch does", async () => {
        const review = await appText('work-experience-interview', 'review.md')
        const system = await appText('work-experience-interview', 'system.md')
        const out = await setOwnPrompt(app, 'work-experience-interview', { text: 'Ask less.' })
        expect(out.text).toBe('work-experience-interview now runs with your own system.md')
        expect(await settingOf('work-experience-interview')).toEqual({
            notes: '',
            custom: true,
            parts: { 'system.md': own('Ask less.', system), 'review.md': own(review) },
        })
    })

    it('--part sets another part, keeping the one set before and its base', async () => {
        const review = await appText('work-experience-interview', 'review.md')
        await arrange({
            'work-experience-interview': {
                notes: '',
                custom: true,
                parts: { 'system.md': own('Ask less.', 'An older app text.') },
            },
        })
        await setOwnPrompt(app, 'work-experience-interview', {
            text: 'Review fast.',
            part: 'review',
        })
        expect((await settingOf('work-experience-interview'))!.parts).toEqual({
            'system.md': own('Ask less.', 'An older app text.'),
            'review.md': own('Review fast.', review),
        })
    })

    it('reads --file', async () => {
        const file = path.join(testDir(), 'own-prompt.md')
        await writeFile(file, '  From a file.\n')
        await setOwnPrompt(app, 'listing-parse', { file })
        expect(await show('listing-parse')).toContain('From a file.')
    })

    it('refuses no text, both sources and an unknown part', async () => {
        expect((await failure(() => setOwnPrompt(app, 'listing-parse', {}))).message).toBe(
            'Give the prompt with --text <text> or --file <path|->',
        )
        const both = await failure(() =>
            setOwnPrompt(app, 'listing-parse', { text: 'a', file: 'b.md' }),
        )
        expect(both.message).toBe('Give --text or --file, not both')
        const part = await failure(() =>
            setOwnPrompt(app, 'listing-parse', { text: 'a', part: 'review' }),
        )
        expect(part.message).toBe('--part must be one of: system.md')
    })

    it("refuses a prompt over 100,000 characters with the app's error", async () => {
        const err = await failure(() =>
            setOwnPrompt(app, 'listing-parse', { text: 'x'.repeat(100_001) }),
        )
        expect(err.exitCode).toBe(1)
        expect(await settingOf('listing-parse')).toBeUndefined()
    })
})

describe('prompts notes', () => {
    it('sets, appends and clears', async () => {
        expect((await setNotes(app, 'claim-check', { text: 'One.' })).text).toBe(
            "Saved claim-check's notes",
        )
        await setNotes(app, 'claim-check', { text: 'Two.', append: true })
        expect((await settingOf('claim-check'))!.notes).toBe('One.\n\nTwo.')
        expect((await setNotes(app, 'claim-check', { text: '' })).text).toBe(
            "Cleared claim-check's notes",
        )
        expect(await settingOf('claim-check')).toBeUndefined()
    })

    it('--append with no text is refused, leaving the notes', async () => {
        await arrange({ 'claim-check': { notes: 'Keep me.', custom: false, parts: {} } })
        const err = await failure(() => setNotes(app, 'claim-check', { text: '', append: true }))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('--append needs text to add')
        expect((await settingOf('claim-check'))!.notes).toBe('Keep me.')
    })

    it('needs --text or --file', async () => {
        const err = await failure(() => setNotes(app, 'claim-check', {}))
        expect(err.exitCode).toBe(2)
    })

    it("refuses notes over 10,000 characters with the app's error, an append too", async () => {
        await arrange({ 'claim-check': { notes: 'x'.repeat(9_000), custom: false, parts: {} } })
        const err = await failure(() =>
            setNotes(app, 'claim-check', { text: 'y'.repeat(1_000), append: true }),
        )
        expect(err.exitCode).toBe(1)
        expect((await settingOf('claim-check'))!.notes).toBe('x'.repeat(9_000))
    })

    it('leaves what changed elsewhere meanwhile, in this task and others', async () => {
        await arrange({ 'claim-check': { notes: 'Mine.', custom: false, parts: {} } })
        // As the window writes: only its own field.
        await app.call('user:update', {
            aiPrompts: asColumnPatch({
                'company-research': { notes: 'From the window.' },
                'claim-check': { custom: true },
            }),
        })
        await setNotes(app, 'claim-check', { text: 'Changed.' })
        expect((await settingOf('company-research'))!.notes).toBe('From the window.')
        expect((await settingOf('claim-check'))!.custom).toBe(true)
    })
})

describe('prompts reset', () => {
    it("runs the app's prompt again, keeping the notes and the own prompt's copy", async () => {
        const system = await appText('resume-import', 'system.md')
        await arrange({
            'resume-import': {
                notes: 'A note.',
                custom: true,
                parts: { 'system.md': own('Mine.', system) },
            },
        })
        const out = await resetPrompt(app, 'resume-import')
        expect(out.text).toBe("resume-import runs with the app's prompt and your notes")
        const now = await show('resume-import')
        expect(now).toContain(system)
        expect(now).toContain('A note.')
        expect((await settingOf('resume-import'))!.parts['system.md']!.text).toBe('Mine.')
    })

    it('says only the app prompt when there are no notes', async () => {
        await arrange({
            'resume-import': { notes: '', custom: true, parts: { 'system.md': own('Mine.') } },
        })
        expect((await resetPrompt(app, 'resume-import')).text).toBe(
            "resume-import runs with the app's prompt",
        )
    })
})
