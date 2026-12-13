// "Import from resume" on the Journal page (sc-327): one AI session reads the
// resume's text and merges it into the journal as it is saved now. Nothing is
// written here; the dialog's review step picks what to keep and saves it through
// the usual channels.
import { prepareAiTask } from './aiTask'
import { askParsed, AiTurns } from './aiTurns'
import { fillPrompt, readPrompt } from './prompts'
import { parseResumeReply, RESUME_TAG } from './resumeImportResult'
import { resumeJournalOf } from './resumeImportJournal'
import { GetAllAwards } from '../handlers/awardHandler'
import { GetAllCertifications } from '../handlers/certificationHandler'
import { GetAllEducation } from '../handlers/educationHandler'
import { AppError } from '../handlers/shared'
import { GetAllWorkExperiences } from '../handlers/workExperienceHandler'
import { GetStandaloneJournalEntries } from '../handlers/journalEntryHandler'
import { monthOf } from '../../shared/journal'
import { MAX_RESUME_CHARS, type ResumeImportProposal } from '../../shared/resumeImport'
import { nowDate } from '../../db/clock'

const PROMPT_DIR = 'resume-import'
/** A long resume's block is a lot of output; a large model can take minutes. */
const TIMEOUT_MS = 10 * 60_000

const inFlight = new Map<string, AbortController>()

/** Resolves null when stopped. `requestId` is a uuid the renderer picks so it can stop it. */
export async function ReadResumeWithAi(
    requestId: string,
    text: string,
): Promise<ResumeImportProposal | null> {
    if (typeof text !== 'string' || !text.trim())
        throw new AppError('errors.ai.resumeImport.noText')
    if (text.length > MAX_RESUME_CHARS) throw new AppError('errors.ai.resumeImport.tooLong')
    const task = await prepareAiTask('resume-import')
    const [request, experiences, standaloneEntries, education, certifications, awards] =
        await Promise.all([
            readPrompt(PROMPT_DIR, 'request.md'),
            GetAllWorkExperiences(),
            GetStandaloneJournalEntries(),
            GetAllEducation(),
            GetAllCertifications(),
            GetAllAwards(),
        ])
    const journal = resumeJournalOf(
        task.user,
        experiences,
        standaloneEntries,
        education,
        certifications,
        awards,
    )

    const controller = new AbortController()
    inFlight.get(requestId)?.abort()
    inFlight.set(requestId, controller)
    let turns: AiTurns | null = null
    try {
        turns = await AiTurns.open(task, { signal: controller.signal, timeoutMs: TIMEOUT_MS })
        const reply = await askParsed(
            turns,
            fillPrompt(request, {
                today: monthOf(nowDate()),
                journal: journal.prompt,
                resume: text,
            }),
            RESUME_TAG,
            (reply) => parseResumeReply(reply, journal),
        )
        return { ...reply, usage: turns.usage }
    } catch (err) {
        if (controller.signal.aborted) return null
        throw err
    } finally {
        turns?.close()
        if (inFlight.get(requestId) === controller) inFlight.delete(requestId)
    }
}

export function StopResumeRead(requestId: string): Promise<void> {
    inFlight.get(requestId)?.abort()
    return Promise.resolve()
}
