// `docs template` and `docs style`: a document's template role, what changed in the
// template it was copied from (sc-157), and its look file (sc-317, sc-318).
import { withFrontMatterKey } from '../../../shared/documents'
import type { TemplateRole } from '../../../shared/documents'
import { t } from '../../../i18n'
import { CliError, type Connection } from '../../connection'
import { table } from '../../format'
import { readText, usageError, type Command, type Output } from '../../spec'
import { folderPath } from './shared'

const ROLES = { default: 'default', template: 'template', none: null } as const

export async function setTemplate(app: Connection, given: string, roleGiven: string) {
    const key = roleGiven.trim().toLowerCase()
    if (!Object.hasOwn(ROLES, key)) usageError('The role must be one of: default, template, none')
    const role: TemplateRole = ROLES[key as keyof typeof ROLES]
    const path = folderPath(given)
    await app.call('documents:setTemplate', path, role)
    const text =
        role === 'default'
            ? `${path} is now its kind's default template.`
            : role === 'template'
              ? `${path} is now a template.`
              : `${path} is no longer a template.`
    return { data: { path, role }, text }
}

export async function templateChanges(app: Connection, given: string): Promise<Output> {
    const changes = await app.call('documents:templateChanges', folderPath(given))
    if (!changes) return { data: null, text: 'No changes in its template since it was copied.' }
    const lines = [`Changed in ${changes.templateName} (${changes.templatePath}) since the copy:`]
    if (changes.text) lines.push('  its text')
    if (changes.style)
        lines.push(
            changes.styleEdited
                ? "  its look (this document's own look was edited since)"
                : '  its look',
        )
    for (const hunk of changes.hunks)
        lines.push(
            '',
            `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`,
            ...hunk.lines,
        )
    return { data: changes, text: lines.join('\n') }
}

/** Writes the `forkedFrom` that marks it caught up, as the window's "Mark up to date" does. */
export async function markUpToDate(app: Connection, given: string): Promise<Output> {
    const path = folderPath(given)
    const value = await app.call('documents:templateUpToDate', path)
    const { content } = await app.call('documents:read', path)
    const next = withFrontMatterKey(content, 'forkedFrom', value)
    if (next === null) throw new CliError(t('resume.templateChangesBanner.fixSettings'))
    const file = await app.call('documents:write', path, next)
    return { data: file, text: `${path} is up to date with its template.` }
}

export async function showStyle(app: Connection, given: string): Promise<Output> {
    const style = await app.call('documents:readStyle', folderPath(given))
    return { data: style, text: style.content }
}

export async function writeStyle(app: Connection, given: string, source: string) {
    const content = await readText(source)
    const style = await app.call('documents:writeStyle', folderPath(given), content)
    return { data: style, text: `Saved ${style.path}/${style.name}` }
}

export async function copyStyle(app: Connection, given: string, from: string) {
    const style = await app.call('documents:replaceStyle', folderPath(given), folderPath(from))
    return { data: style, text: `Copied ${folderPath(from)}'s look to ${style.path}/${style.name}` }
}

export async function styleSettings(app: Connection, given: string): Promise<Output> {
    const schema = await app.call('documents:styleSchema', folderPath(given))
    if (schema.kind === 'fixed')
        return { data: schema, text: 'A full template: its settings are fixed in it.' }
    if (schema.kind === 'error') throw new CliError(schema.message)
    const rows = schema.settings.map((s) => [
        s.key,
        s.type,
        typeof s.default === 'string'
            ? s.default
            : s.default
              ? Object.values(s.default).join(' / ')
              : '',
        s.label,
    ])
    return {
        data: schema,
        text: rows.length ? table(['KEY', 'TYPE', 'DEFAULT', 'LABEL'], rows) : 'No settings.',
    }
}

export const commands: Command[] = [
    {
        usage: 'docs template set <path> <role>',
        summary: "Make a document its kind's default template, a template, or neither",
        help: 'role: default|template|none',
        run: (app, [path, role]) => setTemplate(app, path!, role!),
    },
    {
        usage: 'docs template changes <path>',
        summary: 'What changed in the template a document was copied from',
        run: (app, [path]) => templateChanges(app, path!),
    },
    {
        usage: 'docs template up-to-date <path>',
        summary: 'Mark a document caught up with its template',
        run: (app, [path]) => markUpToDate(app, path!),
    },
    {
        usage: 'docs style show <path>',
        summary: "Print a document's look file",
        run: (app, [path]) => showStyle(app, path!),
    },
    {
        usage: 'docs style set <path> <file>',
        summary: "Replace a document's look file from a file, or - for stdin",
        run: (app, [path, file]) => writeStyle(app, path!, file!),
    },
    {
        usage: 'docs style copy <path> <from>',
        summary: "Use another document's look",
        run: (app, [path, from]) => copyStyle(app, path!, from!),
    },
    {
        usage: 'docs style settings <path>',
        summary: "The settings a document's style declares",
        run: (app, [path]) => styleSettings(app, path!),
    },
]
