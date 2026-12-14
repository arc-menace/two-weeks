import { getDb, writeTransaction } from '../../db'
import { NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapApplicationQuestion } from '../../db/mappers'
import type { ApplicationQuestion, NewApplicationQuestion } from '../../models'
import {
    isValidCharacterLimit,
    MAX_ANSWER_LENGTH,
    MAX_CHARACTER_LIMIT,
    MAX_QUESTION_LENGTH,
} from '../../shared/applicationQuestion'
import {
    AppError,
    assertLive,
    deleteOwned,
    restoreOwned,
    requireText,
    updateNotDeletedOrThrow,
} from './shared'
import { nowIso } from '../../db/clock'
import { yesNo } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

type QuestionFields = Pick<
    ApplicationQuestion,
    'question' | 'answer' | 'characterLimit' | 'blockOverLimit'
>

function columns(input: Partial<QuestionFields> & Pick<QuestionFields, 'question'>) {
    const question = requireText(input.question, 'question')
    if (question.length > MAX_QUESTION_LENGTH)
        throw new AppError('errors.data.applicationQuestionHandler.questionTooLong')
    const answer = input.answer ?? ''
    // Not trimmed: spaces and line breaks count against the limit like any other character.
    if (typeof answer !== 'string') throw new AppError('errors.data.shared.notText.answer')
    if (answer.length > MAX_ANSWER_LENGTH)
        throw new AppError('errors.data.applicationQuestionHandler.answerTooLong')
    const limit = input.characterLimit ?? null
    if (limit !== null && !isValidCharacterLimit(limit)) {
        throw new AppError('errors.data.applicationQuestionHandler.limitOutOfRange', {
            limit: String(limit),
            max: MAX_CHARACTER_LIMIT,
        })
    }
    const block = input.blockOverLimit ?? false
    if (typeof block !== 'boolean')
        throw new AppError('errors.data.applicationQuestionHandler.blockNotBoolean')

    return { question, answer, characterLimit: limit, blockOverLimit: block }
}

/** A live question with the application it is on; null when either is gone. */
export async function GetApplicationQuestion(id: string) {
    const row = await getDb().query.applicationQuestionTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: { applicationTracker: { columns: { objectDeleted: true } } },
    })
    if (!row || row.applicationTracker.objectDeleted !== null) return null
    return { question: mapApplicationQuestion(row), trackerId: row.applicationTrackerId }
}

export async function CreateApplicationQuestion(input: NewApplicationQuestion) {
    const values = columns(input)
    const id = await writeTransaction(async (tx) => {
        await assertLive(
            tx,
            schema.applicationTrackerTable,
            input.applicationTrackerId,
            'applicationTracker',
        )
        const [row] = await tx
            .insert(schema.applicationQuestionTable)
            .values({ ...values, applicationTrackerId: input.applicationTrackerId })
            .returning()
        if (!row) throw new Error('applicationQuestion insert returned no row')
        return row.id
    })
    track('question added', { answered: yesNo(values.answer.trim()) })
    return id
}

// The tracker is not re-pointed: a question stays on the application it was asked on.
export async function UpdateApplicationQuestion(input: ApplicationQuestion) {
    return writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            schema.applicationQuestionTable,
            input.id,
            { ...columns(input), objectUpdated: nowIso() },
            'applicationQuestion',
            mapApplicationQuestion,
        ),
    )
}

export async function DeleteApplicationQuestion(id: string) {
    return deleteOwned(schema.applicationQuestionTable, id)
}

export async function RestoreApplicationQuestion(id: string) {
    return restoreOwned(schema.applicationQuestionTable, id, 'applicationQuestion')
}
