// "Check claims" (sc-295) on the fake provider: what the check and the answers
// run are sent, on which model, the fix retries, Stop, and the refusals before
// any session starts. Nothing is written to the journal here.
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initPrompts } from '../../../src/main/ai/prompts'
import { AnswerClaimQuestions, CheckClaims, StopClaimCheck } from '../../../src/main/ai/claimCheck'
import { MAX_CLAIM_DOCUMENT_CHARS } from '../../../src/shared/claimCheck'
import * as schema from '../../../src/db/schema'
import { setupTestDb, writableDb } from '../helpers/db'
import { recordUsage } from '../helpers/usage'
import { makeJournalEntry, makeUser, makeWorkExperience } from '../helpers/factories'
import { useFakeProvider } from './fakeProvider'

setupTestDb()
const ai = useFakeProvider()

const PROMPTS = fileURLToPath(new URL('../../../prompts', import.meta.url))
const DOCUMENT = '# Jane\n\n- Led a team of 12 engineers\n'
const FLAGGED =
    '<claims>{"checked":3,"flagged":[{"quote":"Led a team of 12 engineers",' +
    '"verdict":"unsupported","reason":"Not in the journal.","question":"How many?"}]}</claims>'
const ANSWERS = [{ quote: 'Led a team of 12 engineers', question: 'How many?', answer: 'Five.' }]

beforeEach(async () => {
    initPrompts(PROMPTS)
    // The writing model the chat runs, so a test can tell the check runs apart from it.
    await makeUser({ aiFeaturesEnabled: true, resumeAiModel: 'fake-large', aiModel: 'fake-large' })
})

describe('CheckClaims', () => {
    it('sends the document and journal to the small model and reads what it flags', async () => {
        await makeWorkExperience({ title: 'Billing engineer' })
        ai.script.push(() => FLAGGED)
        const result = await CheckClaims('c1', { path: 'resume.md', text: DOCUMENT })
        expect(result).toEqual({
            checked: 3,
            claims: [
                {
                    quote: 'Led a team of 12 engineers',
                    line: 3,
                    verdict: 'unsupported',
                    reason: 'Not in the journal.',
                    question: 'How many?',
                },
            ],
            usage: null,
        })
        expect(ai.last.options).toMatchObject({
            model: 'fake-small',
            effort: 'low',
            feature: 'claim-check',
        })
        expect(ai.last.options.systemPrompt).toContain('<claims>')
        expect(ai.last.sent[0]).toContain(DOCUMENT)
        expect(ai.last.sent[0]).toContain('Billing engineer')
        expect(ai.last.sent[0]).toContain('<master_resume>\nNone.')
        expect(ai.last.stopped).toBe(true)
    })

    it('sends an unreadable reply back, then takes the fix', async () => {
        ai.script.push(
            () => '<claims>{"flagged":[]}</claims>',
            () => FLAGGED,
        )
        const result = await CheckClaims('c1', { path: 'resume.md', text: DOCUMENT })
        expect(result?.claims).toHaveLength(1)
        expect(ai.last.sent[1]).toContain('"checked" must be the number of claims you checked.')
        expect(ai.last.sent[1]).toContain('<claims>...</claims>')
    })

    it('resolves null when stopped, and stops the session', async () => {
        ai.script.push(() => null)
        const checking = CheckClaims('c1', { path: 'resume.md', text: DOCUMENT })
        await waitForSession()
        await StopClaimCheck('c1')
        expect(await checking).toBeNull()
        expect(ai.last.stopped).toBe(true)
    })

    it('refuses with AI features off', async () => {
        await writableDb().update(schema.deviceSettingsTable).set({ aiFeaturesEnabled: false })
        await expect(CheckClaims('c1', { path: 'r.md', text: DOCUMENT })).rejects.toThrow(
            'AI features are turned off.',
        )
        expect(ai.starts).toBe(0)
    })

    it.each([
        ['an empty document', ' \n', 'The document is empty.'],
        ['a huge document', 'x'.repeat(MAX_CLAIM_DOCUMENT_CHARS + 1), 'The document is too long.'],
    ])('refuses %s', async (_case, text, message) => {
        await expect(CheckClaims('c1', { path: 'r.md', text })).rejects.toThrow(message)
        expect(ai.starts).toBe(0)
    })
})

describe('the usage event', () => {
    it('counts a finished check from the button, with how many it flagged', async () => {
        ai.script.push(() => FLAGGED)
        const usage = recordUsage()
        await CheckClaims('c1', { path: 'resume.md', text: DOCUMENT })
        expect(usage.named('claim check run')).toEqual([
            { outcome: 'done', flagged: '1-2', from: 'button', origin: 'app' },
        ])
    })

    it('says when "Tailor with AI" ran it, and counts none flagged as 0', async () => {
        ai.script.push(() => '<claims>{"checked":2,"flagged":[]}</claims>')
        const usage = recordUsage()
        await CheckClaims('c1', { path: 'resume.md', text: DOCUMENT }, 'tailor')
        expect(usage.named('claim check run')).toEqual([
            { outcome: 'done', flagged: '0', from: 'tailor', origin: 'app' },
        ])
    })

    it('counts a stopped check as stopped, its flagged count unknown', async () => {
        ai.script.push(() => null)
        const usage = recordUsage()
        const checking = CheckClaims('c1', { path: 'resume.md', text: DOCUMENT })
        await waitForSession()
        await StopClaimCheck('c1')
        await checking
        expect(usage.named('claim check run')).toEqual([
            { outcome: 'stopped', from: 'button', flagged: 'unknown', origin: 'app' },
        ])
    })

    it('counts a refused check as failed', async () => {
        const usage = recordUsage()
        await expect(CheckClaims('c1', { path: 'r.md', text: ' ' }, 'tailor')).rejects.toThrow()
        expect(usage.named('claim check run')).toEqual([
            { outcome: 'failed', from: 'tailor', flagged: 'unknown', origin: 'app' },
        ])
    })
})

describe('AnswerClaimQuestions', () => {
    it('sends the answers and the journal under refs, and resolves the changes', async () => {
        const job = await makeWorkExperience({ title: 'Billing engineer' })
        const entry = await makeJournalEntry({
            workExperienceId: job.id,
            title: 'Billing migration',
        })
        ai.script.push(
            () =>
                '<journal-changes>{"changes":[{"op":"update","ref":"entry-1",' +
                '"fields":{"description":"Led five engineers."}}]}</journal-changes>',
        )
        const result = await AnswerClaimQuestions('a1', { text: DOCUMENT, answers: ANSWERS })
        expect(ai.last.sent[0]).toContain('"ref": "entry-1"')
        expect(ai.last.sent[0]).toContain('"answer": "Five."')
        expect(result?.changes).toHaveLength(1)
        expect(result?.changes[0]).toMatchObject({
            kind: 'updated',
            workExperienceId: job.id,
            owner: 'Billing engineer',
            original: { id: entry.id },
            entry: { description: 'Led five engineers.' },
        })
    })

    it('sends a change to an unknown entry back for a fix', async () => {
        ai.script.push(
            () =>
                '<journal-changes>{"changes":[{"op":"update","ref":"entry-4","fields":{}}]}' +
                '</journal-changes>',
            () => '<journal-changes>{"changes":[]}</journal-changes>',
        )
        const result = await AnswerClaimQuestions('a1', { text: DOCUMENT, answers: ANSWERS })
        expect(result?.changes).toEqual([])
        expect(ai.last.sent[1]).toContain('Change 1: There is no entry "entry-4".')
    })

    it('leaves out blank answers, and refuses when none is left', async () => {
        await expect(
            AnswerClaimQuestions('a1', {
                text: DOCUMENT,
                answers: [{ ...ANSWERS[0]!, answer: '  ' }],
            }),
        ).rejects.toThrow('Answer at least one question.')
        expect(ai.starts).toBe(0)
    })
})

/** The job reads its prompts and the journal before the session starts. */
async function waitForSession() {
    await vi.waitFor(() => expect(ai.sessions.at(-1)?.sent.length).toBeGreaterThan(0))
}
