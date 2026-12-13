// Interview transcripts, one JSON file per conversation in userData/interviews.
// An open one is how an interview comes back after leaving the page or a crash;
// a done one is history, sent to later interviews on the same item.
import {
    INTERVIEW_KINDS,
    sameInterviewTarget,
    type InterviewKind,
    type InterviewTarget,
    type SavedInterview,
} from '../../shared/ai'
import { TranscriptFolder } from './transcriptFolder'

export type InterviewTranscript = SavedInterview & {
    version: 3
    /** A new item's form has a null id until its Save gives it one. */
    target: InterviewTarget
    state: 'open' | 'done'
    startedAt: string
    updatedAt: string
    /** Refs (and SUBJECT_KEY) the user edited since the model last heard. */
    userEdits: string[]
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Transcript and item ids are both uuids. */
export const isUuid = (id: unknown): id is string => typeof id === 'string' && UUID.test(id)
export const isTranscriptId = isUuid

export function isTarget(raw: unknown): raw is InterviewTarget {
    if (typeof raw !== 'object' || raw === null) return false
    const t = raw as Partial<InterviewTarget>
    return INTERVIEW_KINDS.includes(t.kind!) && (t.id === null || isUuid(t.id))
}

function transcriptOf(raw: unknown): InterviewTranscript | null {
    if (typeof raw !== 'object' || raw === null) return null
    const t = raw as Partial<InterviewTranscript>
    // Older versions are dropped: before the first release there is no data to keep.
    if (t.version !== 3 || !isTranscriptId(t.id) || !Array.isArray(t.messages)) return null
    if (!isTarget(t.target) || (t.state !== 'open' && t.state !== 'done')) return null
    return {
        ...t,
        userEdits: Array.isArray(t.userEdits) ? t.userEdits : [],
        usage: t.usage ?? null,
    } as InterviewTranscript
}

const folder = new TranscriptFolder('interviews', isTranscriptId, transcriptOf)

/** Called once by main.ts with userData/interviews. */
export function initTranscripts(dir: string) {
    folder.init(dir)
}

/** Resolves once every write and delete queued so far has finished. */
export const transcriptsSettled = () => folder.settled()

export const writeTranscript = (transcript: InterviewTranscript) =>
    folder.write(transcript.id, transcript)

export const readTranscript = (id: string) => folder.read(id)

const newestFirst = (a: InterviewTranscript, b: InterviewTranscript) =>
    b.updatedAt.localeCompare(a.updatedAt)

/** The newest open transcript for a target. */
export async function openTranscriptFor(target: InterviewTarget) {
    const open = (await folder.all())
        .filter((t) => t.state === 'open' && sameInterviewTarget(t.target, target))
        .sort(newestFirst)
    return open[0] ?? null
}

/** A target's finished interviews, newest first. */
export async function doneTranscriptsFor(target: InterviewTarget) {
    return (await folder.all())
        .filter((t) => t.state === 'done' && sameInterviewTarget(t.target, target))
        .sort(newestFirst)
}

export const deleteTranscript = (id: string) => folder.delete(id)

/** Deletes every transcript of the given items, for items purged from the database. Returns how many went. */
export async function deleteTranscriptsFor(kind: InterviewKind, ids: ReadonlySet<string>) {
    if (ids.size === 0) return 0
    const gone = (await folder.all()).filter(
        (t) => t.target.kind === kind && t.target.id !== null && ids.has(t.target.id),
    )
    await Promise.all(gone.map((t) => deleteTranscript(t.id)))
    return gone.length
}

/** Deletes transcripts not written to in `days` days, except `keep`. Returns how many went. */
export const purgeTranscripts = (days: number, keep?: ReadonlySet<string>, now?: number) =>
    folder.purge(days, keep, now)
