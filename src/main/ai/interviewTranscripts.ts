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

/** Each open transcript's target by id, so a lookup reads its own target's files, not the folder. */
type OpenIndex = { targets: Promise<Map<string, InterviewTarget>> | null }

const isOpen = (t: InterviewTranscript) => t.state === 'open'

const createOpenIndex = (): OpenIndex => ({ targets: null })

let index = createOpenIndex()

/** Called once by main.ts with userData/interviews. */
export function initTranscripts(dir: string) {
    folder.init(dir)
    index = createOpenIndex()
}

/** Read from the folder once; lookups that arrive during the read share it. */
function openTargets() {
    const current = index
    if (!current.targets) {
        const reading = folder
            .all()
            .then((all) => new Map(all.filter(isOpen).map((t) => [t.id, t.target])))
        current.targets = reading
        // A failed read is tried again by the next lookup.
        reading.catch(() => current.targets === reading && (current.targets = null))
    }
    return current.targets
}

/** Puts a write or delete in the index too, after any read of the folder still under way. */
function indexed(id: string, target: InterviewTarget | null, change: Promise<void>) {
    const current = index
    void current.targets
        ?.then((open) => (target ? open.set(id, target) : open.delete(id)))
        .catch(() => {})
    // The file is then not what the index was told, so the next lookup rereads the folder.
    change.catch(() => (current.targets = null))
    return change
}

/** Resolves once every write and delete queued so far has finished. */
export const transcriptsSettled = () => folder.settled()

export const writeTranscript = (transcript: InterviewTranscript) =>
    indexed(
        transcript.id,
        isOpen(transcript) ? transcript.target : null,
        folder.write(transcript.id, transcript),
    )

export const readTranscript = (id: string) => folder.read(id)

const newestFirst = (a: InterviewTranscript, b: InterviewTranscript) =>
    b.updatedAt.localeCompare(a.updatedAt)

/** The newest open transcript for a target. */
export async function openTranscriptFor(target: InterviewTarget) {
    const ids = [...(await openTargets())]
        .filter(([, of]) => sameInterviewTarget(of, target))
        .map(([id]) => id)
    const open = (await Promise.all(ids.map(readTranscript)))
        // The file decides: the index may still name one whose file is gone.
        .filter((t) => t !== null)
        .filter((t) => isOpen(t) && sameInterviewTarget(t.target, target))
        .sort(newestFirst)
    return open[0] ?? null
}

/** A target's finished interviews, newest first. */
export async function doneTranscriptsFor(target: InterviewTarget) {
    return (await folder.all())
        .filter((t) => t.state === 'done' && sameInterviewTarget(t.target, target))
        .sort(newestFirst)
}

export const deleteTranscript = (id: string) => indexed(id, null, folder.delete(id))

/** The ids of every transcript of the given items, of one kind or any. */
export async function transcriptIdsFor(itemIds: ReadonlySet<string>, kind?: InterviewKind) {
    if (itemIds.size === 0) return []
    return (await folder.all())
        .filter(({ target }) => target.id !== null && itemIds.has(target.id))
        .filter(({ target }) => !kind || target.kind === kind)
        .map((t) => t.id)
}

/** Deletes every transcript of the given items, for items purged from the database. Returns how many went. */
export async function deleteTranscriptsFor(kind: InterviewKind, ids: ReadonlySet<string>) {
    const gone = await transcriptIdsFor(ids, kind)
    await Promise.all(gone.map(deleteTranscript))
    return gone.length
}

/** Deletes transcripts not written to in `days` days, except `keep`. Returns how many went. */
export function purgeTranscripts(days: number, keep?: ReadonlySet<string>, now?: number) {
    const current = index
    // The purge deletes in the folder itself, so the next lookup rereads it.
    return folder.purge(days, keep, now).finally(() => (current.targets = null))
}
