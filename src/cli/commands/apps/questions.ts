// `apps questions`: the application form's questions and answers.
import type { ApplicationQuestion } from '../../../models'
import { countAgainstLimit } from '../../../shared/applicationQuestion'
import type { Connection } from '../../connection'
import { resolveId, shortId } from '../../format'
import { describeTracker, resolveTracker } from '../../lookup'
import {
    flagPair,
    intValue,
    readText,
    textValue,
    undoLine,
    usageError,
    type Command,
    type Options,
    type Output,
    type Values,
} from '../../spec'

/** The answer as given, never trimmed: whitespace counts against the limit (handler rule). */
async function answerValue(values: Values): Promise<string | undefined> {
    if (values.answer !== undefined && values['answer-file'] !== undefined)
        usageError('Give --answer or --answer-file, not both')
    const file = values['answer-file']
    if (file !== undefined) {
        if (typeof file !== 'string' || !file.trim())
            usageError('--answer-file takes a file path, or - for stdin')
        // A file's final line break is the file's, not the answer's.
        return (await readText(file)).replace(/\r?\n$/, '')
    }
    const answer = values.answer
    if (answer !== undefined && typeof answer !== 'string') usageError('--answer takes a value')
    return answer
}

const QUESTION_OPTIONS: Options = {
    answer: { type: 'string' },
    'answer-file': { type: 'string' },
    limit: { type: 'string' },
    block: { type: 'boolean' },
    'no-block': { type: 'boolean' },
}

function questionFields(values: Values) {
    return {
        characterLimit: intValue(values, 'limit'),
        blockOverLimit: flagPair(values, 'block', 'no-block'),
    }
}

const questionLabel = (q: Pick<ApplicationQuestion, 'question' | 'answer' | 'characterLimit'>) =>
    `"${q.question}" (${countAgainstLimit(q.answer, q.characterLimit)})`

export async function addQuestion(
    app: Connection,
    id: string,
    question: string,
    values: Values,
): Promise<Output> {
    const answer = await answerValue(values)
    const { characterLimit, blockOverLimit } = questionFields(values)
    const tracker = await resolveTracker(app, id)
    const newId = await app.call('applicationQuestion:create', {
        applicationTrackerId: tracker.id,
        question: question.trim(),
        answer,
        characterLimit: characterLimit ?? null,
        blockOverLimit,
    })
    const created = (await app.call('applicationTracker:get', tracker.id))?.questions.find(
        (q) => q.id === newId,
    )
    return {
        data: created ?? { id: newId },
        text: `Added ${shortId(newId)}  ${created ? questionLabel(created) : question.trim()} to ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

async function resolveQuestion(app: Connection, id: string, given: string) {
    const tracker = await resolveTracker(app, id)
    const question = resolveId(tracker.questions, given, 'question', (q) => q.question)
    return { tracker, question }
}

export async function editQuestion(
    app: Connection,
    id: string,
    given: string,
    values: Values,
): Promise<Output> {
    const text = textValue(values, 'question')
    const answer = await answerValue(values)
    const { characterLimit, blockOverLimit } = questionFields(values)
    if (
        text === undefined &&
        answer === undefined &&
        characterLimit === undefined &&
        blockOverLimit === undefined
    )
        usageError('Nothing to change. Give --question, --answer, --answer-file, --limit, --block')
    const { question } = await resolveQuestion(app, id, given)
    const updated = await app.call('applicationQuestion:update', {
        ...question,
        // An empty question goes to the handler, which says why it can't be saved.
        question: text === undefined ? question.question : (text ?? ''),
        answer: answer ?? question.answer,
        characterLimit: characterLimit === undefined ? question.characterLimit : characterLimit,
        blockOverLimit: blockOverLimit ?? question.blockOverLimit,
    })
    return { data: updated, text: `Updated ${shortId(question.id)}  ${questionLabel(updated)}` }
}

export async function deleteQuestion(app: Connection, id: string, given: string): Promise<Output> {
    const { question } = await resolveQuestion(app, id, given)
    const deleted = await app.call('applicationQuestion:delete', question.id)
    const undo = undoLine('question', question.id)
    return {
        data: { id: question.id, deleted, restore: undo.restore },
        text: `Deleted ${shortId(question.id)}  ${questionLabel(question)}\n${undo.text}`,
    }
}

export const commands: Command[] = [
    {
        usage: 'apps questions add <id> <question>',
        summary: "Add a question from the application's form",
        help: '--answer <text> | --answer-file <path|->  --limit <characters>  --block | --no-block',
        options: QUESTION_OPTIONS,
        run: (app, [id, question], v) => addQuestion(app, id!, question!, v),
    },
    {
        usage: 'apps questions edit <id> <questionId>',
        summary: 'Change a question, its answer or its limit',
        help:
            '--question <text>  --answer <text> | --answer-file <path|->\n' +
            '--limit <characters> ("" turns it off)  --block | --no-block (stop typing at the limit)',
        options: { ...QUESTION_OPTIONS, question: { type: 'string' } },
        run: (app, [id, question], v) => editQuestion(app, id!, question!, v),
    },
    {
        usage: 'apps questions delete <id> <questionId>',
        summary: 'Delete a question',
        run: (app, [id, question]) => deleteQuestion(app, id!, question!),
    },
]
