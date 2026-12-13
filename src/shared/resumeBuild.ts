// What the renderer and main agree on for "New resume with AI" (sc-297): the setup
// form's answers, and the message the build's chat opens with. Same import rules
// as ipcContract.ts: no electron, no node, no drizzle.
import { t } from '../i18n'
import type { DocumentFile } from './documents'

/** The longest pasted job description; the chat cuts a linked listing at the same length. */
export const MAX_JOB_DESCRIPTION_LENGTH = 40_000
export const MAX_TARGET_ROLE_LENGTH = 200

export type ResumeBuildInput = {
    /** The template or resume copied; null for the default resume template (the master). */
    sourcePath: string | null
    /** The new document's name; a number is added when it is taken. */
    name: string
    /** Empty for a general resume. */
    targetRole: string
    maxPages: number
    /** The work experiences the build draws on; null for all of them. */
    experienceIds: string[] | null
    /** The application it is for: it goes in that application's folder, linked, with its listing. */
    applicationTrackerId: string | null
    /** A pasted job description, when no application gives one. */
    jobDescription: string | null
}

export type ResumeBuildResult = {
    file: DocumentFile
    /** The chat's first message, as the user sees it. */
    message: string
}

/** What the user is shown as having asked; main adds the build's instructions ahead of it. In the
 *  app's language, as it stands for the user's own words. */
export function resumeBuildMessage(
    input: Pick<ResumeBuildInput, 'targetRole' | 'maxPages'>,
    hasListing: boolean,
) {
    const role = input.targetRole.trim()
    return [
        t('shared.resumeBuild.fromJournal'),
        role && t('shared.resumeBuild.targetRole', { role }),
        t('shared.resumeBuild.maxPages', input.maxPages),
        hasListing && t('shared.resumeBuild.aimAtListing'),
    ]
        .filter(Boolean)
        .join(' ')
}
