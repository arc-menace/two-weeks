// The resume import's AI job (sc-327) on the fake provider: what the model is
// sent, the fix retries, Stop, and the checks before any session starts.
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initPrompts } from '../../../src/main/ai/prompts'
import { ReadResumeWithAi, StopResumeRead } from '../../../src/main/ai/resumeImport'
import { monthOf } from '../../../src/shared/journal'
import { MAX_RESUME_CHARS } from '../../../src/shared/resumeImport'
import * as schema from '../../../src/db/schema'
import { setupTestDb, writableDb } from '../helpers/db'
import { makeUser, makeWorkExperience } from '../helpers/factories'
import { useFakeProvider } from './fakeProvider'

setupTestDb()
const ai = useFakeProvider()

const PROMPTS = fileURLToPath(new URL('../../../prompts', import.meta.url))
const RESUME = 'Jane Doe\nExperience\nEngineer at Acme, 2020 – Present'
const GOOD = '<journal>{"experiences":[{"title":"Engineer","companyName":"Acme"}]}</journal>'

beforeEach(async () => {
    initPrompts(PROMPTS)
    await makeUser({ aiFeaturesEnabled: true, aiModel: 'fake-large', aiEffort: 'high' })
})

describe('ReadResumeWithAi', () => {
    it("sends today's month and the resume on the user's model and thinking level", async () => {
        ai.script.push(() => GOOD)
        const proposal = await ReadResumeWithAi('r1', RESUME)
        expect(proposal?.experiences.map((e) => e.title)).toEqual(['Engineer'])
        expect(ai.last.options).toMatchObject({
            model: 'fake-large',
            effort: 'high',
            feature: 'resume-import',
        })
        expect(ai.last.options.systemPrompt).toContain('<journal>')
        expect(ai.last.sent[0]).toContain(`Today is ${monthOf(new Date())}.`)
        expect(ai.last.sent[0]).toContain(RESUME)
    })

    it('sends the saved journal and merges the reply into it', async () => {
        await makeWorkExperience({ title: 'Engineer', description: 'Old' })
        ai.script.push(
            () => '<journal>{"experiences":[{"ref":"job-1","description":"New"}]}</journal>',
        )
        const proposal = await ReadResumeWithAi('r1', RESUME)
        expect(ai.last.sent[0]).toContain('<saved-journal>')
        expect(ai.last.sent[0]).toContain('"ref": "job-1"')
        expect(proposal?.experienceUpdates.map((u) => u.changes)).toEqual([{ description: 'New' }])
    })

    it('returns the tokens the provider reported', async () => {
        ai.script.push(() => null)
        const reading = ReadResumeWithAi('r1', RESUME)
        await waitForSession()
        ai.last.reply(GOOD, { end: { usage: { inputTokens: 1200, outputTokens: 340 } } })
        expect((await reading)?.usage).toEqual({ inputTokens: 1200, outputTokens: 340 })
    })

    it('sends an unreadable reply back twice, then fails', async () => {
        ai.script.push(
            () => 'no block',
            () => 'still none',
            () => 'nope',
        )
        await expect(ReadResumeWithAi('r1', RESUME)).rejects.toThrow(
            "The AI's answer couldn't be read. The reply has no <journal> block.",
        )
        expect(ai.last.sent).toHaveLength(3)
        expect(ai.last.sent[1]).toContain('<journal>...</journal>')
    })

    it('takes a fixed reply', async () => {
        ai.script.push(
            () => '<journal>{"skills":{}}</journal>',
            () => GOOD,
        )
        const proposal = await ReadResumeWithAi('r1', RESUME)
        expect(proposal?.experiences).toHaveLength(1)
        expect(ai.last.sent[1]).toContain('"skills" must be a list.')
    })

    it('resolves null when stopped, and stops the session', async () => {
        ai.script.push(() => null)
        const reading = ReadResumeWithAi('r1', RESUME)
        await waitForSession()
        await StopResumeRead('r1')
        expect(await reading).toBeNull()
        expect(ai.last.stopped).toBe(true)
    })

    it('words a session that exits mid-turn with the provider label', async () => {
        ai.script.push(() => null)
        const reading = ReadResumeWithAi('r1', RESUME)
        await waitForSession()
        ai.last.exit(null)
        await expect(reading).rejects.toThrow('Fake AI stopped before answering.')
    })

    it('refuses with AI features off', async () => {
        await writableDb().update(schema.deviceSettingsTable).set({ aiFeaturesEnabled: false })
        await expect(ReadResumeWithAi('r1', RESUME)).rejects.toThrow('AI features are turned off.')
        expect(ai.starts).toBe(0)
    })

    it.each([
        ['blank', '  \n', 'The resume has no text.'],
        ['too long', 'x'.repeat(MAX_RESUME_CHARS + 1), 'The resume is too long.'],
    ])('refuses %s text', async (_case, text, message) => {
        await expect(ReadResumeWithAi('r1', text)).rejects.toThrow(message)
        expect(ai.starts).toBe(0)
    })
})

/** The job reads its prompts and the user before the session starts. */
async function waitForSession() {
    await vi.waitFor(() => expect(ai.sessions.at(-1)?.sent.length).toBeGreaterThan(0))
}
