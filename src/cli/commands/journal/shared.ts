// `journal`: the flag parsing, reads and section builder its subcommand groups share. Forms go
// through the window's drafts, so a save passes the Save button's checks.
import type { Contact, JournalEntry, KeyMetric, ProfileLink } from '../../../models'
import {
    compareWorkExperiences,
    experienceLabel,
    isValidMonth,
    journalEntryTypePresets,
} from '../../../shared/journal'
import { CliError, type Connection } from '../../connection'
import { resolveId, shortId, table } from '../../format'
import {
    listValue,
    requireYes,
    textFileValue,
    textValue,
    undoLine,
    usageError,
    YES,
    type Command,
    type Options,
    type Output,
    type Values,
} from '../../spec'
import type { RestoreKind } from '../restore'

// Flag parsing shared by the sections.

/** `yyyy-mm`, null for an empty value. */
export function monthValue(values: Values, name: string): string | null | undefined {
    const text = textValue(values, name)
    if (text == null) return text
    if (!isValidMonth(text)) usageError(`--${name} must be a month: yyyy-mm`)
    return text
}

/** `--description <text>` or `--description-file <path|->`, null for an empty value. */
export async function descriptionValue(values: Values) {
    if (values.description !== undefined && values['description-file'] !== undefined)
        usageError('Give --description or --description-file, not both')
    if (values['description-file'] !== undefined) return textFileValue(values, 'description-file')
    return textValue(values, 'description')
}

/** Repeatable `left=right` pairs; [] for one empty value. Undefined when not given. */
function pairValues(
    values: Values,
    name: string,
    example: string,
): { left: string | null; right: string }[] | undefined {
    const raw = values[name]
    if (raw === undefined) return undefined
    const all = (Array.isArray(raw) ? raw : [raw]).map(String)
    if (all.length === 1 && !all[0]!.trim()) return []
    return all.map((pair) => {
        const at = pair.indexOf('=')
        if (at === -1) return { left: null, right: pair.trim() }
        if (!pair.slice(at + 1).trim()) usageError(`--${name} takes ${example}`)
        return { left: pair.slice(0, at).trim(), right: pair.slice(at + 1).trim() }
    })
}

export function metricsValue(values: Values): KeyMetric[] | undefined {
    const pairs = pairValues(values, 'metric', 'value=label, e.g. "40%=faster builds"')
    return pairs?.map(({ left, right }) => {
        if (left === null) usageError('--metric takes value=label, e.g. "40%=faster builds"')
        return { value: left, label: right }
    })
}

export function linksValue(values: Values): ProfileLink[] | undefined {
    return pairValues(values, 'link', 'label=url or a url')?.map(({ left, right }) => ({
        label: left ?? '',
        url: right,
    }))
}

/** Draft text fields are '' for none, as the form's inputs hold them. */
export function setText<D>(draft: D, key: keyof D, value: string | null | undefined) {
    if (value !== undefined) (draft as Record<keyof D, unknown>)[key] = value ?? ''
}

export async function applyCommon(
    draft: { description: string; tags: string[] },
    values: Values,
): Promise<void> {
    setText(draft, 'description', await descriptionValue(values))
    const tags = listValue(values, 'tag')
    if (tags !== undefined) draft.tags = tags
}

export const COMMON_OPTIONS: Options = {
    description: { type: 'string' },
    'description-file': { type: 'string' },
    tag: { type: 'string', multiple: true },
}
export const COMMON_HELP =
    '--description <markdown> | --description-file <path|->  --tag <name> (repeatable)'

export const fieldsGiven = (options: Options, values: Values) =>
    Object.keys(options).filter((k) => k !== 'yes' && values[k] !== undefined)

export function nothingToChange(options: Options): never {
    const flags = Object.keys(options)
        .filter((k) => k !== 'yes' && k !== 'description-file')
        .map((k) => `--${k}`)
    usageError(`Nothing to change. Give ${flags.join(', ')}`)
}

// Reads.

export async function loadJournal(app: Connection) {
    const [user, workExperiences, standaloneEntries, education, certifications, awards, skills] =
        await Promise.all([
            app.call('user:get'),
            app.call('workExperience:getAll'),
            app.call('journalEntry:getStandalone'),
            app.call('education:getAll'),
            app.call('certification:getAll'),
            app.call('award:getAll'),
            app.call('skill:getAll'),
        ])
    return {
        user,
        workExperiences,
        standaloneEntries,
        education,
        certifications,
        awards,
        skills,
    }
}

export const loadJobs = async (app: Connection) =>
    (await app.call('workExperience:getAll')).sort(compareWorkExperiences)

export async function resolveJob(app: Connection, given: string) {
    return resolveId(await loadJobs(app), given, 'job', experienceLabel)
}

export const contactName = (c: Contact) => [c.firstName, c.lastName].filter(Boolean).join(' ')

export const describeEntry = (e: JournalEntry) => `${e.type}: ${e.title}`

/** Every highlight, a job's and outside work's, for id lookups. */
export async function loadEntries(app: Connection) {
    const [jobs, standalone] = await Promise.all([
        loadJobs(app),
        app.call('journalEntry:getStandalone'),
    ])
    return { jobs, entries: [...jobs.flatMap((j) => j.entries), ...standalone] }
}

/** As the type field suggests them: the presets, then types used before. */
export async function entryTypes(app: Connection) {
    const used = await app.call('journalEntry:getTypes')
    const presets = journalEntryTypePresets()
    const seen = new Set<string>(presets)
    return [...presets, ...used.filter((t) => !seen.has(t.toLowerCase()))]
}

// One builder for every list-type section: list, add, edit and delete.

export type Section<Row extends { id: string }, Draft> = {
    words: string
    noun: string
    kind: RestoreKind
    summaries: { add: string; edit: string; delete: string }
    /** Left out when the section lists its rows its own way. */
    list?: { summary: string; empty: string; columns: string[]; cells: (row: Row) => string[] }
    help: string
    options: Options
    /** Edit-only flags, like moving a highlight to another job. */
    editOptions?: Options
    editHelp?: string
    /** Positionals after `add`, e.g. ` [jobId]`. */
    addArgs?: string
    load: (app: Connection) => Promise<Row[]>
    get: (app: Connection, id: string) => Promise<Row | null>
    describe: (row: Row) => string
    blank: (app: Connection, args: string[]) => Draft | Promise<Draft>
    draftOf: (row: Row) => Draft
    apply: (app: Connection, draft: Draft, values: Values) => Promise<void>
    problem: (app: Connection, draft: Draft) => string | null | Promise<string | null>
    create: (app: Connection, draft: Draft) => Promise<string>
    update: (app: Connection, row: Row, draft: Draft) => Promise<unknown>
    remove: (app: Connection, id: string) => Promise<boolean>
    /** What else a delete takes, which then needs --yes. */
    cascade?: (row: Row) => string | null
}

async function checked<Row extends { id: string }, Draft>(
    section: Section<Row, Draft>,
    app: Connection,
    draft: Draft,
) {
    const problem = await section.problem(app, draft)
    if (problem) throw new CliError(problem)
}

export async function listSection<Row extends { id: string }, Draft>(
    section: Section<Row, Draft>,
    app: Connection,
): Promise<Output> {
    const list = section.list!
    const rows = await section.load(app)
    const text = rows.length
        ? table(
              ['ID', ...list.columns],
              rows.map((r) => [shortId(r.id), ...list.cells(r)]),
          )
        : list.empty
    return { data: rows, text }
}

export async function addToSection<Row extends { id: string }, Draft>(
    section: Section<Row, Draft>,
    app: Connection,
    args: string[],
    values: Values,
): Promise<Output> {
    const draft = await section.blank(app, args)
    await section.apply(app, draft, values)
    await checked(section, app, draft)
    const id = await section.create(app, draft)
    const row = await section.get(app, id)
    return {
        data: row,
        text: `Added ${shortId(id)}  ${row ? section.describe(row) : section.noun}`,
    }
}

export async function editInSection<Row extends { id: string }, Draft>(
    section: Section<Row, Draft>,
    app: Connection,
    id: string,
    values: Values,
): Promise<Output> {
    const options = { ...section.options, ...section.editOptions }
    if (!fieldsGiven(options, values).length) nothingToChange(options)
    const row = resolveId(await section.load(app), id, section.noun, section.describe)
    const draft = section.draftOf(row)
    await section.apply(app, draft, values)
    await checked(section, app, draft)
    await section.update(app, row, draft)
    const updated = await section.get(app, row.id)
    return {
        data: updated,
        text: `Updated ${shortId(row.id)}  ${section.describe(updated ?? row)}`,
    }
}

export async function deleteFromSection<Row extends { id: string }, Draft>(
    section: Section<Row, Draft>,
    app: Connection,
    id: string,
    values: Values,
): Promise<Output> {
    const row = resolveId(await section.load(app), id, section.noun, section.describe)
    const also = section.cascade?.(row)
    if (also) requireYes(values, also)
    const deleted = await section.remove(app, row.id)
    const undo = undoLine(section.kind, row.id)
    return {
        data: { id: row.id, deleted, restore: undo.restore },
        text: `Deleted ${shortId(row.id)}  ${section.describe(row)}\n${undo.text}`,
    }
}

export function sectionCommands<Row extends { id: string }, Draft>(
    section: Section<Row, Draft>,
): Command[] {
    const commands: Command[] = []
    if (section.list)
        commands.push({
            usage: `${section.words} list`,
            summary: section.list.summary,
            run: (app) => listSection(section, app),
        })
    commands.push(
        {
            usage: `${section.words} add${section.addArgs ?? ''}`,
            summary: section.summaries.add,
            help: section.help,
            options: section.options,
            run: (app, args, v) => addToSection(section, app, args, v),
        },
        {
            usage: `${section.words} edit <id>`,
            summary: section.summaries.edit,
            help: section.editHelp ? `${section.help}\n${section.editHelp}` : section.help,
            options: { ...section.options, ...section.editOptions },
            run: (app, [id], v) => editInSection(section, app, id!, v),
        },
        {
            usage: `${section.words} delete <id>`,
            summary: section.summaries.delete,
            ...(section.cascade ? { help: '--yes', options: YES } : {}),
            run: (app, [id], v) => deleteFromSection(section, app, id!, v),
        },
    )
    return commands
}
