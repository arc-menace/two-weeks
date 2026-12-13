// `journal jobs`: work experience.
import type { NewWorkExperience, WorkExperience } from '../../../models'
import {
    experienceDraftOf,
    experienceDraftProblem,
    experienceFromDraft,
    type ExperienceDraft,
} from '../../../drafts/journalDraft'
import { findCompanyByName, newCompanyNamed } from '../../../shared/companyName'
import { experienceLabel, formatMonthRange } from '../../../shared/journal'
import type { Connection } from '../../connection'
import { plural, shortId } from '../../format'
import { textValue, usageError, type Command, type Output } from '../../spec'
import {
    COMMON_HELP,
    COMMON_OPTIONS,
    type Section,
    applyCommon,
    contactName,
    describeEntry,
    loadJobs,
    monthValue,
    resolveJob,
    sectionCommands,
    setText,
} from './shared'

type JobDraft = ExperienceDraft & {
    /** Typed company name, matched or created on save; undefined keeps the pick. */
    companyName?: string | null
}

/** As the picker does: an existing company by name, else a new one made in the job's own write. */
async function jobWrite(app: Connection, draft: JobDraft): Promise<NewWorkExperience> {
    if (draft.companyName === undefined) return experienceFromDraft(draft)
    if (draft.companyName === null) return experienceFromDraft({ ...draft, companyId: null })
    const existing = findCompanyByName(await app.call('company:getAll'), draft.companyName)
    if (existing) return experienceFromDraft({ ...draft, companyId: existing.id })
    const newCompany = newCompanyNamed(draft.companyName)
    return { ...experienceFromDraft({ ...draft, companyId: null }), newCompany }
}

function jobCascade(job: WorkExperience) {
    const parts = [
        job.entries.length && `its ${plural(job.entries.length, 'highlight')}`,
        job.references.length && `its ${plural(job.references.length, 'reference')}`,
    ].filter(Boolean)
    return parts.length ? parts.join(' and ') : null
}

export const jobs: Section<WorkExperience, JobDraft> = {
    words: 'journal jobs',
    noun: 'job',
    kind: 'job',
    summaries: {
        add: 'Add a job to work experience',
        edit: "Change a job's fields",
        delete: 'Delete a job with its highlights and references',
    },
    list: {
        summary: 'Work experience, current first',
        empty: 'No work experience.',
        columns: ['TITLE', 'COMPANY', 'DATES', 'HIGHLIGHTS', 'REFS'],
        cells: (j) => [
            j.title,
            j.company?.name ?? '',
            formatMonthRange(j.startMonth, j.endMonth, true),
            String(j.entries.length),
            String(j.references.length),
        ],
    },
    help:
        '--title <text>  --company <name> (matched by name, else created)\n' +
        '--start yyyy-mm  --end yyyy-mm | --current\n' +
        COMMON_HELP,
    options: {
        title: { type: 'string' },
        company: { type: 'string' },
        start: { type: 'string' },
        end: { type: 'string' },
        current: { type: 'boolean' },
        ...COMMON_OPTIONS,
    },
    load: loadJobs,
    get: (app, id) => app.call('workExperience:get', id),
    describe: experienceLabel,
    blank: () => experienceDraftOf(null),
    draftOf: experienceDraftOf,
    apply: async (_app, draft, values) => {
        setText(draft, 'title', textValue(values, 'title'))
        const company = textValue(values, 'company')
        if (company !== undefined) draft.companyName = company
        setText(draft, 'startMonth', monthValue(values, 'start'))
        const end = monthValue(values, 'end')
        if (values.current && end) usageError('Give --current or --end, not both')
        if (values.current) {
            draft.current = true
            draft.endMonth = ''
        }
        if (end !== undefined) {
            draft.endMonth = end ?? ''
            if (end) draft.current = false
        }
        await applyCommon(draft, values)
    },
    problem: (_app, draft) => experienceDraftProblem(draft),
    create: async (app, draft) => app.call('workExperience:create', await jobWrite(app, draft)),
    update: async (app, job, draft) =>
        app.call('workExperience:update', { ...(await jobWrite(app, draft)), id: job.id }),
    remove: (app, id) => app.call('workExperience:delete', id),
    cascade: jobCascade,
}

export async function showJob(app: Connection, id: string): Promise<Output> {
    const job = await resolveJob(app, id)
    const lines = [
        experienceLabel(job),
        formatMonthRange(job.startMonth, job.endMonth, true),
        `id        ${job.id}`,
    ]
    if (job.tags.length) lines.push(`tags      ${job.tags.join(', ')}`)
    if (job.description) lines.push('', job.description)
    lines.push('', 'Highlights')
    if (!job.entries.length) lines.push('  None')
    for (const e of job.entries) {
        const dates = formatMonthRange(e.startMonth, e.endMonth)
        lines.push(`  ${shortId(e.id)}  ${describeEntry(e)}${dates ? `  (${dates})` : ''}`)
    }
    lines.push('', 'References')
    if (!job.references.length) lines.push('  None')
    for (const r of job.references) {
        const relationship = r.relationship ? ` — ${r.relationship}` : ''
        lines.push(`  ${shortId(r.id)}  ${contactName(r.contact)}${relationship}`)
    }
    return { data: job, text: lines.join('\n') }
}

export const commands: Command[] = [
    ...sectionCommands(jobs),
    {
        usage: 'journal jobs show <id>',
        summary: 'One job with its highlights and references',
        run: (app, [id]) => showJob(app, id!),
    },
]
