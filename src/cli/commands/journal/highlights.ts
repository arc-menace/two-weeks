// `journal highlights`: accomplishments and projects, on a job or outside work.
import type { JournalEntry } from '../../../models'
import {
    entryDraftOf,
    entryDraftProblem,
    entryFromDraft,
    type EntryDraft,
} from '../../../drafts/journalDraft'
import { experienceLabel, formatMonthRange } from '../../../shared/journal'
import type { Connection } from '../../connection'
import { resolveId, shortId, table } from '../../format'
import { textValue, usageError, type Command, type Output } from '../../spec'
import {
    COMMON_HELP,
    COMMON_OPTIONS,
    type Section,
    applyCommon,
    describeEntry,
    entryTypes,
    loadEntries,
    metricsValue,
    monthValue,
    resolveJob,
    sectionCommands,
    setText,
} from './shared'

type HighlightDraft = EntryDraft & { workExperienceId: string | null }

const ENTRY_HELP =
    '--type <type> (project, accomplishment, shoutout or your own; default project)\n' +
    '--title <text>  --start yyyy-mm  --end yyyy-mm\n' +
    '--metric value=label (repeatable, e.g. "40%=faster builds")\n' +
    COMMON_HELP

export const highlights: Section<JournalEntry, HighlightDraft> = {
    words: 'journal highlights',
    noun: 'highlight',
    kind: 'highlight',
    summaries: {
        add: 'Add a highlight to a job, or to "Outside work" with no job',
        edit: "Change a highlight's fields",
        delete: 'Delete a highlight',
    },
    help: ENTRY_HELP,
    addArgs: ' [jobId]',
    options: {
        type: { type: 'string' },
        title: { type: 'string' },
        start: { type: 'string' },
        end: { type: 'string' },
        metric: { type: 'string', multiple: true },
        ...COMMON_OPTIONS,
    },
    editOptions: { job: { type: 'string' } },
    editHelp: '--job <id> (move it; --job "" moves it to Outside work)',
    load: async (app) => (await loadEntries(app)).entries,
    get: (app, id) => app.call('journalEntry:get', id),
    describe: describeEntry,
    blank: async (app, [jobId]) => ({
        ...entryDraftOf(null),
        workExperienceId: jobId ? (await resolveJob(app, jobId)).id : null,
    }),
    draftOf: (e) => ({ ...entryDraftOf(e), workExperienceId: e.workExperienceId }),
    apply: async (app, draft, values) => {
        setText(draft, 'type', textValue(values, 'type'))
        setText(draft, 'title', textValue(values, 'title'))
        setText(draft, 'startMonth', monthValue(values, 'start'))
        setText(draft, 'endMonth', monthValue(values, 'end'))
        const metrics = metricsValue(values)
        if (metrics !== undefined) draft.keyMetrics = metrics
        const job = textValue(values, 'job')
        if (job !== undefined) draft.workExperienceId = job && (await resolveJob(app, job)).id
        await applyCommon(draft, values)
    },
    problem: async (app, draft) => {
        const problem = entryDraftProblem(draft)
        // The form suggests types; here they come with the error.
        if (problem && !draft.type.trim())
            return `${problem} Types: ${(await entryTypes(app)).join(', ')}`
        return problem
    },
    create: (app, draft) =>
        app.call('journalEntry:create', entryFromDraft(draft, draft.workExperienceId)),
    update: (app, entry, draft) =>
        app.call('journalEntry:update', {
            ...entryFromDraft(draft, draft.workExperienceId),
            id: entry.id,
        }),
    remove: (app, id) => app.call('journalEntry:delete', id),
}

export async function listHighlights(
    app: Connection,
    jobId: string | undefined,
    all: boolean,
): Promise<Output> {
    if (jobId && all) usageError('Give a job id or --all, not both')
    const { jobs: allJobs, entries } = await loadEntries(app)
    const job = jobId ? resolveId(allJobs, jobId, 'job', experienceLabel) : null
    const rows = all ? entries : entries.filter((e) => e.workExperienceId === (job?.id ?? null))
    const jobOf = new Map(allJobs.map((j) => [j.id, experienceLabel(j)]))
    const text = rows.length
        ? table(
              ['ID', 'TYPE', 'TITLE', 'DATES', ...(all ? ['JOB'] : [])],
              rows.map((e) => [
                  shortId(e.id),
                  e.type,
                  e.title,
                  formatMonthRange(e.startMonth, e.endMonth),
                  ...(all
                      ? [
                            e.workExperienceId
                                ? (jobOf.get(e.workExperienceId) ?? '')
                                : 'Outside work',
                        ]
                      : []),
              ]),
          )
        : job
          ? 'No highlights on this job.'
          : all
            ? 'No highlights.'
            : 'No highlights outside a job.'
    return { data: rows, text }
}

export const commands: Command[] = [
    {
        usage: 'journal highlights list [jobId]',
        summary: 'Highlights outside work, or on one job',
        help: '--all (every highlight, with its job)',
        options: { all: { type: 'boolean' } },
        run: (app, [jobId], v) => listHighlights(app, jobId, !!v.all),
    },
    ...sectionCommands(highlights),
]
