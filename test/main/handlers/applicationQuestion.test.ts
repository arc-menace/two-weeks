// An application's form questions (sc-429). Soft delete, restore and payload
// columns are covered for every entity in lifecycle.test.ts.
import { afterEach, describe, expect, it } from 'vitest'
import {
    CreateApplicationQuestion,
    DeleteApplicationQuestion,
    GetApplicationQuestion,
    RestoreApplicationQuestion,
    UpdateApplicationQuestion,
} from '../../../src/main/handlers/applicationQuestionHandler'
import {
    DeleteApplicationTracker,
    GetApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { AppError } from '../../../src/main/handlers/shared'
import type { ApplicationQuestion } from '../../../src/models'
import { MAX_ANSWER_LENGTH, MAX_QUESTION_LENGTH } from '../../../src/shared/applicationQuestion'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationQuestion,
    makeApplicationTracker,
} from '../helpers/factories'
import { recordUsage } from '../helpers/usage'

setupTestDb()

async function saved(id: string): Promise<ApplicationQuestion> {
    const found = await GetApplicationQuestion(id)
    if (!found) throw new Error('question not found')
    return found.question
}

describe('CreateApplicationQuestion', () => {
    it('starts with no answer and the limit off', async () => {
        const tracker = await makeApplicationTracker()
        const id = await CreateApplicationQuestion({
            applicationTrackerId: tracker.id,
            question: ' Why us? ',
        })
        expect(await saved(id)).toMatchObject({
            question: 'Why us?',
            answer: '',
            characterLimit: null,
            blockOverLimit: false,
        })
    })

    it('keeps the answer as typed, spaces and line breaks included, since they count', async () => {
        const tracker = await makeApplicationTracker()
        const answer = '  First line.\n\nSecond line.  \n'
        const id = await CreateApplicationQuestion({
            applicationTrackerId: tracker.id,
            question: 'Tell us about yourself',
            answer,
            characterLimit: 500,
            blockOverLimit: true,
        })
        expect(await saved(id)).toMatchObject({ answer, characterLimit: 500, blockOverLimit: true })
    })

    it('reads questions back on their tracker, oldest first', async () => {
        const tracker = await makeApplicationTracker()
        await makeApplicationQuestion({
            applicationTrackerId: tracker.id,
            question: 'Second',
            objectCreated: '2026-02-01T00:00:00.000Z',
        })
        await makeApplicationQuestion({
            applicationTrackerId: tracker.id,
            question: 'First',
            objectCreated: '2026-01-01T00:00:00.000Z',
        })
        await makeApplicationQuestion({
            applicationTrackerId: tracker.id,
            question: 'Deleted',
            objectDeleted: isoDaysFromNow(-1),
        })
        const read = await GetApplicationTracker(tracker.id)
        expect(read?.questions.map((q) => q.question)).toEqual(['First', 'Second'])
    })

    it('refuses a deleted application', async () => {
        const tracker = await makeApplicationTracker({ objectDeleted: isoDaysFromNow(-1) })
        await expect(
            CreateApplicationQuestion({ applicationTrackerId: tracker.id, question: 'Why us?' }),
        ).rejects.toThrow(AppError)
    })
})

// The same rules guard create and update, so each case runs through both.
describe.each([
    [
        'create',
        async (fields: Partial<ApplicationQuestion>) => {
            const tracker = await makeApplicationTracker()
            return CreateApplicationQuestion({
                applicationTrackerId: tracker.id,
                question: 'Why us?',
                ...fields,
            })
        },
    ],
    [
        'update',
        async (fields: Partial<ApplicationQuestion>) => {
            const row = await makeApplicationQuestion()
            return UpdateApplicationQuestion({ ...(await saved(row.id)), ...fields })
        },
    ],
])('%s validation', (_label, write) => {
    it.each([
        ['a blank question', { question: '   ' }, 'question is required'],
        ['a question too long', { question: 'x'.repeat(MAX_QUESTION_LENGTH + 1) }, 'too long'],
        ['an answer too long', { answer: 'x'.repeat(MAX_ANSWER_LENGTH + 1) }, 'too long'],
        ['a limit of 0', { characterLimit: 0 }, 'not a whole number'],
        ['a limit past the most', { characterLimit: 50_001 }, 'not a whole number'],
        ['a fractional limit', { characterLimit: 1.5 }, 'not a whole number'],
        [
            'a block flag that is not a boolean',
            { blockOverLimit: 'yes' as unknown as boolean },
            'true or false',
        ],
    ])('refuses %s', async (_case, fields, message) => {
        await expect(write(fields)).rejects.toThrow(message)
    })

    it('accepts the limit at its bounds', async () => {
        await expect(write({ characterLimit: 1 })).resolves.toBeTruthy()
        await expect(write({ characterLimit: 50_000 })).resolves.toBeTruthy()
    })
})

describe('UpdateApplicationQuestion', () => {
    it('writes every field and turns the limit back off', async () => {
        const row = await makeApplicationQuestion({ characterLimit: 200, blockOverLimit: true })
        const updated = await UpdateApplicationQuestion({
            ...(await saved(row.id)),
            question: 'Why this team?',
            answer: 'Because.',
            characterLimit: null,
            blockOverLimit: false,
        })
        expect(updated).toMatchObject({
            question: 'Why this team?',
            answer: 'Because.',
            characterLimit: null,
            blockOverLimit: false,
        })
        expect(updated.objectUpdated).toBeInstanceOf(Date)
    })
})

describe('GetApplicationQuestion', () => {
    it('names the application the question is on', async () => {
        const row = await makeApplicationQuestion()
        expect((await GetApplicationQuestion(row.id))?.trackerId).toBe(row.applicationTrackerId)
    })

    it('reads nothing for a deleted question, or one whose application was deleted', async () => {
        const gone = await makeApplicationQuestion()
        await DeleteApplicationQuestion(gone.id)
        const orphan = await makeApplicationQuestion()
        await DeleteApplicationTracker(orphan.applicationTrackerId)
        expect(await GetApplicationQuestion(gone.id)).toBeNull()
        expect(await GetApplicationQuestion(orphan.id)).toBeNull()
    })

    it('reads a question again once it is restored', async () => {
        const row = await makeApplicationQuestion()
        await DeleteApplicationQuestion(row.id)
        await RestoreApplicationQuestion(row.id)
        expect(await GetApplicationQuestion(row.id)).not.toBeNull()
    })
})

describe('question added usage', () => {
    afterEach(() => initTelemetry({ crash: null, usage: null }))

    it('reports whether the question came with an answer, and not the text of either', async () => {
        const usage = recordUsage()
        const { id: applicationTrackerId } = await makeApplicationTracker()
        await CreateApplicationQuestion({
            applicationTrackerId,
            question: 'Why us?',
            answer: 'Yes.',
        })
        await CreateApplicationQuestion({ applicationTrackerId, question: 'Why?', answer: '  ' })
        await CreateApplicationQuestion({ applicationTrackerId, question: 'When?' })
        expect(usage.named('question added')).toEqual([
            { answered: 'yes', origin: 'app' },
            { answered: 'no', origin: 'app' },
            { answered: 'no', origin: 'app' },
        ])
    })
})
