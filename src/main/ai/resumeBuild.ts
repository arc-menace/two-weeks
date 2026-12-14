// "New resume with AI" on the Resumes page (sc-297). The document is made first,
// copied from a template like any new document, and the build is the resume chat's
// first turn on it: the renderer opens the tab and sends the message this returns.
// What the setup form asked waits here, by the new document's id, until that chat
// starts, so the chat's IPC stays as it is. The page limit goes into the copy as
// `max-pages` (sc-689), so the preview, the checks and the chat all read the same one.
import { withFrontMatterEntries } from '../../shared/documents'
import { DEFAULT_COPY_FOLDER } from '../../shared/documentStarters'
import {
    MAX_JOB_DESCRIPTION_LENGTH,
    MAX_TARGET_ROLE_LENGTH,
    resumeBuildMessage,
    type ResumeBuildInput,
    type ResumeBuildResult,
} from '../../shared/resumeBuild'
import { MAX_PAGES_KEY, isValidPageLimit } from '../../shared/resumeValidation'
import { CopyDocumentInto, DefaultTemplatePath } from '../documents/documentTemplates'
import { copyIntoApplication } from '../handlers/applicationDocumentHandler'
import { GetApplicationTracker } from '../handlers/applicationTrackerHandler'
import { AppError } from '../handlers/shared'
import type { MessageKey } from '../../i18n'
import { USAGE_EVENTS, bucket, type UsageProps } from '../telemetry/events'
import { track } from '../telemetry/telemetry'
import { journalText, listingText } from './chatContext'
import { fillPrompt, readPrompt } from './prompts'

type Build = Omit<ResumeBuildInput, 'name' | 'sourcePath'> & { source: string }

type BuildUsage = UsageProps<'ai resume build'>
/** Where the build's job description came from, for its usage event. */
export type BuildJob = BuildUsage['job']

/** Builds whose chat hasn't started, by document id. */
const pending = new Map<string, Build>()

function text(value: unknown, max: number, tooLong: MessageKey) {
    if (typeof value !== 'string') return ''
    if (value.length > max) throw new AppError(tooLong)
    return value.trim()
}

function checkInput(raw: ResumeBuildInput): ResumeBuildInput {
    const name = text(raw.name, 200, 'errors.ai.resumeBuild.nameTooLong')
    if (!name) throw new AppError('errors.ai.resumeBuild.nameRequired')
    if (!isValidPageLimit(raw.maxPages)) throw new AppError('errors.ai.resumeBuild.pageLimit')
    const ids = Array.isArray(raw.experienceIds)
        ? raw.experienceIds.filter((id): id is string => typeof id === 'string')
        : null
    return {
        sourcePath: typeof raw.sourcePath === 'string' && raw.sourcePath ? raw.sourcePath : null,
        name,
        targetRole: text(
            raw.targetRole,
            MAX_TARGET_ROLE_LENGTH,
            'errors.ai.resumeBuild.targetRoleTooLong',
        ),
        maxPages: raw.maxPages,
        experienceIds: ids,
        applicationTrackerId:
            typeof raw.applicationTrackerId === 'string' && raw.applicationTrackerId
                ? raw.applicationTrackerId
                : null,
        jobDescription:
            text(
                raw.jobDescription,
                MAX_JOB_DESCRIPTION_LENGTH,
                'errors.ai.resumeBuild.jobDescriptionTooLong',
            ) || null,
    }
}

/** Copies the template into a new resume and keeps the form's answers for its chat's first turn. */
export async function CreateResumeBuild(raw: ResumeBuildInput): Promise<ResumeBuildResult> {
    const input = checkInput(raw)
    // Always written, even when it matches Settings: the copy was built to this limit.
    // The whole entry is replaced, so a source's multi-line `max-pages` can't keep it out.
    const withLimit = (content: string) =>
        withFrontMatterEntries(content, [[MAX_PAGES_KEY, [`${MAX_PAGES_KEY}: ${input.maxPages}`]]])
    const source = input.sourcePath ?? (await DefaultTemplatePath('resume'))
    const trackerId = input.applicationTrackerId
    const tracker = trackerId ? await GetApplicationTracker(trackerId) : null
    if (trackerId && !tracker) throw new AppError('errors.ai.resumeBuild.applicationGone')
    const file = tracker
        ? await copyIntoApplication(
              {
                  applicationTrackerId: tracker.id,
                  kind: 'resume',
                  name: input.name,
                  sourcePath: source,
              },
              withLimit,
          )
        : await CopyDocumentInto(source, 'resume', DEFAULT_COPY_FOLDER, input.name, withLimit)
    track('document created', { kind: 'resume', source: 'ai-build' })
    // The build aims the new resume at the application's job, so its link counts as AI tailoring.
    if (tracker) track('document linked', { kind: 'resume', how: 'tailor_ai' })
    pending.set(file.id!, {
        targetRole: input.targetRole,
        maxPages: input.maxPages,
        experienceIds: input.experienceIds,
        applicationTrackerId: input.applicationTrackerId,
        jobDescription: input.jobDescription,
        source,
    })
    const hasListing = !!input.jobDescription || !!tracker
    return { file, message: resumeBuildMessage(input, hasListing) }
}

/** The answers' parts of the chat's first turn: the journal, the listing and the build's instructions. */
export type BuildTurn = { journal: string; listing: string | null; prompt: string; job: BuildJob }

/**
 * The build waiting on the document, for the first turn of its chat; null when there is
 * none. Taken once, so a later chat on the same document is an ordinary one.
 */
export async function takeResumeBuild(documentId: string | null): Promise<BuildTurn | null> {
    const build = documentId ? pending.get(documentId) : undefined
    if (!build || !documentId) return null
    const [template, journal, listing] = await Promise.all([
        readPrompt('resume-build', 'build.md'),
        journalText(build.experienceIds),
        listingOf(build),
    ])
    pending.delete(documentId)
    const pages = `${build.maxPages} ${build.maxPages === 1 ? 'page' : 'pages'}`
    return {
        journal,
        listing,
        job: build.jobDescription ? 'pasted' : build.applicationTrackerId ? 'application' : 'none',
        prompt: fillPrompt(template, {
            source: build.source,
            targetRole:
                build.targetRole || 'None given: build a general resume from their strongest work.',
            maxPages: pages,
            experiences: build.experienceIds
                ? 'The journal holds only the jobs the user picked for this resume; they left the others out on purpose.'
                : 'The journal holds all of their jobs; pick what serves the role.',
            listing: listing
                ? 'Aim it at the job listing above.'
                : 'There is no job listing; aim it at the target role.',
        }),
    }
}

async function listingOf(build: Build) {
    if (build.jobDescription) return `Description:\n\n${build.jobDescription}`
    if (!build.applicationTrackerId) return null
    const tracker = await GetApplicationTracker(build.applicationTrackerId)
    return tracker ? listingText(tracker.jobListing) : null
}

/**
 * How a build's first chat turn ended. `pages` is the built resume's, when the check after
 * its edits rendered it; otherwise `unknown` rather than a guess.
 */
export function trackResumeBuild(
    outcome: BuildUsage['outcome'],
    job: BuildJob,
    pages: number | null,
) {
    const range = pages === null ? null : bucket(pages, USAGE_EVENTS['ai resume build'].pages)
    track('ai resume build', { outcome, job, pages: range ?? 'unknown' })
}

/** For tests: forgets every build. */
export function resetResumeBuilds() {
    pending.clear()
}
