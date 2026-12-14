// "Check claims" (sc-295): a one-shot task, apart from the chat that wrote the
// document, that reads each claim the document makes about the user and flags
// the ones the journal and master resume don't back up, with a question where
// an answer could. The user's answers go to a second run, which proposes journal
// entries from them; nothing is written here, the renderer's review saves.
// "Tailor with AI" (sc-293) runs it as its last step, through the renderer's claim check.
import { prepareAiTask } from './aiTask'
import { askParsed, AiTurns } from './aiTurns'
import { chatJournal } from './chatContext'
import { CHANGES_TAG, CLAIMS_TAG, parseChangesReply, parseClaimsReply } from './claimCheckResult'
import { fillPrompt, readPrompt } from './prompts'
import { masterResume } from './resumeChat'
import { AppError } from '../handlers/shared'
import { nowIso } from '../../db/clock'
import { USAGE_EVENTS, bucket } from '../telemetry/events'
import { track } from '../telemetry/telemetry'
import {
    MAX_CLAIM_ANSWER_CHARS,
    MAX_CLAIM_ANSWERS,
    MAX_CLAIM_DOCUMENT_CHARS,
    type ClaimAnswer,
    type ClaimAnswerResult,
    type ClaimCheckFrom,
    type ClaimCheckResult,
} from '../../shared/claimCheck'

const PROMPT_DIR = 'claim-check'
/** A small model on a long resume answers in well under this. */
const TIMEOUT_MS = 5 * 60_000

export type ClaimCheckRequest = { path: string; text: string }
export type ClaimAnswerRequest = { text: string; answers: ClaimAnswer[] }

function documentOf(text: unknown) {
    if (typeof text !== 'string' || !text.trim())
        throw new AppError('errors.ai.claimCheck.documentEmpty')
    if (text.length > MAX_CLAIM_DOCUMENT_CHARS)
        throw new AppError('errors.ai.claimCheck.documentTooLong')
    return text
}

/** The document's claims checked against the journal as it is saved now. */
export async function checkClaims(
    request: ClaimCheckRequest,
    signal?: AbortSignal,
): Promise<ClaimCheckResult> {
    const document = documentOf(request.text)
    const task = await prepareAiTask('claim-check')
    const [prompt, { text: journal }, master] = await Promise.all([
        readPrompt(PROMPT_DIR, 'check.md'),
        chatJournal(),
        masterResume(request.path),
    ])
    const turns = await AiTurns.open(task, { signal, timeoutMs: TIMEOUT_MS })
    try {
        const reply = await askParsed(
            turns,
            fillPrompt(prompt, {
                today: nowIso().slice(0, 10),
                journal,
                master: master ?? 'None.',
                document,
            }),
            CLAIMS_TAG,
            (reply) => parseClaimsReply(reply, document),
        )
        return { ...reply, usage: turns.usage }
    } finally {
        turns.close()
    }
}

/** Only the answered ones, each cut to its limit; ipc has checked the shape. */
function answersOf(answers: ClaimAnswer[]): ClaimAnswer[] {
    const answered = answers
        .slice(0, MAX_CLAIM_ANSWERS)
        .map((a) => ({
            quote: a.quote.slice(0, 1_000),
            question: a.question.slice(0, 2_000),
            answer: a.answer.trim().slice(0, MAX_CLAIM_ANSWER_CHARS),
        }))
        .filter((a) => a.answer)
    if (!answered.length) throw new AppError('errors.ai.claimCheck.noAnswers')
    return answered
}

/** Journal entries proposed from the user's answers, against the journal as it is saved now. */
export async function answerClaimQuestions(
    request: ClaimAnswerRequest,
    signal?: AbortSignal,
): Promise<ClaimAnswerResult> {
    const document = documentOf(request.text)
    const answers = answersOf(request.answers)
    const task = await prepareAiTask('claim-check')
    const [prompt, { journal, text, entries }] = await Promise.all([
        readPrompt(PROMPT_DIR, 'answers.md'),
        chatJournal(),
    ])
    const originals = new Map(entries.map((e) => [e.id, e]))
    const turns = await AiTurns.open(task, { signal, timeoutMs: TIMEOUT_MS })
    try {
        const changes = await askParsed(
            turns,
            fillPrompt(prompt, {
                today: nowIso().slice(0, 10),
                journal: text,
                document,
                answers: JSON.stringify(answers, null, 1),
            }),
            CHANGES_TAG,
            (reply) => parseChangesReply(reply, journal, originals),
        )
        return { changes, usage: turns.usage }
    } finally {
        turns.close()
    }
}

const inFlight = new Map<string, AbortController>()

/** Runs `job` under `requestId`, so Stop can end it; resolves null when stopped. */
async function stoppable<T>(
    requestId: string,
    job: (signal: AbortSignal) => Promise<T>,
): Promise<T | null> {
    const controller = new AbortController()
    inFlight.get(requestId)?.abort()
    inFlight.set(requestId, controller)
    try {
        return await job(controller.signal)
    } catch (err) {
        if (controller.signal.aborted) return null
        throw err
    } finally {
        if (inFlight.get(requestId) === controller) inFlight.delete(requestId)
    }
}

/** `from` says whether "Tailor with AI" ran it or the user's button did, for its usage event. */
export async function CheckClaims(
    requestId: string,
    request: ClaimCheckRequest,
    from: ClaimCheckFrom = 'button',
) {
    let result: ClaimCheckResult | null
    try {
        result = await stoppable(requestId, (signal) => checkClaims(request, signal))
    } catch (err) {
        track('claim check run', { outcome: 'failed', from, flagged: 'unknown' })
        throw err
    }
    const flagged = result
        ? bucket(result.claims.length, USAGE_EVENTS['claim check run'].flagged)
        : null
    track('claim check run', {
        outcome: result ? 'done' : 'stopped',
        from,
        flagged: flagged ?? 'unknown',
    })
    return result
}

export function AnswerClaimQuestions(requestId: string, request: ClaimAnswerRequest) {
    return stoppable(requestId, (signal) => answerClaimQuestions(request, signal))
}

export function StopClaimCheck(requestId: string): Promise<void> {
    inFlight.get(requestId)?.abort()
    return Promise.resolve()
}
