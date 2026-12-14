// Checking a document's claims against the journal and the master resume (sc-295):
// what the check flags, the user's answers to its questions, and the journal
// changes it proposes from them. Same import rules as ipcContract.ts.
import type { JournalEntry } from '../models'
import type { AiUsage, InterviewEntryFields } from './ai'

export const CLAIM_VERDICTS = ['unsupported', 'overstated'] as const
export type ClaimVerdict = (typeof CLAIM_VERDICTS)[number]

/** A claim in the document that the journal and master resume don't back up. */
export type FlaggedClaim = {
    /** The claim as the document words it. */
    quote: string
    /** 1-based line of the quote in the checked text; null when it couldn't be found there. */
    line: number | null
    verdict: ClaimVerdict
    reason: string
    /** What the check asks the user so the claim could be backed up; null when nothing would. */
    question: string | null
}

export type ClaimCheckResult = {
    claims: FlaggedClaim[]
    /** How many claims the check read, flagged or not. */
    checked: number
    usage: AiUsage | null
}

/** What started a check: the panel's button, or "Tailor with AI" as its last step. */
export const CLAIM_CHECK_FROM = ['button', 'tailor'] as const
export type ClaimCheckFrom = (typeof CLAIM_CHECK_FROM)[number]

/** One question the user answered. */
export type ClaimAnswer = { quote: string; question: string; answer: string }

/** A journal entry the answers would add or rewrite; nothing is written until the user saves. */
export type ClaimJournalChange =
    | {
          kind: 'new'
          /** The job it goes under; null for an entry outside any job. */
          workExperienceId: string | null
          /** "Engineer at Acme", or null outside any job. */
          owner: string | null
          entry: InterviewEntryFields
      }
    | {
          kind: 'updated'
          workExperienceId: string | null
          owner: string | null
          original: JournalEntry
          /** The whole entry after the change. */
          entry: InterviewEntryFields
      }

export type ClaimAnswerResult = { changes: ClaimJournalChange[]; usage: AiUsage | null }

export const MAX_CLAIM_DOCUMENT_CHARS = 200_000
export const MAX_CLAIM_ANSWERS = 30
export const MAX_CLAIM_ANSWER_CHARS = 5_000
